import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { ORDER_KINDS, TrackGenerator } from '../src/core/track';
import { Autopilot, recordBotRun, simulate } from '../src/core/bot';
import { CFG, laneX } from '../src/core/config';
import { COMPANIONS, UPGRADES, cleanUpgrades, noUpgrades, tuneFor, upgradeCost, type Upgrades } from '../src/core/progression';
import { MAX_STEPS, SIM_VERSION, logOf, runReplay, sanitizeLog, verifyReplay, type ReplayLog } from '../src/core/replay';
import { WORLD, clearOfTunnel, touchesTunnel } from '../src/core/world';
import { dailySeed } from '../src/daily';
import { SPECS, type GameEvent, type Obstacle, type OrderKind, type Pickup, type Stop } from '../src/core/types';

const advance = (g: Game, seconds: number, events?: GameEvent[]): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    g.update(1 / 60);
    if (events) events.push(...g.drainEvents());
  }
};

const shop = (order?: OrderKind, over: Partial<Stop> = {}): Stop => ({ id: 77, kind: 'shop', s: 40, lane: 1, side: 1, item: 2, done: false, order, ...over });
const ob = (kind: Obstacle['kind'], s: number, lane = 1): Obstacle => ({ id: Math.floor(Math.random() * 1e9), kind, lane, x: laneX(lane), s, variant: 0 });
const coin = (s: number, x = 0, y = 0.95, power?: Pickup['power']): Pickup => ({ id: Math.floor(Math.random() * 1e9), x, y, s, taken: false, power });

const bare = (stops: Stop[] = [], opts = {}): Game => {
  const g = new Game(3, opts);
  g.freezeTrack = true;
  g.obstacles = [];
  g.pickups = [];
  g.stops = stops;
  g.start();
  return g;
};

describe('special orders', () => {
  it('only plain orders at first, special ones join in later, and the road does not depend on them', () => {
    const t = new TrackGenerator(11);
    const rows = t.fill(3000, 24);
    const shops = rows.stops.filter((s) => s.kind === 'shop');
    expect(shops.length).toBeGreaterThan(4);
    for (const s of shops) {
      const first = ORDER_KINDS.filter((k) => s.s >= k.from).map((k) => k.kind);
      expect(first).toContain(s.order ?? 'normal');
    }
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) for (const s of new TrackGenerator(seed).fill(4000, 26).stops) if (s.kind === 'shop') kinds.add(s.order ?? 'normal');
    expect([...kinds].sort()).toEqual(['bundle', 'fragile', 'hot', 'normal']);
  });

  it('a fragile order loses a heart for every jump and pays a bonus for the hearts left', () => {
    const run = (jumps: number): { bonus: number; hearts: number } => {
      const g = bare([shop('fragile')]);
      advance(g, 3.4);
      expect(g.order?.kind).toBe('fragile');
      expect(g.order?.hearts).toBe(CFG.orders.fragileHearts);
      for (let i = 0; i < jumps; i++) {
        g.command('jump');
        advance(g, 0.9);
      }
      const hearts = g.order!.hearts;
      const events: GameEvent[] = [];
      g.order!.endS = g.p.s + 3;
      g.stops.find((s) => s.kind === 'customer')!.s = g.p.s + 3;
      advance(g, 1, events);
      const d = events.find((e) => e.type === 'deliver') as Extract<GameEvent, { type: 'deliver' }>;
      expect(d.kind).toBe('fragile');
      return { bonus: d.extra, hearts };
    };
    const calm = run(0);
    const bumpy = run(2);
    expect(calm.hearts).toBe(3);
    expect(bumpy.hearts).toBe(1);
    expect(calm.bonus).toBe(Math.round(CFG.orders.rewardBase * CFG.orders.fragileBonus));
    expect(bumpy.bonus).toBe(Math.round((CFG.orders.rewardBase * CFG.orders.fragileBonus) / 3));
    expect(run(5).bonus).toBe(0);
  });

  it('a hot order has less time and pays more, but only half if it went cold', () => {
    const plain = bare([shop()]);
    advance(plain, 3.4);
    const hot = bare([shop('hot')]);
    advance(hot, 3.4);
    expect(hot.order!.limit).toBeCloseTo(plain.order!.limit * CFG.orders.hotTime, 5);

    const pay = (late: boolean): number => {
      const g = bare([shop('hot')]);
      advance(g, 3.4);
      g.order!.endS = g.p.s + 3;
      g.stops.find((s) => s.kind === 'customer')!.s = g.p.s + 3;
      if (late) g.order!.t0 -= 999;
      const events: GameEvent[] = [];
      advance(g, 1, events);
      const d = events.find((e) => e.type === 'deliver') as Extract<GameEvent, { type: 'deliver' }>;
      return d.reward;
    };
    expect(pay(false)).toBe(Math.round(CFG.orders.rewardBase * CFG.orders.hotPay));
    expect(pay(true)).toBe(Math.round(CFG.orders.rewardBase * CFG.orders.hotLatePay));
  });

  it('a bundle has two customers: the order stays until both are served', () => {
    const g = bare([shop('bundle')]);
    advance(g, 3.4);
    const customers = g.stops.filter((s) => s.kind === 'customer');
    expect(customers).toHaveLength(2);
    expect(customers[0].s).toBeLessThan(customers[1].s);
    expect(g.order!.left).toBe(2);
    expect(g.goalDistance).toBeCloseTo(customers[0].s - g.p.s, 3);
    const events: GameEvent[] = [];
    advance(g, (customers[0].s - g.p.s) / g.speed + 0.5, events);
    expect(g.order).not.toBeNull();
    expect(g.deliveries).toBe(1);
    const first = events.find((e) => e.type === 'deliver') as Extract<GameEvent, { type: 'deliver' }>;
    expect(first.last).toBe(false);
    advance(g, (customers[1].s - g.p.s) / g.speed + 0.5, events);
    expect(g.order).toBeNull();
    expect(g.deliveries).toBe(2);
    expect(g.stats.specials).toBe(1);
    const last = events.filter((e) => e.type === 'deliver').pop() as Extract<GameEvent, { type: 'deliver' }>;
    expect(last.last).toBe(true);
  });
});

describe('the drone', () => {
  const droneGame = (opts = {}): Game => {
    const g = new Game(5, opts);
    g.freezeTrack = false;
    g.start();
    (g as unknown as { droneDueS: number }).droneDueS = 0;
    return g;
  };
  const untilWarn = (g: Game, events: GameEvent[]): void => {
    for (let i = 0; i < 60 * 12 && !events.some((e) => e.type === 'droneWarn'); i++) {
      g.update(1 / 60);
      events.push(...g.drainEvents());
    }
  };

  it('shows up, warns about the lane the rider is in, and a rider who stays put is hit without dying', () => {
    const g = droneGame();
    g.obstacles = [];
    g.freezeTrack = true;
    const events: GameEvent[] = [];
    untilWarn(g, events);
    const warn = events.find((e) => e.type === 'droneWarn') as Extract<GameEvent, { type: 'droneWarn' }>;
    expect(warn.lane).toBe(g.p.lane);
    expect(g.drone?.phase).toBe('warn');
    while (g.drone?.phase === 'warn') g.update(1 / 60);
    const strike = g.drainEvents().find((e) => e.type === 'droneStrike') as Extract<GameEvent, { type: 'droneStrike' }>;
    expect(strike.hit).toBe(true);
    expect(g.slowT).toBeGreaterThan(0);
    expect(g.state).toBe('playing');
  });

  it('a lane change (or a jump) in time dodges the bomb', () => {
    for (const how of ['lane', 'jump'] as const) {
      const g = droneGame();
      g.freezeTrack = true;
      const events: GameEvent[] = [];
      untilWarn(g, events);
      if (how === 'lane') g.command('left');
      else {
        // the jump is timed to be in the air when the bomb lands
        while ((g.drone?.warnT ?? 0) > 0.42) g.update(1 / 60);
        g.command('jump');
      }
      while (g.drone?.phase === 'warn') g.update(1 / 60);
      const strike = g.drainEvents().find((e) => e.type === 'droneStrike') as Extract<GameEvent, { type: 'droneStrike' }>;
      expect(strike.hit, how).toBe(false);
    }
  });

  it('a shield takes the bomb; beating the whole chase pays a reward', () => {
    const g = droneGame();
    g.freezeTrack = true;
    g.obstacles = [];
    g.power.shield = 25;
    g.shieldCharges = 1;
    const events: GameEvent[] = [];
    untilWarn(g, events);
    while (g.drone?.phase === 'warn') g.update(1 / 60);
    const strike = g.drainEvents().find((e) => e.type === 'droneStrike') as Extract<GameEvent, { type: 'droneStrike' }>;
    expect(strike.absorbed).toBe(true);
    expect(g.power.shield).toBe(0);

    // A clean chase: dodge every strike by hopping to another lane.
    const clean = droneGame();
    clean.freezeTrack = true;
    clean.obstacles = [];
    clean.pickups = [];
    const ev: GameEvent[] = [];
    for (let i = 0; i < 60 * 40 && !ev.some((e) => e.type === 'droneEnd'); i++) {
      clean.update(1 / 60);
      for (const e of clean.drainEvents()) {
        ev.push(e);
        if (e.type === 'droneWarn') clean.command(clean.p.lane === 0 ? 'right' : 'left');
      }
    }
    const end = ev.find((e) => e.type === 'droneEnd') as Extract<GameEvent, { type: 'droneEnd' }>;
    expect(end.escaped).toBe(true);
    expect(clean.bonus).toBe(CFG.drone.escapePoints);
    expect(clean.coins).toBe(CFG.drone.escapeCoins);
    expect(clean.stats.drones).toBe(1);
    expect(clean.drone).toBeNull();
  });

  it('the autopilot still survives long runs with drones around', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(seed * 13);
      (g as unknown as { droneDueS: number }).droneDueS = 200;
      const r = simulate(g, 150);
      expect(r.survived, `seed ${seed}: ${r.killer}`).toBe(true);
    }
  }, 60_000);
});

describe('upgrades and companions', () => {
  it('cost money level by level and are clamped to valid levels', () => {
    for (const u of UPGRADES) {
      expect(upgradeCost(u.id, 0)).toBe(u.costs[0]);
      expect(upgradeCost(u.id, u.costs.length)).toBeNull();
      expect(u.costs).toEqual([...u.costs].sort((a, b) => a - b));
    }
    expect(cleanUpgrades({ magnet: 99, turbo: -4, shield: 2.7, purse: NaN })).toEqual({ magnet: 5, turbo: 0, shield: 2, purse: 0 });
    expect(COMPANIONS.map((c) => c.id)).toEqual(['dog', 'reindeer', 'penguin']);
  });

  it('upgrade levels lengthen power-ups and add shield hits', () => {
    const maxed: Upgrades = { magnet: 5, turbo: 5, shield: 5, purse: 5 };
    const base = tuneFor();
    const top = tuneFor({ upgrades: maxed });
    expect(top.magnetTime).toBeGreaterThan(base.magnetTime);
    expect(top.turboTime).toBeGreaterThan(base.turboTime);
    expect(top.shieldCharges).toBe(3);
    expect(base.shieldCharges).toBe(1);
    expect(top.goldMul).toBeCloseTo(1.4, 5);

    const g = bare([], { upgrades: maxed });
    g.pickups = [coin(14, 0, 1.15, 'magnet')];
    advance(g, 1.5);
    expect(g.power.magnet).toBeGreaterThan(CFG.power.magnetTime);
  });

  it('a shield with three charges survives three crashes in a row', () => {
    const g = bare([], { upgrades: { ...noUpgrades(), shield: 5 } });
    g.obstacles = [ob('sedan', 30), ob('sedan', 100), ob('sedan', 170), ob('sedan', 240)];
    g.pickups = [coin(10, 0, 1.15, 'shield')];
    const events: GameEvent[] = [];
    advance(g, 11, events);
    expect(events.filter((e) => e.type === 'shieldBreak').map((e) => (e as Extract<GameEvent, { type: 'shieldBreak' }>).left)).toEqual([2, 1, 0]);
    expect(g.state).toBe('playing');
    advance(g, 4, events);
    expect(g.state).toBe('dead');
  });

  it('the penguin starts every run with a shield; the dog collects nearby coins; the reindeer tips more', () => {
    const penguin = bare([], { companion: 'penguin' });
    expect(penguin.power.shield).toBeGreaterThan(0);
    penguin.obstacles = [ob('sedan', 25)];
    advance(penguin, 3);
    expect(penguin.state).toBe('playing');

    const dog = bare([], { companion: 'dog' });
    dog.pickups = [coin(20, 2.2)];
    advance(dog, 3);
    expect(dog.pickups[0].taken).toBe(true);
    const plain = bare([]);
    plain.pickups = [coin(20, 2.2)];
    advance(plain, 3);
    expect(plain.pickups[0].taken).toBe(false);

    const tip = (companion: 'reindeer' | null): number => {
      const g = bare([shop()], { companion });
      advance(g, 3.4);
      g.order!.endS = g.p.s + 3;
      g.stops.find((s) => s.kind === 'customer')!.s = g.p.s + 3;
      const ev: GameEvent[] = [];
      advance(g, 1, ev);
      return (ev.find((e) => e.type === 'deliver') as Extract<GameEvent, { type: 'deliver' }>).tip;
    };
    expect(tip('reindeer')).toBeGreaterThan(tip(null));
  });
});

describe('the mountain ramp', () => {
  it('throws the rider much higher and further than a small ramp, and lands cleanly', () => {
    const peak = (kind: 'ramp' | 'megaramp'): { apex: number; air: number; state: string } => {
      const g = bare();
      g.obstacles = [ob(kind, 40)];
      let apex = 0;
      let air = 0;
      for (let i = 0; i < 60 * 8; i++) {
        g.update(1 / 60);
        g.drainEvents();
        apex = Math.max(apex, g.p.y);
        if (!g.p.grounded) air += 1 / 60;
      }
      return { apex, air, state: g.state };
    };
    const small = peak('ramp');
    const big = peak('megaramp');
    expect(big.state).toBe('playing');
    expect(big.apex).toBeGreaterThan(small.apex + 2.5);
    expect(big.air).toBeGreaterThan(small.air + 0.3);
    expect(SPECS.megaramp.h).toBeGreaterThan(SPECS.ramp.h);
  });

  it('the track generates mountain ramps with a clear flight and landing', () => {
    let seen = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rows = new TrackGenerator(seed).fill(5000, 28);
      for (const o of rows.obstacles.filter((x) => x.kind === 'megaramp')) {
        seen++;
        expect(o.s).toBeGreaterThan(900);
        const others = rows.obstacles.filter((x) => x !== o && x.kind !== 'crosswalk' && x.s > o.s - 10 && x.s < o.s + 55);
        expect(others, `seed ${seed}: something on the flight path`).toHaveLength(0);
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('a launch from a mountain ramp reports itself as big and counts for the missions', () => {
    const g = bare();
    g.obstacles = [ob('megaramp', 40)];
    const events: GameEvent[] = [];
    advance(g, 4, events);
    const launch = events.find((e) => e.type === 'launch') as Extract<GameEvent, { type: 'launch' }>;
    expect(launch.big).toBe(true);
    expect(g.stats.megas).toBe(1);
  });
});

describe('replays', () => {
  it('replaying the log of a run gives exactly the same run', () => {
    const { log, game } = recordBotRun(21, 90);
    expect(log.cmds.length).toBeGreaterThan(20);
    const r = runReplay(log);
    expect(r.score).toBe(game.score);
    expect(r.distance).toBeCloseTo(game.distance, 9);
    expect(r.coins).toBe(game.coins);
    expect(r.deliveries).toBe(game.deliveries);
  });

  it('survives a JSON round trip, upgrades and a revive included', () => {
    const g = new Game(8, { upgrades: { ...noUpgrades(), turbo: 3, shield: 2 }, companion: 'reindeer' });
    g.start();
    g.obstacles = g.obstacles.filter((o) => o.s > 60);
    for (let i = 0; i < 60 * 30 && g.state === 'playing'; i++) {
      if (i % 50 === 20) g.command(i % 100 === 20 ? 'left' : 'right');
      if (i % 90 === 0) g.command('jump');
      g.update(1 / 60);
    }
    expect(g.state).toBe('dead');
    for (let i = 0; i < 40; i++) g.update(1 / 60);
    g.revive();
    for (let i = 0; i < 60 * 6; i++) g.update(1 / 60);
    const log = JSON.parse(JSON.stringify({ v: 1, sim: SIM_VERSION, seed: g.seed, upgrades: g.opts.upgrades, companion: g.opts.companion, steps: g.steps, cmds: g.log }));
    const r = runReplay(log);
    expect(r.score).toBe(g.score);
    expect(r.state).toBe(g.state);
  });

  it('verifies an honest score and rejects an inflated one', () => {
    const { log, game } = recordBotRun(4, 40);
    expect(verifyReplay(log, game.score).ok).toBe(true);
    expect(verifyReplay(log, game.score * 3 + 500).ok).toBe(false);
    expect(verifyReplay({ ...log, steps: log.steps - 400 }, game.score).ok).toBe(false);
  });
});

describe('the endless track with all the new content', () => {
  it('every daily challenge of a fortnight is survivable by the autopilot', () => {
    for (let d = 1; d <= 14; d++) {
      const day = `2026-12-${String(d).padStart(2, '0')}`;
      const r = simulate(new Game(dailySeed(day)), 150);
      expect(r.survived, `${day}: ${r.killer} at ${Math.round(r.distance)} m`).toBe(true);
    }
  }, 120_000);

  it('with maxed upgrades and every companion too', () => {
    for (const companion of ['dog', 'reindeer', 'penguin'] as const) {
      for (let seed = 1; seed <= 4; seed++) {
        const r = simulate(new Game(seed * 77, { upgrades: { magnet: 5, turbo: 5, shield: 5, purse: 5 }, companion }), 150);
        expect(r.survived, `${companion} seed ${seed}: ${r.killer}`).toBe(true);
      }
    }
  }, 120_000);

  it('the autopilot delivers every kind of order along the way', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 14; seed++) {
      const g = new Game(seed * 5);
      const bot = new Autopilot();
      g.start();
      for (let t = 0; t < 200 && g.state === 'playing'; t += 1 / 60) {
        for (const c of bot.think(g)) g.command(c);
        g.update(1 / 60);
        for (const e of g.drainEvents()) if (e.type === 'deliver') kinds.add(e.kind);
      }
      expect(g.state, `seed ${seed}: ${g.killedBy?.kind}`).toBe('playing');
    }
    expect([...kinds].sort()).toEqual(['bundle', 'fragile', 'hot', 'normal']);
  }, 120_000);
});

describe('replays after a second chance, and hostile logs', () => {
  /** A bot run in which the rider zones out now and then, crashes into whatever the road holds, "watches an ad" and rides on. */
  const reviveRun = (seed: number): { log: ReplayLog; game: Game } => {
    const g = new Game(seed);
    const bot = new Autopilot();
    g.start();
    let revives = 0;
    for (let t = 0; t < 60 * 60; t += 1 / 60) {
      if (g.state === 'dead') {
        if (revives >= 2) break;
        for (let i = 0; i < 27 + seed; i++) g.update(1 / 60); // the offer and the ad take a while
        g.revive();
        revives++;
        continue;
      }
      const afk = (t > 14 && revives === 0) || (t > 40 && revives === 1);
      if (!afk) for (const c of bot.think(g)) g.command(c);
      g.update(1 / 60);
    }
    return { log: logOf(g), game: g };
  };

  it('a run with revives replays to exactly the same score', () => {
    let revived = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const { log, game } = reviveRun(seed);
      revived += log.cmds.filter((c) => c[1] === 4).length;
      const r = runReplay(JSON.parse(JSON.stringify(log)));
      expect(r.score, `seed ${seed}`).toBe(game.score);
      expect(r.state, `seed ${seed}`).toBe(game.state);
      expect(r.distance, `seed ${seed}`).toBeCloseTo(game.distance, 6);
    }
    expect(revived).toBeGreaterThan(10);
  }, 120_000);

  it('a log that ends in a crash stops there instead of spinning forever', () => {
    const t0 = Date.now();
    const r = runReplay({ v: 1, sim: SIM_VERSION, seed: 5, upgrades: { magnet: 0, turbo: 0, shield: 0, purse: 0 }, companion: null, steps: MAX_STEPS, cmds: [] });
    expect(r.state).toBe('dead');
    expect(Date.now() - t0).toBeLessThan(3000);
  });

  it('only a clean, current, bounded log gets through the sanitiser', () => {
    const good = { v: 1, sim: SIM_VERSION, seed: 7, upgrades: { magnet: 1 }, companion: 'dog', steps: 500, cmds: [[3, 2], [90, 0], [200, 4, 30]], extra: 'x'.repeat(10) };
    const clean = sanitizeLog(good)!;
    expect(clean).not.toBeNull();
    expect(Object.keys(clean).sort()).toEqual(['cmds', 'companion', 'seed', 'sim', 'steps', 'upgrades', 'v']);
    expect(clean.upgrades).toEqual({ magnet: 1, turbo: 0, shield: 0, purse: 0 });
    expect(clean.cmds[2]).toEqual([200, 4, 30]);
    const bad = (patch: Record<string, unknown>): ReplayLog | null => sanitizeLog({ ...good, ...patch });
    expect(bad({ cmds: [null] })).toBeNull();
    expect(bad({ cmds: [[5, 2], [4, 2]] })).toBeNull(); // not in order
    expect(bad({ cmds: [[5, 9]] })).toBeNull(); // unknown command
    expect(bad({ cmds: [['5', 1]] })).toBeNull();
    expect(bad({ cmds: new Array(20_001).fill([1, 1]) })).toBeNull();
    expect(bad({ steps: MAX_STEPS + 1 })).toBeNull();
    expect(bad({ steps: 0 })).toBeNull();
    expect(bad({ sim: SIM_VERSION + 1 })).toBeNull();
    expect(bad({ seed: -1 })).toBeNull();
    expect(sanitizeLog(null)).toBeNull();
    expect(sanitizeLog('log')).toBeNull();
    expect(verifyReplay({ ...clean, sim: SIM_VERSION + 1 }, 10).ok).toBe(false);
  });
});

describe('regressions found in review', () => {
  it('a new run after a second chance counts its distance from zero', () => {
    const g = new Game(3);
    g.start();
    g.obstacles.push({ id: 70001, kind: 'truck', lane: 1, x: 0, s: 20, variant: 0 });
    for (let i = 0; i < 180 && g.state === 'playing'; i++) g.update(1 / 60);
    expect(g.state).toBe('dead');
    for (let i = 0; i < 40; i++) g.update(1 / 60);
    g.revive();
    g.reset(3);
    g.start();
    const fresh = new Game(3);
    fresh.start();
    for (let i = 0; i < 60; i++) {
      g.update(1 / 60);
      fresh.update(1 / 60);
    }
    expect(g.distance).toBeCloseTo(fresh.distance, 9);
  });

  it('reviving after a crash in mid-air does not leave the rider in "trick" mode', () => {
    const g = new Game(4);
    g.freezeTrack = true;
    g.obstacles = [{ id: 70002, kind: 'ramp', lane: 1, x: 0, s: 30, variant: 0 }];
    g.pickups = [];
    g.stops = [];
    g.start();
    for (let i = 0; i < 60 * 6 && !(g.p.y > 2); i++) g.update(1 / 60);
    expect(g.p.y).toBeGreaterThan(2);
    g.obstacles.push({ id: 70003, kind: 'truck', lane: 1, x: 0, s: g.p.s + 3, variant: 0 });
    for (let i = 0; i < 60 * 3 && g.state === 'playing'; i++) g.update(1 / 60);
    if (g.state !== 'dead') return; // the rider cleared it: nothing to revive
    g.revive();
    g.drainEvents();
    const lane = g.p.lane;
    g.command('left');
    expect(g.p.lane).toBe(lane - 1); // a lane change, not a barrel roll
    expect(g.drainEvents().some((e) => e.type === 'trick')).toBe(false);
  });

  it('mountain ramps never appear inside or beside the tunnel', () => {
    let seen = 0;
    for (let seed = 1; seed <= 120; seed++) {
      for (const o of new TrackGenerator(seed).fill(12_000, 28).obstacles) {
        if (o.kind !== 'megaramp') continue;
        seen++;
        expect(touchesTunnel(o.s - 8, o.s + 70), `seed ${seed} at ${Math.round(o.s)} m`).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(40);
  });

  it('shops and customers never stand inside the mountain tunnel', () => {
    const inside = (s: number): boolean => {
      const t = ((s % WORLD.cycle) + WORLD.cycle) % WORLD.cycle;
      return t > WORLD.tunnelFrom - 10 && t < WORLD.tunnelTo + 10;
    };
    let shops = 0;
    for (let seed = 1; seed <= 120; seed++) {
      for (const st of new TrackGenerator(seed).fill(12_000, 28).stops) {
        shops++;
        expect(inside(st.s), `shop, seed ${seed} at ${Math.round(st.s)} m`).toBe(false);
      }
    }
    expect(shops).toBeGreaterThan(200);
    // a customer whose house would fall in the tunnel waits just past its exit
    expect(clearOfTunnel(WORLD.tunnelFrom + 80)).toBeGreaterThan(WORLD.tunnelTo);
    expect(clearOfTunnel(WORLD.cycle + WORLD.tunnelFrom + 80)).toBeGreaterThan(WORLD.cycle + WORLD.tunnelTo);
    expect(clearOfTunnel(WORLD.tunnelFrom - 100)).toBe(WORLD.tunnelFrom - 100);
  });

  it('hot orders can be delivered on time at the speed the rider actually rides', () => {
    let hot = 0;
    let onTime = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const g = new Game(seed * 3);
      const bot = new Autopilot();
      g.start();
      for (let t = 0; t < 200 && g.state === 'playing'; t += 1 / 60) {
        for (const c of bot.think(g)) g.command(c);
        g.update(1 / 60);
        for (const e of g.drainEvents()) {
          if (e.type === 'deliver' && e.kind === 'hot') {
            hot++;
            if (!e.late) onTime++;
          }
        }
      }
    }
    expect(hot).toBeGreaterThan(8);
    expect(onTime / hot).toBeGreaterThan(0.5);
  }, 120_000);
});

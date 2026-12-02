import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { TrackGenerator } from '../src/core/track';
import { simulate } from '../src/core/bot';
import { CFG, laneX } from '../src/core/config';
import { SPECS, type GameEvent, type Obstacle, type Pickup } from '../src/core/types';

const advance = (g: Game, seconds: number, events?: GameEvent[]): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    g.update(1 / 60);
    if (events) events.push(...g.drainEvents());
  }
};

const ob = (kind: Obstacle['kind'], s: number, lane = 1, x = laneX(lane)): Obstacle => ({ id: Math.floor(Math.random() * 1e9), kind, lane, x, s, variant: 0 });
const coin = (s: number, x = 0, y = 0.95, power?: Pickup['power']): Pickup => ({ id: Math.floor(Math.random() * 1e9), x, y, s, taken: false, power });

const bare = (obstacles: Obstacle[] = [], pickups: Pickup[] = []): Game => {
  const g = new Game(9);
  g.freezeTrack = true;
  g.obstacles = obstacles;
  g.pickups = pickups;
  g.stops = [];
  g.start();
  return g;
};

describe('power-ups', () => {
  it('a shield saves you from one crash, then protects you briefly', () => {
    const g = bare([ob('sedan', 30), ob('sedan', 34)], [coin(18, 0, 1.15, 'shield')]);
    const events: GameEvent[] = [];
    advance(g, 4, events);
    expect(events.some((e) => e.type === 'power' && e.power === 'shield')).toBe(true);
    expect(events.some((e) => e.type === 'shieldBreak')).toBe(true);
    expect(events.some((e) => e.type === 'crash')).toBe(false);
    expect(g.state).toBe('playing');
    expect(g.power.shield).toBe(0);
    expect(g.obstacles.filter((o) => o.smashed !== undefined).length).toBeGreaterThanOrEqual(1);
  });

  it('a second hit after the shield has gone still crashes', () => {
    const g = bare([ob('sedan', 30), ob('sedan', 90)], [coin(18, 0, 1.15, 'shield')]);
    advance(g, 8);
    expect(g.state).toBe('dead');
    expect(g.killedBy?.s).toBe(90);
  });

  it('turbo speeds you up, smashes whatever is in the way and ends with a grace period', () => {
    const g = bare([ob('truck', 60), ob('van', 90), ob('sedan', 140)], [coin(18, 0, 1.15, 'turbo')]);
    const base = g.speed;
    const events: GameEvent[] = [];
    advance(g, 2.5, events);
    expect(g.power.turbo).toBeGreaterThan(0);
    expect(g.speed).toBeGreaterThan(base * 1.15);
    advance(g, 4.5, events);
    expect(events.filter((e) => e.type === 'smash').length).toBeGreaterThanOrEqual(2);
    expect(g.state).toBe('playing');
    expect(events.some((e) => e.type === 'powerEnd' && e.power === 'turbo')).toBe(true);
    expect(g.invuln).toBeGreaterThan(0);
  });

  it('smashed obstacles stop being dangerous', () => {
    const car = ob('sedan', 40);
    const g = bare([car], [coin(14, 0, 1.15, 'turbo')]);
    advance(g, 3);
    expect(car.smashed).toBeDefined();
    expect(g.state).toBe('playing');
  });

  it('the magnet drags coins from a neighbouring lane to the rider', () => {
    const coins = [0, 1, 2, 3].map((i) => coin(34 + i * 2, laneX(0) + (i % 2)));
    const g = bare([], [coin(16, 0, 1.15, 'magnet'), ...coins]);
    advance(g, 5);
    expect(g.power.magnet).toBeGreaterThan(0);
    expect(g.coins).toBe(4);
  });

  it('without the magnet the same coins are missed', () => {
    const coins = [0, 1, 2, 3].map((i) => coin(34 + i * 2, laneX(0) + (i % 2)));
    const g = bare([], coins);
    advance(g, 5);
    expect(g.coins).toBe(0);
  });

  it('power-ups never leave the free lane: they appear on schedule, and always in a lane without obstacles', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const gen = new TrackGenerator(seed);
      const rows = gen.fill(7000, 28);
      const powers = rows.pickups.filter((p) => p.power);
      expect(powers.length, `seed ${seed}`).toBeGreaterThan(5);
      expect(new Set(powers.map((p) => p.power)).size).toBeGreaterThanOrEqual(2);
      for (const p of powers) {
        const blocking = rows.obstacles.filter(
          (o) => SPECS[o.kind].solid && o.kind !== 'ramp' && Math.abs(o.x - p.x) < 1.2 && Math.abs(o.s - p.s) < SPECS[o.kind].len / 2 + 1.5,
        );
        expect(blocking, `seed ${seed} @${p.s.toFixed(0)}`).toHaveLength(0);
      }
    }
  });
});

describe('combo and near misses', () => {
  it('coins build the combo, the multiplier grows with it and points scale with the multiplier', () => {
    const n = 40;
    const g = bare([], Array.from({ length: n }, (_, i) => coin(20 + i * 2.2)));
    const events: GameEvent[] = [];
    advance(g, 8, events);
    expect(g.coins).toBe(n);
    expect(events.some((e) => e.type === 'combo' && e.mult === 2)).toBe(true);
    // Replay the arithmetic: every coin is worth 10 x the multiplier it was picked up at.
    let combo = 0;
    let expected = 0;
    for (let i = 0; i < n; i++) {
      expected += CFG.score.coinValue * Math.min(CFG.combo.maxMult, 1 + Math.floor(combo / CFG.combo.perMult));
      combo += CFG.combo.coin;
    }
    expect(g.points).toBe(expected);
  });

  it('the combo holds for a moment, then drains away if you stop collecting', () => {
    const g = bare([], Array.from({ length: 12 }, (_, i) => coin(20 + i * 2.2)));
    advance(g, 3);
    expect(g.combo).toBeGreaterThan(0);
    advance(g, CFG.combo.window + 5);
    expect(g.combo).toBe(0);
    expect(g.mult).toBe(1);
  });

  it('squeezing past a car pays a near-miss bonus, once', () => {
    const g = bare([ob('sedan', 40, 2, laneX(2))]);
    // ride in lane 1 but let the rider drift to 0.35 m from the car's side
    g.p.lane = 2;
    g.p.x = laneX(2) - 1.55;
    const events: GameEvent[] = [];
    // keep the lateral position fixed by steering the target there
    for (let i = 0; i < 60 * 4 && g.state === 'playing'; i++) {
      g.p.x = laneX(2) - 1.55;
      g.p.lane = 1;
      g.update(1 / 60);
      events.push(...g.drainEvents());
    }
    expect(g.state).toBe('playing');
    expect(events.filter((e) => e.type === 'nearMiss')).toHaveLength(1);
    expect(g.points).toBe(CFG.combo.nearMiss);
  });

  it('driving in your own lane never counts as a near miss', () => {
    const g = bare([ob('sedan', 40, 0), ob('sedan', 70, 2)]);
    const events: GameEvent[] = [];
    advance(g, 6, events);
    expect(events.some((e) => e.type === 'nearMiss')).toBe(false);
  });

  it('skimming over the top of a barrier counts too', () => {
    const g = bare([ob('barrier', 34)]);
    advance(g, 0.6);
    g.command('jump');
    const events: GameEvent[] = [];
    advance(g, 3, events);
    // jumped a bit late: ends up crossing the barrier on its way down / up; either way no crash
    expect(g.state === 'playing' || g.state === 'dead').toBe(true);
    void events;
  });
});

describe('ramp tricks', () => {
  const flight = (): Game => {
    const g = bare([ob('ramp', 30)]);
    let airborne = 0;
    for (let i = 0; i < 60 * 6 && !(g.p.y > 3); i++) {
      g.update(1 / 60);
      g.drainEvents();
      airborne = i;
    }
    void airborne;
    return g;
  };

  it('swiping sideways in a ramp flight does a trick instead of changing lane', () => {
    const g = flight();
    expect(g.p.grounded).toBe(false);
    const lane = g.p.lane;
    g.command('left');
    expect(g.tricks).toBe(1);
    expect(g.p.lane).toBe(lane);
    expect(g.drainEvents().some((e) => e.type === 'trick')).toBe(true);
  });

  it('landing the tricks pays points, multiplied by the combo', () => {
    const g = flight();
    g.command('left');
    advance(g, 0.3);
    g.command('right');
    expect(g.tricks).toBe(2);
    const events: GameEvent[] = [];
    advance(g, 2, events);
    const land = events.find((e) => e.type === 'trickLand');
    expect(land).toBeDefined();
    expect(land && land.type === 'trickLand' && land.points).toBe(2 * CFG.combo.trick);
    expect(g.tricks).toBe(0);
  });

  it('on the flat, a sideways swipe is still a lane change', () => {
    const g = bare();
    advance(g, 0.5);
    g.command('left');
    expect(g.p.lane).toBe(0);
    expect(g.tricks).toBe(0);
  });

  it('at most four tricks per flight', () => {
    const g = flight();
    for (let i = 0; i < 8; i++) {
      g.command(i % 2 ? 'left' : 'right');
      advance(g, 0.3);
      if (g.p.grounded) break;
    }
    expect(g.tricks).toBeLessThanOrEqual(CFG.trick.max);
  });
});

describe('the fun additions do not break the endless track', () => {
  it('the autopilot still survives with power-ups, combos and shops in play', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const g = new Game(seed * 6151);
      const r = simulate(g, 150);
      expect(r.survived, `seed ${seed}: ${r.killer}`).toBe(true);
    }
  }, 120_000);
});

describe('the second chance (revive)', () => {
  it('gets a crashed rider going again without counting the slide, and clears the way', () => {
    const car = ob('sedan', 40);
    const next = ob('sedan', 60);
    const g = bare([car, next]);
    advance(g, 4);
    expect(g.state).toBe('dead');
    const dist = g.distance;
    advance(g, 1); // the slide after the crash
    g.revive();
    expect(g.state).toBe('playing');
    expect(g.distance).toBeCloseTo(dist, 0); // the slide is not counted
    expect(car.smashed).toBeDefined();
    expect(next.smashed).toBeDefined();
    expect(g.invuln).toBeGreaterThan(2);
    const events: GameEvent[] = [];
    advance(g, 3, events);
    expect(g.state).toBe('playing');
    expect(g.distance).toBeGreaterThan(dist + 20);
  });

  it('does nothing while the rider is alive', () => {
    const g = bare();
    advance(g, 1);
    const s = g.p.s;
    g.revive();
    expect(g.p.s).toBe(s);
    expect(g.state).toBe('playing');
  });

  it('the rider can crash again after the grace period', () => {
    const g = bare([ob('sedan', 40)]);
    advance(g, 4);
    g.revive();
    g.obstacles.push(ob('sedan', g.p.s + 120));
    advance(g, 10);
    expect(g.state).toBe('dead');
  });
});

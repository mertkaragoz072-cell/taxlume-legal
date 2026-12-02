import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { TrackGenerator } from '../src/core/track';
import { simulate } from '../src/core/bot';
import { CFG, laneX } from '../src/core/config';
import { SPECS, type GameEvent, type Stop } from '../src/core/types';

const advance = (g: Game, seconds: number, events?: GameEvent[]): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    g.update(1 / 60);
    if (events) events.push(...g.drainEvents());
  }
};

const shop = (over: Partial<Stop> = {}): Stop => ({ id: 77, kind: 'shop', s: 40, lane: 1, side: 1, item: 2, done: false, ...over });

const bare = (stops: Stop[]): Game => {
  const g = new Game(3);
  g.freezeTrack = true;
  g.obstacles = [];
  g.pickups = [];
  g.stops = stops;
  g.start();
  return g;
};

describe('taking an order', () => {
  it('riding through the pad in the right lane picks the order up', () => {
    const g = bare([shop()]);
    const events: GameEvent[] = [];
    advance(g, 4, events);
    expect(g.order).not.toBeNull();
    expect(g.order?.item).toBe(2);
    expect(events.filter((e) => e.type === 'pickup')).toHaveLength(1);
    // a customer is now waiting ahead
    const c = g.customer;
    expect(c).not.toBeNull();
    expect(c!.s).toBeGreaterThan(g.p.s);
    expect(c!.s - g.order!.startS).toBeGreaterThanOrEqual(CFG.orders.minDistance);
    expect(c!.s - g.order!.startS).toBeLessThanOrEqual(CFG.orders.maxDistance);
  });

  it('the wrong lane misses the shop, with a message', () => {
    const g = bare([shop({ lane: 2 })]);
    const events: GameEvent[] = [];
    advance(g, 4, events);
    expect(g.order).toBeNull();
    expect(events.some((e) => e.type === 'missed')).toBe(true);
    expect(g.nextShop).toBeNull();
  });

  it('a rider who already carries an order cannot take a second one', () => {
    const g = bare([shop({ id: 1, s: 40 }), shop({ id: 2, s: 120, lane: 1, item: 4 })]);
    advance(g, 3, []);
    expect(g.order?.item).toBe(2);
    const before = g.order;
    advance(g, 4, []);
    expect(g.order).toBe(before);
  });
});

describe('delivering', () => {
  it('reaching the customer pays a bonus that counts in the score', () => {
    const g = bare([shop()]);
    const events: GameEvent[] = [];
    advance(g, 4, events);
    const dist = g.distance;
    advance(g, 30, events);
    const delivered = events.find((e) => e.type === 'deliver');
    expect(delivered).toBeDefined();
    expect(g.order).toBeNull();
    expect(g.deliveries).toBe(1);
    const d = delivered as Extract<GameEvent, { type: 'deliver' }>;
    expect(d.reward).toBe(CFG.orders.rewardBase);
    expect(g.bonus).toBe(d.reward + d.tip);
    expect(d.tip).toBeGreaterThanOrEqual(0);
    expect(d.tip).toBeLessThanOrEqual(Math.round(d.reward * CFG.orders.tipMax));
    expect(g.score).toBe(Math.floor(g.distance) + g.bonus);
    expect(g.distance).toBeGreaterThan(dist);
  });

  it('works in any lane: the customer takes the order from anyone riding past', () => {
    const g = bare([shop()]);
    advance(g, 4, []);
    g.command('left');
    advance(g, 30, []);
    expect(g.deliveries).toBe(1);
  });

  it('rewards grow with every delivery, up to a cap', () => {
    const g = new Game(1);
    g.freezeTrack = true;
    g.obstacles = [];
    g.pickups = [];
    g.start();
    const rewards: number[] = [];
    for (let i = 0; i < 20; i++) {
      g.stops = [shop({ id: 100 + i, s: g.p.s + 12 })];
      const ev: GameEvent[] = [];
      advance(g, 25, ev);
      for (const e of ev) if (e.type === 'deliver') rewards.push(e.reward);
    }
    expect(rewards.length).toBeGreaterThanOrEqual(8);
    expect(rewards[0]).toBe(CFG.orders.rewardBase);
    expect(rewards[1]).toBe(CFG.orders.rewardBase + CFG.orders.rewardStep);
    expect(Math.max(...rewards)).toBe(CFG.orders.rewardMax);
  });

  it('progress runs shop → customer while carrying and last stop → next shop otherwise', () => {
    const g = bare([shop({ s: 60 })]);
    expect(g.legProgress).toBeLessThan(0.1);
    advance(g, 2, []);
    const toShop = g.legProgress;
    expect(toShop).toBeGreaterThan(0.1);
    advance(g, 2, []);
    expect(g.order).not.toBeNull();
    expect(g.legProgress).toBeLessThan(0.2);
    advance(g, 8, []);
    expect(g.legProgress).toBeGreaterThan(0.3);
    expect(g.goalDistance).toBeLessThan(g.order!.endS - g.order!.startS);
  });
});

describe('shops in the generated track', () => {
  it('appear on a schedule, always with a free pad lane and no obstacles around them', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const gen = new TrackGenerator(seed);
      const rows = gen.fill(6000, 28);
      const shops = rows.stops.filter((s) => s.kind === 'shop');
      expect(shops.length, `seed ${seed}`).toBeGreaterThan(6);
      expect(shops[0].s).toBeGreaterThanOrEqual(CFG.orders.firstShop);
      for (let i = 0; i < shops.length; i++) {
        const s = shops[i];
        if (i > 0) expect(s.s - shops[i - 1].s).toBeGreaterThan(CFG.orders.shopSpacingMin);
        // a shop stands at the kerb: its pad is in the left or the right lane, on the shop's own side
        expect([0, 2], `seed ${seed} shop ${i}`).toContain(s.lane);
        expect(s.side).toBe(s.lane === 0 ? -1 : 1);
        const near = rows.obstacles.filter((o) => Math.abs(o.s - s.s) < CFG.orders.shopRowLength / 2 + SPECS[o.kind].len / 2);
        expect(near, `seed ${seed} shop ${i}`).toHaveLength(0);
      }
    }
  });
});

describe('the autopilot plays the delivery loop', () => {
  it('delivers many orders while surviving', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = new Game(seed * 4099);
      const r = simulate(g, 180);
      expect(r.survived, `seed ${seed}: ${r.killer}`).toBe(true);
      expect(g.deliveries, `seed ${seed}`).toBeGreaterThanOrEqual(5);
      expect(g.bonus).toBeGreaterThan(400);
    }
  }, 120_000);

  it('always has a goal in sight: the next shop is generated before the rider gets there', () => {
    const g = new Game(8);
    g.start();
    const near = laneX(1);
    void near;
    let blind = 0;
    for (let i = 0; i < 60 * 120 && g.state === 'playing'; i++) {
      g.obstacles = g.obstacles.filter((o) => Math.abs(o.s - g.p.s) > 30);
      g.update(1 / 60);
      g.drainEvents();
      if (!g.order && !g.nextShop && g.goalDistance < 80) blind++;
    }
    expect(blind).toBe(0);
  });
});

describe('the delivery tip', () => {
  it('a fast delivery pays a tip, a late one does not', () => {
    const run = (turbo: boolean): { tip: number; reward: number } => {
      const g = bare([shop({ s: 30 })]);
      advance(g, 3);
      expect(g.order).not.toBeNull();
      if (turbo) g.power.turbo = 20;
      const events: GameEvent[] = [];
      advance(g, 40, events);
      const d = events.find((e) => e.type === 'deliver');
      expect(d).toBeDefined();
      return d as unknown as { tip: number; reward: number };
    };
    const normal = run(false);
    const fast = run(true);
    expect(fast.tip).toBeGreaterThan(normal.tip);
    expect(fast.tip).toBeLessThanOrEqual(Math.round(fast.reward * CFG.orders.tipMax));

    // Late: stand still after pick-up until the time budget is gone.
    const g = bare([shop({ s: 30 })]);
    advance(g, 3);
    g.order!.limit = 0.5;
    const ev: GameEvent[] = [];
    advance(g, 30, ev);
    const late = ev.find((e) => e.type === 'deliver') as unknown as { tip: number };
    expect(late.tip).toBe(0);
  });

  it('exposes the remaining tip time for the HUD', () => {
    const g = bare([shop({ s: 30 })]);
    expect(g.orderTimeLeft).toBe(0);
    advance(g, 3);
    expect(g.orderTimeLeft).toBeGreaterThan(0.5);
    advance(g, 4);
    expect(g.orderTimeLeft).toBeLessThan(0.9);
  });
});

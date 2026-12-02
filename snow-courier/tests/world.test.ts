import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { TrackGenerator } from '../src/core/track';
import { CFG, laneX } from '../src/core/config';
import { WORLD, duskAt, iceAt, nightAt, stormAt } from '../src/core/world';
import type { GameEvent } from '../src/core/types';

const advance = (g: Game, seconds: number, ev?: GameEvent[]): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    g.update(1 / 60);
    if (ev) ev.push(...g.drainEvents());
  }
};

describe('the day / night / weather cycle', () => {
  it('starts in daylight and is continuous, bounded and periodic', () => {
    expect(nightAt(0)).toBe(0);
    expect(nightAt(300)).toBe(0);
    let prev = nightAt(0);
    for (let s = 0; s <= WORLD.cycle * 2; s += 5) {
      const n = nightAt(s);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(1);
      expect(Math.abs(n - prev)).toBeLessThan(0.08); // no sudden jumps
      prev = n;
    }
    expect(nightAt(1200)).toBe(1);
    expect(nightAt(1200 + WORLD.cycle)).toBe(1);
    expect(nightAt(2100)).toBe(0);
  });

  it('dusk glows only while the light is changing', () => {
    expect(duskAt(100)).toBe(0);
    expect(duskAt(1200)).toBe(0);
    expect(duskAt(840)).toBeGreaterThan(0.9);
    expect(duskAt(1680)).toBeGreaterThan(0.9);
  });

  it('has one icy stretch and one blizzard per cycle that fade in and out', () => {
    expect(iceAt(1000)).toBe(false);
    expect(iceAt(1300)).toBe(true);
    expect(iceAt(1300 + WORLD.cycle)).toBe(true);
    expect(iceAt(1500)).toBe(false);
    expect(stormAt(1000)).toBe(0);
    expect(stormAt(2100)).toBe(1);
    expect(stormAt(WORLD.stormFrom + WORLD.fade / 2)).toBeGreaterThan(0.1);
    expect(stormAt(WORLD.stormFrom + WORLD.fade / 2)).toBeLessThan(0.9);
  });
});

describe('ice', () => {
  const run = (s: number): number => {
    const g = new Game(4);
    g.freezeTrack = true;
    g.obstacles = [];
    g.pickups = [];
    g.stops = [];
    g.start();
    g.p.s = s;
    advance(g, 0.5);
    g.command('left');
    let t = 0;
    while (Math.abs(g.p.x - laneX(0)) > 0.3 && t < 3) {
      advance(g, 1 / 60);
      t += 1 / 60;
    }
    return t;
  };

  it('makes lane changes much slower', () => {
    const dry = run(300);
    const ice = run(1300);
    expect(ice).toBeGreaterThan(dry * 1.6);
    expect(ice).toBeLessThan(1.2); // still playable
  });

  it('announces the icy stretch when you ride in and out of it', () => {
    const g = new Game(4);
    g.freezeTrack = true;
    g.obstacles = [];
    g.pickups = [];
    g.stops = [];
    g.start();
    g.p.s = WORLD.iceFrom - 30;
    const ev: GameEvent[] = [];
    advance(g, 3, ev);
    expect(ev.some((e) => e.type === 'zone' && e.zone === 'ice' && e.on)).toBe(true);
    g.p.s = WORLD.iceTo - 30;
    advance(g, 3, ev);
    expect(ev.some((e) => e.type === 'zone' && e.zone === 'ice' && !e.on)).toBe(true);
  });

  it('obstacle rows are spaced wider on ice', () => {
    const rowGap = (from: number, to: number): number => {
      const rows = new TrackGenerator(12).fill(to + 200, 30);
      const xs = rows.obstacles.filter((o) => o.s > from && o.s < to).map((o) => o.s).sort((a, b) => a - b);
      const gaps: number[] = [];
      for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 10) gaps.push(xs[i] - xs[i - 1]);
      return gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
    };
    const dry = rowGap(WORLD.iceFrom - 220, WORLD.iceFrom - 10);
    const ice = rowGap(WORLD.iceFrom + 10, WORLD.iceTo - 10);
    expect(ice).toBeGreaterThan(dry * (CFG.ice.gapMul - 0.2));
  });
});

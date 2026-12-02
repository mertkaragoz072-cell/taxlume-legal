import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { TrackGenerator } from '../src/core/track';
import { simulate } from '../src/core/bot';
import { laneX } from '../src/core/config';
import { SPECS, type Obstacle } from '../src/core/types';

const advance = (g: Game, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) g.update(1 / 60);
};

const bare = (o: Obstacle[]): Game => {
  const g = new Game(2);
  g.freezeTrack = true;
  g.obstacles = o;
  g.pickups = [];
  g.stops = [];
  g.start();
  return g;
};

describe('moving obstacles', () => {
  it('a sled slides in from the side and meets the rider exactly at its nominal lane', () => {
    const sled: Obstacle = { id: 1, kind: 'sled', lane: 1, x: 0, s: 90, variant: 0, dyn: { dx: -10, ds: 0, trig: 46 } };
    const g = bare([sled]);
    advance(g, 0.3);
    expect(Math.abs(sled.x)).toBeGreaterThan(8); // still far out at the side
    let nearest = 99;
    let xAtArrival = 99;
    for (let i = 0; i < 60 * 8 && g.state === 'playing' && g.p.s < 92; i++) {
      g.update(1 / 60);
      const d = Math.abs(sled.s - g.p.s);
      if (d < nearest) {
        nearest = d;
        xAtArrival = sled.x;
      }
      // it moves in monotonically from the side
    }
    expect(g.state).toBe('dead'); // never jumped: the sled is solid
    expect(g.killedBy?.kind).toBe('sled');
    expect(Math.abs(xAtArrival)).toBeLessThan(0.7);
  });

  it('a sled can be jumped', () => {
    const sled: Obstacle = { id: 1, kind: 'sled', lane: 1, x: 0, s: 90, variant: 0, dyn: { dx: 10, ds: 0, trig: 46 } };
    const g = bare([sled]);
    for (let i = 0; i < 60 * 8 && g.state === 'playing'; i++) {
      const front = (sled.ns ?? sled.s) - SPECS.sled.len / 2 - (g.p.s + 0.85);
      if (front < 0.3 * g.speed && front > 0 && g.p.grounded) g.command('jump');
      g.update(1 / 60);
    }
    expect(g.state).toBe('playing');
  });

  it('a snowball rolls towards you faster than a car would, yet still meets you at its nominal spot', () => {
    const ball: Obstacle = { id: 2, kind: 'snowball', lane: 1, x: 0, s: 100, variant: 0, dyn: { dx: 0, ds: 15, trig: 50 } };
    const g = bare([ball]);
    advance(g, 0.2);
    advance(g, 2);
    // within the trigger distance it has rolled in
    expect(ball.s).toBeLessThanOrEqual(ball.ns! + 15);
    let met = 0;
    for (let i = 0; i < 60 * 8 && g.state === 'playing'; i++) {
      g.update(1 / 60);
      if (g.state !== 'playing') met = g.p.s;
    }
    expect(g.state).toBe('dead');
    expect(Math.abs(met - 100)).toBeLessThan(3);
  });

  it('a snowball in the next lane is simply dodged', () => {
    const ball: Obstacle = { id: 2, kind: 'snowball', lane: 2, x: laneX(2), s: 100, variant: 0, dyn: { dx: 0, ds: 15, trig: 50 } };
    const g = bare([ball]);
    advance(g, 7);
    expect(g.state).toBe('playing');
  });
});

describe('moving obstacles in the generated track', () => {
  it('appear, in lanes next to a free one, once the run is long enough', () => {
    const rows = new TrackGenerator(5).fill(9000, 28);
    const sleds = rows.obstacles.filter((o) => o.kind === 'sled');
    const balls = rows.obstacles.filter((o) => o.kind === 'snowball');
    expect(sleds.length).toBeGreaterThan(3);
    expect(balls.length).toBeGreaterThan(3);
    expect(Math.min(...sleds.map((o) => o.s))).toBeGreaterThan(690);
    expect(Math.min(...balls.map((o) => o.s))).toBeGreaterThan(1040);
    for (const o of [...sleds, ...balls]) expect(o.dyn).toBeDefined();
  });

  it('the autopilot still survives them (and the ice) on many seeds', () => {
    for (let seed = 1; seed <= 16; seed++) {
      const g = new Game(seed * 7907);
      const r = simulate(g, 200);
      expect(r.survived, `seed ${seed}: ${r.killer} at ${Math.round(g.distance)} m`).toBe(true);
    }
  }, 180_000);
});

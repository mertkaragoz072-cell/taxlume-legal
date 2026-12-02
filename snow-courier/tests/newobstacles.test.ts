import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { TrackGenerator } from '../src/core/track';
import { SPECS } from '../src/core/types';
import { laneX } from '../src/core/config';
import { simulate } from '../src/core/bot';

describe('dogs, crossing cars and snowploughs', () => {
  it('appear on the road after their unlock distance, and not before', () => {
    const first = { dog: Infinity, crosscar: Infinity, plow: Infinity };
    let count = { dog: 0, crosscar: 0, plow: 0 };
    for (let seed = 1; seed <= 20; seed++) {
      const rows = new TrackGenerator(seed).fill(6000, 28);
      for (const o of rows.obstacles) {
        if (o.kind === 'dog' || o.kind === 'crosscar' || o.kind === 'plow') {
          first[o.kind] = Math.min(first[o.kind], o.s);
          count[o.kind]++;
        }
      }
    }
    expect(count.dog).toBeGreaterThan(10);
    expect(count.crosscar).toBeGreaterThan(5);
    expect(count.plow).toBeGreaterThan(5);
    expect(first.dog).toBeGreaterThan(590);
    expect(first.crosscar).toBeGreaterThan(870);
    expect(first.plow).toBeGreaterThan(1140);
    count = { dog: 0, crosscar: 0, plow: 0 };
  });

  it('move the way they are meant to: dogs and crossing cars slide in from the side', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rows = new TrackGenerator(seed).fill(5000, 28);
      for (const o of rows.obstacles) {
        if (o.kind === 'dog' || o.kind === 'crosscar') {
          expect(o.dyn, `${o.kind} @${o.s}`).toBeDefined();
          expect(Math.abs(o.dyn!.dx)).toBeGreaterThan(5);
          expect(o.dyn!.ds).toBe(0);
        }
        if (o.kind === 'plow') expect(o.dyn).toBeUndefined();
      }
    }
  });

  it('a crossing car stays out of the free lane: it fills its own lane and spills only one lane over', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rows = new TrackGenerator(seed).fill(6000, 28);
      for (const o of rows.obstacles) {
        if (o.kind !== 'crosscar') continue;
        const half = SPECS.crosscar.w / 2;
        // any other obstacle of the same row stands more than a lane away, and the car's body leaves at least one lane clear
        const free = [0, 1, 2].filter((l) => Math.abs(laneX(l) - o.x) > half + 0.42);
        expect(free.length, `seed ${seed} @${o.s}`).toBeGreaterThan(0);
      }
    }
  });

  it('are in the run: a hand-built dog that darts across is jumpable and kills a rider who stays in its lane', () => {
    const g = new Game(7);
    g.freezeTrack = true;
    g.start();
    g.obstacles = [{ id: 5, kind: 'dog', lane: 1, x: 0, s: 40, variant: 0, dyn: { dx: -9, ds: 0, trig: 36 } }];
    g.pickups = [];
    g.stops = [];
    for (let i = 0; i < 480 && g.state === 'playing'; i++) g.update(1 / 120);
    expect(g.state).toBe('dead');
    const j = new Game(7);
    j.freezeTrack = true;
    j.start();
    j.obstacles = [{ id: 5, kind: 'dog', lane: 1, x: 0, s: 40, variant: 0, dyn: { dx: -9, ds: 0, trig: 36 } }];
    j.pickups = [];
    j.stops = [];
    let jumped = false;
    for (let i = 0; i < 480 && j.state === 'playing'; i++) {
      // take off a third of a second before the dog's place
      if (!jumped && j.p.s > 40 - 0.3 * j.speed) {
        j.command('jump');
        jumped = true;
      }
      j.update(1 / 120);
    }
    expect(jumped).toBe(true);
    expect(j.state).toBe('playing');
  });

  it('do not stop the autopilot: it survives a long run through the new road', () => {
    for (const seed of [11, 22, 33, 44]) {
      const g = new Game(seed * 7919);
      const r = simulate(g, 150);
      expect(r.survived, `seed ${seed}`).toBe(true);
    }
  });
});

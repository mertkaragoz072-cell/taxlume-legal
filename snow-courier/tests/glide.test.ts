import { describe, expect, it } from 'vitest';
import { laneX } from '../src/core/config';
import { Game } from '../src/core/game';

const STEP = 1 / 120;

/** A started run on an empty road, so nothing is in the way of a lane change. */
function clear(seed = 5): Game {
  const g = new Game(seed);
  g.start();
  g.freezeTrack = true;
  g.obstacles = [];
  g.pickups = [];
  g.stops = [];
  return g;
}

describe('changing lanes is a glide', () => {
  it('starts gently: the first moments are slow, not a jump', () => {
    const g = clear();
    g.command('right');
    g.update(STEP);
    // The old exponential approach covered more than a third of a metre in the first step.
    expect(Math.abs(g.p.x)).toBeLessThan(0.05);
    expect(Math.abs(g.p.vx)).toBeLessThan(6);
  });

  it('eases in and out: the speed rises, peaks mid-way and falls to nothing', () => {
    const g = clear();
    g.command('right');
    const target = laneX(2);
    let peak = 0;
    let peakAt = 0;
    let prev = g.p.x;
    for (let i = 0; i < 120; i++) {
      g.update(STEP);
      expect(g.p.x).toBeGreaterThanOrEqual(prev - 1e-9); // never backwards
      expect(g.p.x).toBeLessThanOrEqual(target + 1e-9); // never past the lane
      prev = g.p.x;
      if (g.p.vx > peak) {
        peak = g.p.vx;
        peakAt = i;
      }
    }
    expect(g.p.x).toBe(target);
    expect(g.p.vx).toBe(0);
    // The fastest moment is neither the first nor the last of the glide.
    expect(peakAt).toBeGreaterThan(5);
    expect(peakAt).toBeLessThan(40);
    expect(peak).toBeGreaterThan(8);
    expect(peak).toBeLessThan(25);
  });

  it('still gets there in about a third of a second', () => {
    const g = clear();
    g.command('left');
    for (let i = 0; i < Math.round(0.45 / STEP); i++) g.update(STEP);
    expect(Math.abs(g.p.x - laneX(0))).toBeLessThan(0.15);
    for (let i = 0; i < Math.round(0.3 / STEP); i++) g.update(STEP);
    expect(g.p.x).toBe(laneX(0));
  });

  it('a second swipe in mid-glide carries the speed over: it does not turn on the spot', () => {
    const g = clear();
    g.command('right');
    for (let i = 0; i < 15; i++) g.update(STEP);
    const vBefore = g.p.vx;
    expect(vBefore).toBeGreaterThan(8);
    g.command('left'); // back to the middle lane
    g.update(STEP);
    expect(g.p.vx).toBeGreaterThan(0); // still drifting the old way for a moment
    expect(g.p.vx).toBeLessThan(vBefore);
    for (let i = 0; i < 200; i++) g.update(STEP);
    expect(g.p.x).toBe(laneX(1));
  });

  it('is the same every time (a replay needs it)', () => {
    const run = (): number[] => {
      const g = clear(9);
      const xs: number[] = [];
      g.command('right');
      for (let i = 0; i < 90; i++) {
        if (i === 20) g.command('left');
        g.update(STEP);
        xs.push(g.p.x);
      }
      return xs;
    };
    expect(run()).toEqual(run());
  });
});

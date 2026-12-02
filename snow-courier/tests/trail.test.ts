import { describe, expect, it } from 'vitest';
import { TrailBuffer } from '../src/render/trail';

describe('the marks the vehicle leaves in the snow', () => {
  it('adds a point every `spacing` metres of road, not every frame', () => {
    const t = new TrailBuffer(50, 0.5);
    let added = 0;
    for (let s = 0; s <= 10; s += 0.05) if (t.record(s, 0, true, 'snow')) added++;
    expect(added).toBeGreaterThanOrEqual(18);
    expect(added).toBeLessThanOrEqual(21);
    const gaps = t.points.slice(1).map((p, i) => p.s - t.points[i].s);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(0.5 - 1e-9);
  });

  it('keeps only the most recent points', () => {
    const t = new TrailBuffer(10, 0.5);
    for (let s = 0; s < 100; s += 0.5) t.record(s, 0, true, 'snow');
    expect(t.points).toHaveLength(10);
    expect(t.points[9].s).toBeGreaterThan(t.points[0].s);
    expect(t.points[0].s).toBeGreaterThan(94);
  });

  it('follows a lane change sideways', () => {
    const t = new TrailBuffer(50, 0.5);
    for (let s = 0; s < 10; s += 0.5) t.record(s, s < 4 ? 0 : (s - 4) * 0.5, true, 'snow');
    const xs = t.points.map((p) => p.x);
    expect(xs[0]).toBe(0);
    expect(xs[xs.length - 1]).toBeGreaterThan(2);
  });

  it('breaks the line while the vehicle is in the air, and starts a new one on landing', () => {
    const t = new TrailBuffer(50, 0.5);
    for (let s = 0; s < 3; s += 0.5) t.record(s, 0, true, 'snow');
    for (let s = 3; s < 8; s += 0.1) t.record(s, 0, false, 'snow'); // the flight
    for (let s = 8; s < 10; s += 0.5) t.record(s, 0, true, 'snow');
    const flags = t.points.map((p) => p.on);
    expect(flags.filter((f) => !f)).toHaveLength(1); // one cut, however long the flight
    const cut = flags.indexOf(false);
    expect(flags.slice(0, cut).every(Boolean)).toBe(true);
    expect(flags.slice(cut + 1).every(Boolean)).toBe(true);
    expect(t.points[cut + 1].s).toBeGreaterThanOrEqual(8);
  });

  it('forgets everything after a restart or a jump in distance, so no line is drawn across the road', () => {
    const t = new TrailBuffer(50, 0.5);
    for (let s = 100; s < 105; s += 0.5) t.record(s, 1, true, 'snow');
    expect(t.points.length).toBeGreaterThan(5);
    t.record(2, 0, true, 'snow'); // a new run starts near zero
    expect(t.points.every((p) => p.s <= 2.01)).toBe(true);
    for (let s = 2; s < 4; s += 0.5) t.record(s, 0, true, 'snow');
    t.record(500, 0, true, 'snow'); // a teleport
    expect(t.points).toHaveLength(1);
    t.reset();
    expect(t.points).toHaveLength(0);
  });

  it('remembers what the road was made of where each mark was made', () => {
    const t = new TrailBuffer(50, 0.5);
    for (let s = 0; s < 2; s += 0.5) t.record(s, 0, true, 'snow');
    for (let s = 2; s < 4; s += 0.5) t.record(s, 0, true, 'ice');
    expect(t.points.map((p) => p.kind)).toEqual(['snow', 'snow', 'snow', 'snow', 'ice', 'ice', 'ice', 'ice']);
  });
});

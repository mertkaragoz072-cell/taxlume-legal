import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import type { GameEvent } from '../src/core/types';
import { TrafficView } from '../src/render/traffic';
import { PlayerView } from '../src/render/player';
import { Particles } from '../src/render/particles';

/** Bugs found in review: each one stays fixed. */

const advance = (g: Game, seconds: number, collect?: GameEvent[]): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    g.update(1 / 60);
    if (collect) collect.push(...g.drainEvents());
  }
};

const bare = (obstacles: Game['obstacles'] = []): Game => {
  const g = new Game(5);
  g.freezeTrack = true;
  g.obstacles = obstacles;
  g.pickups = [];
  g.start();
  return g;
};

describe('after a crash', () => {
  it('distance and score stay frozen at the moment of impact', () => {
    const g = bare([{ id: 1, kind: 'sedan', lane: 1, x: 0, s: 30, variant: 0 }]);
    advance(g, 4);
    expect(g.state).toBe('dead');
    const d = g.distance;
    const score = g.score;
    advance(g, 2);
    expect(g.distance).toBe(d);
    expect(g.score).toBe(score);
  });

  it('a customer reached in the very step that kills you does not pay out', () => {
    const g = bare([{ id: 1, kind: 'sedan', lane: 1, x: 0, s: 40, variant: 0 }]);
    g.order = { item: 0, startS: 0, endS: 40.3, limit: 3, t0: 0, kind: 'normal', hearts: 3, left: 1 };
    g.stops = [{ id: 9, kind: 'customer', s: 40.3, lane: 1, side: 1, item: 0, done: false }];
    g.p.s = 28;
    g.speed = 30;
    const events: GameEvent[] = [];
    advance(g, 3, events);
    const crashAt = events.findIndex((e) => e.type === 'crash');
    expect(crashAt).toBeGreaterThanOrEqual(0);
    expect(events.slice(crashAt).some((e) => e.type === 'deliver')).toBe(false);
  });
});

describe('landings', () => {
  it('an ordinary jump is a soft landing', () => {
    const g = bare();
    advance(g, 0.3);
    g.command('jump');
    const events: GameEvent[] = [];
    advance(g, 1, events);
    const land = events.find((e) => e.type === 'land');
    expect(land).toBeDefined();
    expect(land && land.type === 'land' && land.hard).toBe(false);
  });

  it('coming down from a ramp flight is a hard landing', () => {
    const g = bare([{ id: 1, kind: 'ramp', lane: 1, x: 0, s: 30, variant: 0 }]);
    const events: GameEvent[] = [];
    advance(g, 4, events);
    const lands = events.filter((e) => e.type === 'land');
    expect(lands.some((e) => e.type === 'land' && e.hard)).toBe(true);
  });
});

describe('traffic meshes are pooled safely', () => {
  it('a recycled mesh does not keep a snowman’s yaw', () => {
    const g = bare([{ id: 1, kind: 'snowman', lane: 1, x: 0, s: 40, variant: 0 }]);
    const view = new TrafficView();
    view.sync(g, 1.3);
    const snowman = view.group.children[0];
    expect(snowman.rotation.y).not.toBe(0);
    // the snowman is gone (its mesh goes back to the pool), then a van takes that pooled mesh
    g.obstacles = [];
    view.sync(g, 1.35);
    expect(view.group.children).toHaveLength(0);
    g.obstacles = [{ id: 2, kind: 'van', lane: 1, x: 0, s: 40, variant: 0 }];
    view.sync(g, 1.4);
    expect(view.group.children).toHaveLength(1);
    const van = view.group.children[0];
    expect(van).toBe(snowman); // really reused
    expect(van.rotation.y).toBe(0);
    expect(van.rotation.z).toBe(0);
  });
});

describe('crashing in mid-air', () => {
  it('the bike comes down to the road instead of hovering', () => {
    const g = bare();
    advance(g, 0.4);
    g.command('jump');
    advance(g, 0.15);
    expect(g.p.y).toBeGreaterThan(1);
    g.obstacles = [{ id: 9, kind: 'truck', lane: 1, x: 0, s: g.p.s + 5, variant: 0 }];
    advance(g, 1);
    expect(g.state).toBe('dead');
    const view = new PlayerView();
    const fx = new Particles();
    view.crash(g);
    for (let i = 0; i < 180; i++) view.update(g, 1 / 60, i / 60, fx);
    expect(view.anchor.position.y).toBeLessThan(0.05);
    expect(view.anchor.position.y).toBeGreaterThanOrEqual(0);
  });
});

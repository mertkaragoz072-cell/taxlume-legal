import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { simulate } from '../src/core/bot';
import { CFG, laneX } from '../src/core/config';
import { targetSpeed } from '../src/core/speed';

/** Advances the game in 60 Hz steps (Game.update clamps big deltas). */
const advance = (g: Game, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) g.update(1 / 60);
};

describe('speed curve', () => {
  it('starts at the base speed, rises gradually and never exceeds the cap', () => {
    expect(targetSpeed(0)).toBeCloseTo(CFG.speed.start, 5);
    let prev = 0;
    for (let t = 0; t <= 600; t += 5) {
      const v = targetSpeed(t);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(v).toBeLessThanOrEqual(CFG.speed.max);
      prev = v;
    }
    expect(targetSpeed(60)).toBeGreaterThan(targetSpeed(10));
    expect(targetSpeed(1e6)).toBeCloseTo(CFG.speed.max, 3);
  });
});

describe('player control', () => {
  const fresh = (): Game => {
    const g = new Game(7);
    g.obstacles = [];
    g.pickups = [];
    g.start();
    return g;
  };

  it('changes lanes with left/right and stops at the road edge', () => {
    const g = fresh();
    g.command('left');
    expect(g.p.lane).toBe(0);
    advance(g, 0.5);
    expect(g.p.x).toBeCloseTo(laneX(0), 1);
    g.command('left');
    expect(g.p.lane).toBe(0);
    expect(g.drainEvents().some((e) => e.type === 'bump')).toBe(true);
    g.command('right');
    g.command('right');
    expect(g.p.lane).toBe(2);
  });

  it('jumps to the configured apex and lands again', () => {
    const g = fresh();
    advance(g, 0.1);
    g.command('jump');
    let apex = 0;
    let t = 0;
    while (!g.p.grounded || t === 0) {
      g.update(1 / 60);
      apex = Math.max(apex, g.p.y);
      t += 1 / 60;
      if (t > 2) break;
    }
    const expected = (CFG.player.jumpV ** 2) / (2 * CFG.player.gravity);
    expect(apex).toBeGreaterThan(expected * 0.95);
    expect(apex).toBeLessThan(expected * 1.05);
    expect(g.p.grounded).toBe(true);
    expect(t).toBeCloseTo((2 * CFG.player.jumpV) / CFG.player.gravity, 1);
  });

  it('ducks for a limited time and fast-falls when ducking mid-air', () => {
    const g = fresh();
    g.command('duck');
    expect(g.playerHeight).toBe(CFG.player.heightDuck);
    advance(g, CFG.player.duckTime + 0.05);
    expect(g.playerHeight).toBe(CFG.player.heightStand);
    g.command('jump');
    advance(g, 0.2);
    const yBefore = g.p.y;
    g.command('duck');
    advance(g, 0.05);
    expect(g.p.y).toBeLessThan(yBefore);
  });

  it('buffers a jump pressed just before landing', () => {
    const g = fresh();
    g.command('jump');
    advance(g, 0.62);
    g.command('jump'); // pressed late in the air
    advance(g, 0.4);
    // landed and immediately jumped again, so we are airborne
    expect(g.p.grounded).toBe(false);
  });
});

describe('collisions', () => {
  const setup = (kind: 'sedan' | 'barrier' | 'arch' | 'ramp', x = 0) => {
    const g = new Game(3);
    g.obstacles = [{ id: 900, kind, lane: 1, x, s: 30, variant: 0 }];
    g.pickups = [];
    g.start();
    return g;
  };
  const run = (g: Game, seconds: number, fn?: (g: Game, t: number) => void) => {
    for (let t = 0; t < seconds && g.state === 'playing'; t += 1 / 60) {
      fn?.(g, t);
      g.update(1 / 60);
    }
  };

  it('crashes into a car in the same lane', () => {
    const g = setup('sedan');
    run(g, 5);
    expect(g.state).toBe('dead');
    expect(g.killedBy?.kind).toBe('sedan');
  });

  it('passes a car in the neighbouring lane', () => {
    const g = setup('sedan');
    g.command('left');
    run(g, 5);
    expect(g.state).toBe('playing');
  });

  it('can jump a barrier but not drive through it', () => {
    const blocked = setup('barrier');
    run(blocked, 5);
    expect(blocked.state).toBe('dead');

    const g = setup('barrier');
    run(g, 5, (gg) => {
      const front = 30 - 0.45 - (gg.p.s + CFG.player.halfL);
      if (front < 0.3 * gg.speed && gg.p.grounded && front > 0) gg.command('jump');
    });
    expect(g.state).toBe('playing');
  });

  it('requires ducking under an arch', () => {
    const standing = setup('arch');
    run(standing, 5);
    expect(standing.state).toBe('dead');

    const g = setup('arch');
    run(g, 5, (gg) => {
      const front = 30 - 0.6 - (gg.p.s + CFG.player.halfL);
      if (front < 0.15 * gg.speed && front > 0) gg.command('duck');
    });
    expect(g.state).toBe('playing');
  });

  it('launches off a ramp and clears the car behind it', () => {
    const g = new Game(3);
    g.obstacles = [
      { id: 1, kind: 'ramp', lane: 1, x: 0, s: 30, variant: 0 },
      { id: 2, kind: 'sedan', lane: 1, x: 0, s: 30 + 3.75 + 2.2 + 2.2, variant: 0 },
    ];
    g.pickups = [];
    g.start();
    let launched = false;
    let peak = 0;
    run(g, 5, (gg) => {
      for (const e of gg.drainEvents()) if (e.type === 'launch') launched = true;
      peak = Math.max(peak, gg.p.y);
    });
    expect(launched).toBe(true);
    expect(peak).toBeGreaterThan(3);
    expect(g.state).toBe('playing');
  });

  it('crashes when steering into the side of a ramp', () => {
    const g = new Game(3);
    g.obstacles = [{ id: 1, kind: 'ramp', lane: 2, x: laneX(2), s: 30, variant: 0 }];
    g.pickups = [];
    g.start();
    run(g, 5, (gg) => {
      if (gg.p.s > 26.5 && gg.p.lane === 1) gg.command('right');
    });
    expect(g.state).toBe('dead');
  });

  it('collects coins and counts them in the score', () => {
    const g = new Game(3);
    g.obstacles = [];
    g.pickups = [
      { id: 1, x: 0, y: 0.95, s: 20, taken: false },
      { id: 2, x: 0, y: 0.95, s: 25, taken: false },
      { id: 3, x: laneX(2), y: 0.95, s: 28, taken: false },
    ];
    g.start();
    run(g, 4);
    expect(g.coins).toBe(2);
    expect(g.score).toBe(Math.floor(g.distance) + 2 * CFG.score.coinValue);
  });
});

describe('endless track', () => {
  it('is deterministic for a seed and different across seeds', () => {
    const sig = (seed: number) => {
      const g = new Game(seed);
      return g.obstacles.map((o) => `${o.kind}@${o.lane}:${o.s.toFixed(2)}`).join('|');
    };
    expect(sig(5)).toBe(sig(5));
    expect(sig(5)).not.toBe(sig(6));
  });

  it('keeps generating ahead of the player and culls what is behind', () => {
    const g = new Game(11);
    g.start();
    for (let i = 0; i < 60 * 40 && g.state === 'playing'; i++) {
      // stay alive by cheating the collision list
      g.obstacles = g.obstacles.filter((o) => Math.abs(o.s - g.p.s) > 14 || o.s < g.p.s - 14);
      g.update(1 / 60);
    }
    const ahead = Math.max(...g.obstacles.map((o) => o.s));
    expect(ahead).toBeGreaterThan(g.p.s + CFG.track.horizon * 0.7);
    expect(g.obstacles.length).toBeLessThan(120);
    expect(g.pickups.length).toBeLessThan(400);
  });

  it('is survivable: the autopilot lives through many seeds at rising speed', () => {
    const results = [];
    for (let seed = 1; seed <= 24; seed++) {
      const g = new Game(seed * 7919);
      results.push({ seed, ...simulate(g, 180) });
    }
    const dead = results.filter((r) => !r.survived);
    expect(dead, JSON.stringify(dead)).toHaveLength(0);
    // Sanity: it actually travelled and picked up coins.
    for (const r of results) {
      expect(r.distance).toBeGreaterThan(3000);
      expect(r.coins).toBeGreaterThan(40);
    }
  }, 120_000);

  it('the autopilot is also survivable at a low frame rate', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = simulate(new Game(seed * 31), 90, { fps: 30 });
      expect(r.survived, `seed ${seed}: ${r.killer}`).toBe(true);
    }
  }, 60_000);
});

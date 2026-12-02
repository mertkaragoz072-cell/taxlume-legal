import { describe, expect, it } from 'vitest';
import { Game } from '../src/core/game';
import { Tutorial, type TutorialStep } from '../src/tutorial';
import { SPECS, type GameEvent } from '../src/core/types';

/** A scripted "good student": does exactly what each lesson asks. */
function play(g: Game, tut: Tutorial, opts: { skipJump?: boolean } = {}, seconds = 160): { steps: TutorialStep[]; crashed: boolean } {
  const steps: TutorialStep[] = [];
  let swiped = 0;
  const dt = 1 / 60;
  let refused = 0;
  for (let t = 0; t < seconds && !tut.finished; t += dt) {
    if (steps[steps.length - 1] !== tut.step) steps.push(tut.step);
    const p = g.p;
    if (tut.step === 'lane' && swiped < 2 && t > 1) {
      g.command(swiped++ % 2 ? 'right' : 'left');
    } else if (tut.step === 'jump') {
      const o = g.obstacles[0];
      if (o && !(opts.skipJump && refused < 2) && o.s - SPECS.barrier.len / 2 - (p.s + 0.85) < 0.3 * g.speed && p.grounded && o.s > p.s) g.command('jump');
      if (o && opts.skipJump && o.s < p.s - 3) refused++;
    } else if (tut.step === 'duck') {
      const o = g.obstacles[0];
      if (o && o.s - SPECS.arch.len / 2 - (p.s + 0.85) < 0.17 * g.speed && o.s > p.s) g.command('duck');
    } else if (tut.step === 'shop') {
      const shop = g.stops.find((s) => s.kind === 'shop' && !s.done);
      if (shop && shop.lane !== p.lane) g.command(shop.lane < p.lane ? 'left' : 'right');
    }
    g.update(dt);
    for (const e of g.drainEvents() as GameEvent[]) tut.onEvent(e);
    tut.update(dt);
  }
  return { steps, crashed: g.state === 'dead' };
}

describe('the tutorial', () => {
  const fresh = (): { g: Game; tut: Tutorial } => {
    const g = new Game(5);
    g.start();
    const tut = new Tutorial(g);
    tut.start();
    return { g, tut };
  };

  it('walks a student through every lesson in order and then hands over to the real game', () => {
    const { g, tut } = fresh();
    const r = play(g, tut);
    expect(r.steps).toEqual(['lane', 'jump', 'duck', 'shop', 'deliver', 'done']);
    expect(tut.finished).toBe(true);
    expect(r.crashed).toBe(false);
    expect(g.deliveries).toBe(1);
    expect(g.assist).toBe(false);
    expect(g.freezeTrack).toBe(false);
    // nothing is waiting at the rider's feet when the real game takes over
    expect(g.obstacles.filter((o) => o.s < g.p.s + 40)).toHaveLength(0);
    // the endless track is back: obstacles appear ahead again
    for (let i = 0; i < 60 * 8; i++) g.update(1 / 60);
    expect(g.obstacles.some((o) => o.s > g.p.s)).toBe(true);
  });

  it('is harmless: nothing can hurt the rider while it lasts', () => {
    const { g, tut } = fresh();
    g.command('right');
    g.command('left');
    tut.onEvent({ type: 'lane', from: 1, to: 2 });
    tut.onEvent({ type: 'lane', from: 2, to: 1 });
    expect(tut.step).toBe('jump');
    // never jump: drive straight through the barriers
    for (let i = 0; i < 60 * 8; i++) {
      g.update(1 / 60);
      tut.update(1 / 60);
    }
    expect(g.state).toBe('playing');
  });

  it('offers a lesson again when it was missed', () => {
    const { g, tut } = fresh();
    tut.onEvent({ type: 'lane', from: 1, to: 2 });
    tut.onEvent({ type: 'lane', from: 2, to: 1 });
    const first = g.obstacles[0].id;
    for (let i = 0; i < 60 * 10 && g.obstacles[0].id === first; i++) {
      g.update(1 / 60);
      tut.update(1 / 60);
    }
    expect(tut.step).toBe('jump');
    expect(g.obstacles[0].id).not.toBe(first);
    expect(g.obstacles[0].s).toBeGreaterThan(g.p.s);
  });

  it('can be skipped at any time', () => {
    const { g, tut } = fresh();
    tut.finish();
    expect(tut.finished).toBe(true);
    expect(g.assist).toBe(false);
  });
});

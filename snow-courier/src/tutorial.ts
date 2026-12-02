import { laneX } from './core/config';
import type { Game } from './core/game';
import type { GameEvent } from './core/types';

export type TutorialStep = 'lane' | 'jump' | 'duck' | 'shop' | 'deliver' | 'done';

let nextId = 7_000_000_000;

/**
 * A guided first run: the road is empty and harmless ("assist"), and the game places exactly one lesson
 * at a time — change lane, jump a barrier wall, duck under an arch, take an order, deliver it — waiting
 * for the player to actually do it before moving on. A missed lesson is simply offered again.
 */
export class Tutorial {
  step: TutorialStep = 'lane';
  /** Set once the last lesson has been completed or the tutorial was skipped. */
  finished = false;
  private lanes = 0;
  private did = false;
  private marker = 0;
  private stepTime = 0;
  private doneTime = 0;

  constructor(private g: Game) {}

  start(): void {
    const g = this.g;
    g.assist = true;
    g.freezeTrack = true;
    g.obstacles = [];
    g.pickups = [];
    g.stops = [];
  }

  /** Ends the tutorial: the normal endless track takes over. */
  finish(): void {
    this.g.resumeTrack();
    this.finished = true;
    this.step = 'done';
  }

  private lesson(step: TutorialStep): void {
    this.step = step;
    this.did = false;
    this.stepTime = 0;
    this.arm();
  }

  /** (Re-)places the obstacle / shop for the current lesson ahead of the rider. */
  private arm(): void {
    const g = this.g;
    const s = g.p.s;
    switch (this.step) {
      case 'jump': {
        g.obstacles = [0, 1, 2].map((l) => ({ id: nextId++, kind: 'barrier' as const, lane: l, x: laneX(l), s: s + 52, variant: l }));
        this.marker = s + 52;
        break;
      }
      case 'duck': {
        g.obstacles = [{ id: nextId++, kind: 'arch' as const, lane: 1, x: 0, s: s + 58, variant: 0 }];
        this.marker = s + 58;
        break;
      }
      case 'shop': {
        // The shop stands at the kerb, so its pad is in an edge lane: the one the rider is in, or the right one.
        const lane = g.p.lane === 0 ? 0 : 2;
        g.stops = [{ id: nextId++, kind: 'shop', s: s + 80, lane, side: lane === 0 ? -1 : 1, item: 0, done: false }];
        this.marker = s + 80;
        break;
      }
      default:
        break;
    }
  }

  onEvent(e: GameEvent): void {
    if (this.finished) return;
    switch (e.type) {
      case 'lane':
        if (this.step === 'lane' && ++this.lanes >= 2) this.lesson('jump');
        break;
      case 'jump':
        if (this.step === 'jump') this.did = true;
        break;
      case 'duck':
        if (this.step === 'duck') this.did = true;
        break;
      case 'pickup':
        if (this.step === 'shop') this.lesson('deliver');
        break;
      case 'missed':
        if (this.step === 'shop') this.arm();
        break;
      case 'deliver':
        if (this.step === 'deliver') {
          this.step = 'done';
          this.doneTime = 0;
        }
        break;
      default:
        break;
    }
  }

  update(dt: number): void {
    if (this.finished) return;
    const g = this.g;
    this.stepTime += dt;
    if (this.step === 'done') {
      this.doneTime += dt;
      if (this.doneTime > 2.6) this.finish();
      return;
    }
    // Passed the barrier / arch: moving on if the right move was made, otherwise try again.
    if ((this.step === 'jump' || this.step === 'duck') && g.p.s > this.marker + 4) {
      if (this.did) this.lesson(this.step === 'jump' ? 'duck' : 'shop');
      else this.arm();
      return;
    }
    // Never leave the rider stuck on a lesson that cannot be completed.
    if (this.stepTime > 45 && (this.step === 'jump' || this.step === 'duck' || this.step === 'shop')) {
      this.stepTime = 0;
      this.arm();
    }
    if (this.step === 'lane') g.obstacles = [];
  }
}

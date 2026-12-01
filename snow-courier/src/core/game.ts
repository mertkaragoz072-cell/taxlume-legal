import { CFG, laneX } from './config';
import { clamp } from './rng';
import { rampLaunchVy, targetSpeed } from './speed';
import { TrackGenerator } from './track';
import { SPECS, type Command, type GameEvent, type Obstacle, type Pickup } from './types';

export type GameState = 'ready' | 'playing' | 'dead';

export interface PlayerState {
  /** Lane the rider is heading for (0..2). */
  lane: number;
  /** Lateral position (m). */
  x: number;
  /** Height above the road under the rider (m). */
  y: number;
  vy: number;
  /** Distance along the track (m). */
  s: number;
  grounded: boolean;
  /** Seconds of ducking left. */
  duckT: number;
  /** Currently climbing a ramp. */
  onRamp: boolean;
}

const FIXED_STEP = 1 / 120;

/**
 * Pure gameplay simulation: no rendering, no DOM. The 3D view and the HUD read
 * its state every frame and drain `events`. Deterministic for a given seed and
 * command stream, which the unit tests and the autopilot rely on.
 */
export class Game {
  state: GameState = 'ready';
  readonly p: PlayerState = Game.freshPlayer();
  obstacles: Obstacle[] = [];
  pickups: Pickup[] = [];
  events: GameEvent[] = [];

  time = 0;
  speed = 0;
  coins = 0;
  /** Time since the crash (s). */
  deadTime = 0;
  killedBy: Obstacle | null = null;
  /** Latest checkpoint index reached. */
  checkpoint = 0;

  /** Test / debug hook: stop generating new obstacles (hand-built scenes). */
  freezeTrack = false;
  private track: TrackGenerator;
  private bufferedJump = 0;
  private bufferedDuck = 0;
  private accumulator = 0;
  private startS = 0;
  private crashDistance = 0;
  /** Ramp the rider is currently driving up (null when on flat road). */
  private curRamp: Obstacle | null = null;
  private groundRamp: Obstacle | null = null;

  constructor(public seed = 1) {
    this.track = new TrackGenerator(seed);
    this.ensureTrack();
  }

  private static freshPlayer(): PlayerState {
    return { lane: 1, x: 0, y: 0, vy: 0, s: 0, grounded: true, duckT: 0, onRamp: false };
  }

  /** Metres travelled (frozen at the moment of a crash, the dead slide does not count). */
  get distance(): number {
    return this.state === 'dead' ? this.crashDistance : Math.max(0, this.p.s - this.startS);
  }

  get score(): number {
    return Math.floor(this.distance) + this.coins * CFG.score.coinValue;
  }

  /** Progress (0..1) towards the next checkpoint. */
  get checkpointProgress(): number {
    return (this.distance % CFG.score.checkpoint) / CFG.score.checkpoint;
  }

  get playerHeight(): number {
    return this.p.duckT > 0 ? CFG.player.heightDuck : CFG.player.heightStand;
  }

  reset(seed = this.seed): void {
    this.seed = seed;
    this.state = 'ready';
    Object.assign(this.p, Game.freshPlayer());
    this.obstacles = [];
    this.pickups = [];
    this.events = [];
    this.time = 0;
    this.speed = 0;
    this.coins = 0;
    this.deadTime = 0;
    this.killedBy = null;
    this.checkpoint = 0;
    this.crashDistance = 0;
    this.bufferedJump = 0;
    this.bufferedDuck = 0;
    this.accumulator = 0;
    this.curRamp = null;
    this.freezeTrack = false;
    this.track = new TrackGenerator(seed);
    this.ensureTrack();
  }

  start(): void {
    if (this.state === 'ready') this.state = 'playing';
  }

  command(cmd: Command): void {
    if (this.state !== 'playing') return;
    const p = this.p;
    switch (cmd) {
      case 'left':
      case 'right': {
        const dir = cmd === 'left' ? -1 : 1;
        const to = p.lane + dir;
        if (to < 0 || to >= CFG.lane.count) {
          this.events.push({ type: 'bump', dir });
        } else {
          this.events.push({ type: 'lane', from: p.lane, to });
          p.lane = to;
        }
        break;
      }
      case 'jump':
        if (p.grounded && !p.onRamp) this.doJump();
        else this.bufferedJump = CFG.player.inputBuffer;
        break;
      case 'duck':
        if (!p.grounded) {
          p.vy = Math.min(p.vy, -CFG.player.fastFall);
          this.bufferedDuck = CFG.player.inputBuffer * 4;
        } else {
          this.doDuck();
        }
        break;
    }
  }

  /** Advances the simulation by `dt` seconds (internally sub-stepped). */
  update(dt: number): void {
    this.accumulator += Math.min(dt, 0.1);
    while (this.accumulator >= FIXED_STEP) {
      this.accumulator -= FIXED_STEP;
      this.step(FIXED_STEP);
    }
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ------------------------------------------------------------------------

  private step(dt: number): void {
    const p = this.p;
    if (this.state === 'ready') return;

    if (this.state === 'dead') {
      this.deadTime += dt;
      this.speed = Math.max(0, this.speed - 55 * dt);
      p.s += this.speed * dt;
      return;
    }

    this.time += dt;
    const target = targetSpeed(this.time);
    const a = CFG.speed.accel * dt;
    this.speed += clamp(target - this.speed, -a, a);
    p.s += this.speed * dt;
    this.ensureTrack();

    // Lateral movement: exponential approach to the lane centre.
    const dx = laneX(p.lane) - p.x;
    p.x = Math.abs(dx) < 0.004 ? laneX(p.lane) : p.x + dx * (1 - Math.exp(-CFG.player.laneRate * dt));

    this.stepVertical(dt);

    if (p.duckT > 0) p.duckT = Math.max(0, p.duckT - dt);
    this.bufferedJump = Math.max(0, this.bufferedJump - dt);
    this.bufferedDuck = Math.max(0, this.bufferedDuck - dt);

    this.collide();
    if (this.state === 'playing') this.collect();

    const cp = Math.floor(this.distance / CFG.score.checkpoint);
    if (this.state === 'playing' && cp > this.checkpoint) {
      this.checkpoint = cp;
      this.events.push({ type: 'checkpoint', index: cp });
    }
    this.cull();
  }

  private doJump(): void {
    const p = this.p;
    p.vy = CFG.player.jumpV;
    p.grounded = false;
    p.duckT = 0;
    this.bufferedJump = 0;
    this.events.push({ type: 'jump' });
  }

  private doDuck(): void {
    if (this.p.duckT <= 0) this.events.push({ type: 'duck' });
    this.p.duckT = CFG.player.duckTime;
    this.bufferedDuck = 0;
  }

  /** Height of the ramp surface under the rider's front wheel, 0 if none. */
  private groundHeight(): number {
    const p = this.p;
    const sFront = p.s + 0.35;
    let h = 0;
    this.groundRamp = null;
    for (const o of this.obstacles) {
      if (o.kind !== 'ramp') continue;
      const sp = SPECS.ramp;
      if (Math.abs(p.x - o.x) > sp.w / 2 - 0.25) continue;
      const z = sFront - (o.s - sp.len / 2);
      if (z < 0 || z > sp.len) continue;
      const hh = (z / sp.len) * sp.h;
      if (hh >= h) {
        h = hh;
        this.groundRamp = o;
      }
    }
    return h;
  }

  private stepVertical(dt: number): void {
    const p = this.p;
    const ground = this.groundHeight();
    if (p.grounded) {
      if (ground < p.y - 0.3) {
        const r = this.curRamp;
        const pastEnd = r !== null && p.s + 0.35 > r.s + SPECS.ramp.len / 2;
        p.grounded = false;
        p.onRamp = false;
        this.curRamp = null;
        if (pastEnd) {
          // Rolled off the top of a ramp: launch.
          p.vy = rampLaunchVy(this.speed);
          this.events.push({ type: 'launch' });
        } else {
          // Slid off the side of a ramp: just drop.
          p.vy = 0;
        }
      } else {
        p.y = ground;
        p.onRamp = ground > 0.05;
        this.curRamp = p.onRamp ? this.groundRamp : null;
      }
    }
    if (!p.grounded) {
      p.vy -= CFG.player.gravity * dt;
      p.y += p.vy * dt;
      if (p.y <= ground && p.vy <= 0) {
        // A normal jump lands at -jumpV (14 m/s): only ramp flights and fast-falls are "hard".
        const hard = p.vy < -CFG.player.jumpV - 2;
        p.y = ground;
        p.vy = 0;
        p.grounded = true;
        p.onRamp = ground > 0.05;
        this.curRamp = p.onRamp ? this.groundRamp : null;
        this.events.push({ type: 'land', hard });
        if (this.bufferedJump > 0 && !p.onRamp) this.doJump();
        else if (this.bufferedDuck > 0) this.doDuck();
      }
    }
  }

  private collide(): void {
    const p = this.p;
    const m = CFG.collision;
    const height = this.playerHeight;
    for (const o of this.obstacles) {
      const sp = SPECS[o.kind];
      if (!sp.solid && o.kind !== 'ramp') continue;
      const ds = Math.abs(p.s - o.s);
      if (ds > 10) continue;
      const hx = sp.w / 2 + CFG.player.halfW - m.marginX;
      const hs = sp.len / 2 + CFG.player.halfL - m.marginS;
      if (Math.abs(p.x - o.x) >= hx || ds >= hs) continue;

      let hit: boolean;
      if (o.kind === 'ramp') {
        // Only the side wall is dangerous: hitting it below the surface.
        const z = clamp(p.s + 0.35 - (o.s - sp.len / 2), 0, sp.len);
        hit = p.y < (z / sp.len) * sp.h - 0.45;
      } else if (sp.duckable) {
        hit = p.y + height > sp.clearance && p.y < sp.h;
      } else {
        hit = p.y < sp.h - m.marginY;
      }
      if (hit) {
        this.crash(o);
        return;
      }
    }
  }

  private crash(by: Obstacle): void {
    this.crashDistance = this.distance;
    this.state = 'dead';
    this.killedBy = by;
    this.deadTime = 0;
    this.events.push({ type: 'crash', by });
  }

  private collect(): void {
    const p = this.p;
    const cy = p.y + this.playerHeight * 0.5;
    const reach = 0.9 + this.speed * 0.012;
    for (const c of this.pickups) {
      if (c.taken) continue;
      if (Math.abs(c.s - p.s) > reach + 1) continue;
      if (Math.abs(c.x - p.x) < 0.95 && Math.abs(c.s - p.s) < reach && Math.abs(c.y - cy) < 1.15) {
        c.taken = true;
        this.coins++;
        this.events.push({ type: 'coin', pickup: c });
      }
    }
  }

  private ensureTrack(): void {
    if (this.freezeTrack) return;
    const rows = this.track.fill(this.p.s + CFG.track.horizon, Math.max(this.speed, targetSpeed(this.time)));
    if (rows.obstacles.length) this.obstacles.push(...rows.obstacles);
    if (rows.pickups.length) this.pickups.push(...rows.pickups);
  }

  private cull(): void {
    const limit = this.p.s - CFG.track.behind;
    if (this.obstacles.length && this.obstacles[0].s + 12 < limit) {
      this.obstacles = this.obstacles.filter((o) => o.s + 12 > limit);
    }
    if (this.pickups.length && this.pickups[0].s < limit) {
      this.pickups = this.pickups.filter((c) => c.s > limit);
    }
  }
}

import { CFG, laneX } from './config';
import { Rng, clamp } from './rng';
import { emptyStats, type RunStats } from '../missions';
import { rampLaunchVy, targetSpeed } from './speed';
import { clearOfTunnel, iceAt, stormAt } from './world';
import { TrackGenerator } from './track';
import { tuneFor, type GameOptions, type Tune } from './progression';
import { SPECS, isRamp, type Command, type GameEvent, type Obstacle, type Order, type Pickup, type PowerKind, type Stop } from './types';

export type GameState = 'ready' | 'playing' | 'dead';

export interface PlayerState {
  /** Lane the rider is heading for (0..2). */
  lane: number;
  /** Lateral position (m) and speed (m/s): the rider glides between lanes. */
  x: number;
  vx: number;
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

/** The hostile drone's chase (see CFG.drone): null while it is not around. */
export interface DroneState {
  phase: 'in' | 'warn' | 'wait' | 'out';
  /** Seconds in the current phase. */
  t: number;
  /** Lane under attack and seconds until the bomb lands (warn phase). */
  lane: number;
  warnT: number;
  warnTotal: number;
  strikes: number;
  hits: number;
}

const CMD_CODE: Record<Command, number> = { left: 0, right: 1, jump: 2, duck: 3 };
/** Log code of a revive. */
export const REVIVE_CODE = 4;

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
  /** Roadside shops and customers. */
  stops: Stop[] = [];
  events: GameEvent[] = [];

  time = 0;
  speed = 0;
  coins = 0;
  /** Time since the crash (s). */
  deadTime = 0;
  killedBy: Obstacle | null = null;
  /** The order being carried, if any. */
  order: Order | null = null;
  /** Orders delivered this run, and the score bonus they earned. */
  deliveries = 0;
  bonus = 0;
  /** Start of the current leg (last delivery / missed shop): the progress bar runs from here. */
  legStartS = 0;
  /** Points from coins, near misses, tricks and smashes (all multiplied by the combo). */
  points = 0;
  combo = 0;
  /** Seconds left before the combo drops back to zero. */
  comboT = 0;
  /** Seconds left of each power-up (a shield lasts until it is hit, up to a cap). */
  power: Record<PowerKind, number> = { magnet: 0, shield: 0, turbo: 0 };
  /** Seconds of invulnerability left (after a shield breaks or a turbo ends). */
  invuln = 0;
  /** Tricks done in the current ramp flight. */
  tricks = 0;
  /** Counters for missions and achievements. */
  readonly stats: RunStats = emptyStats();
  /** The road under the rider is icy right now. */
  onIce = false;
  private stormOn = false;
  /** What upgrades and the companion do in this run. */
  tune: Tune = tuneFor();
  opts: GameOptions = {};
  /** Hits the current shield can still take. */
  shieldCharges = 0;
  drone: DroneState | null = null;
  /** Seconds of slowdown left after a drone hit. */
  slowT = 0;
  /** Simulation steps run so far, and the commands given at which step: enough to replay the run exactly. */
  steps = 0;
  /** Steps of the slide since the last crash (they are not counted in `steps`; a revive needs them to replay exactly). */
  deadSteps = 0;
  log: [number, number, number?][] = [];
  private droneDueS: number = CFG.drone.first;
  private droneRng: Rng;

  /** Test / debug hook: stop generating new obstacles (hand-built scenes). */
  freezeTrack = false;
  /** Training wheels (the tutorial): nothing can hurt the rider. */
  assist = false;

  /**
   * Gets the rider going again after a crash (the rewarded-ad second chance): everything within reach ahead is
   * knocked out of the way, the rider is safe for a moment, and the slide after the crash is not counted.
   */
  revive(): void {
    if (this.state !== 'dead') return;
    const p = this.p;
    this.startS += p.s - this.crashS;
    for (const o of this.obstacles) if (o.smashed === undefined && o.s > p.s - 8 && o.s < p.s + 45) o.smashed = this.time;
    this.log.push([this.steps, REVIVE_CODE, this.deadSteps]);
    this.deadSteps = 0;
    this.flight = false;
    this.tricks = 0;
    this.trickCd = 0;
    this.state = 'playing';
    this.killedBy = null;
    this.deadTime = 0;
    p.y = 0;
    p.vy = 0;
    p.grounded = true;
    p.onRamp = false;
    p.duckT = 0;
    p.x = laneX(p.lane);
    p.vx = 0;
    this.speed = Math.max(this.speed, targetSpeed(this.time) * 0.8);
    this.invuln = 2.5;
    this.combo = 0;
    this.bufferedJump = this.bufferedDuck = 0;
    this.events.push({ type: 'revive' });
  }

  /** Ends a hand-built stretch: the endless track continues from a safe distance ahead. */
  resumeTrack(): void {
    this.assist = false;
    this.freezeTrack = false;
    this.obstacles = this.obstacles.filter((o) => o.s > this.p.s + 40);
    this.track.skipTo(this.p.s + 60);
  }
  private track: TrackGenerator;
  private sideRng: Rng;
  private bufferedJump = 0;
  private bufferedDuck = 0;
  private accumulator = 0;
  private startS = 0;
  private crashDistance = 0;
  /** Where the last crash happened (m along the track). */
  private crashS = 0;
  /** Ramp the rider is currently driving up (null when on flat road). */
  private curRamp: Obstacle | null = null;
  private groundRamp: Obstacle | null = null;
  /** Airborne after leaving a ramp: sideways swipes are tricks, not lane changes. */
  private flight = false;
  private trickCd = 0;

  constructor(public seed = 1, opts: GameOptions = {}) {
    this.opts = opts;
    this.tune = tuneFor(opts);
    this.sideRng = new Rng(seed ^ 0x5bd1e995);
    this.droneRng = new Rng(seed ^ 0x0d0e5);
    this.droneDueS = CFG.drone.first + this.droneRng.range(0, 300);
    this.track = new TrackGenerator(seed);
    this.ensureTrack();
  }

  private static freshPlayer(): PlayerState {
    return { lane: 1, x: 0, vx: 0, y: 0, vy: 0, s: 0, grounded: true, duckT: 0, onRamp: false };
  }

  /** Metres travelled (frozen at the moment of a crash, the dead slide does not count). */
  get distance(): number {
    return this.state === 'dead' ? this.crashDistance : Math.max(0, this.p.s - this.startS);
  }

  get score(): number {
    return Math.floor(this.distance) + this.points + this.bonus;
  }

  /** Combo multiplier: +1 for every `perMult` combo, up to the cap. */
  get mult(): number {
    return Math.min(CFG.combo.maxMult, 1 + Math.floor(this.combo / CFG.combo.perMult));
  }

  /** Cannot be hurt right now (turbo, or the grace period after a shield / turbo). */
  get protectedNow(): boolean {
    return this.power.turbo > 0 || this.invuln > 0;
  }

  /** The next shop that is still waiting (null while it has not been generated yet). */
  get nextShop(): Stop | null {
    for (const s of this.stops) if (s.kind === 'shop' && !s.done) return s;
    return null;
  }

  /** The customer of the order being carried. */
  get customer(): Stop | null {
    for (const s of this.stops) if (s.kind === 'customer' && !s.done) return s;
    return null;
  }

  /** Metres to the next goal: the customer when carrying, otherwise the next shop (estimated until it exists). */
  get goalDistance(): number {
    if (this.order) return Math.max(0, (this.customer?.s ?? this.order.endS) - this.p.s);
    const shop = this.nextShop;
    return Math.max(0, (shop ? shop.s : this.track.nextShopHint) - this.p.s);
  }

  /** Progress (0..1) along the current leg: shop → customer, or last stop → next shop. */
  get legProgress(): number {
    const p = this.p;
    if (this.order) return clamp((p.s - this.order.startS) / Math.max(1, this.order.endS - this.order.startS), 0, 1);
    const shop = this.nextShop;
    const target = shop ? shop.s : this.track.nextShopHint;
    return clamp((p.s - this.legStartS) / Math.max(1, target - this.legStartS), 0, 1);
  }

  /** A snapshot of the run for the missions: counters plus the live distance, deliveries and score. */
  runStats(): RunStats {
    return { ...this.stats, distance: this.distance, deliveries: this.deliveries, score: this.score };
  }

  /** Fraction (1 → 0) of the order's tip time left; 0 when late or not carrying. */
  get orderTimeLeft(): number {
    const o = this.order;
    return o ? clamp(1 - (this.time - o.t0) / o.limit, 0, 1) : 0;
  }

  get playerHeight(): number {
    return this.p.duckT > 0 ? CFG.player.heightDuck : CFG.player.heightStand;
  }

  reset(seed = this.seed, opts: GameOptions = this.opts): void {
    this.seed = seed;
    this.opts = opts;
    this.tune = tuneFor(opts);
    this.shieldCharges = 0;
    this.drone = null;
    this.slowT = 0;
    this.steps = 0;
    this.deadSteps = 0;
    this.startS = 0;
    this.crashS = 0;
    this.groundRamp = null;
    this.log = [];
    this.droneRng = new Rng(seed ^ 0x0d0e5);
    this.droneDueS = CFG.drone.first + this.droneRng.range(0, 300);
    this.state = 'ready';
    Object.assign(this.p, Game.freshPlayer());
    this.obstacles = [];
    this.pickups = [];
    this.stops = [];
    this.events = [];
    this.time = 0;
    this.speed = 0;
    this.coins = 0;
    this.deadTime = 0;
    this.killedBy = null;
    this.order = null;
    this.deliveries = 0;
    this.bonus = 0;
    this.legStartS = 0;
    this.points = 0;
    this.combo = 0;
    this.comboT = 0;
    this.power = { magnet: 0, shield: 0, turbo: 0 };
    this.invuln = 0;
    this.tricks = 0;
    Object.assign(this.stats, emptyStats());
    this.onIce = false;
    this.stormOn = false;
    this.flight = false;
    this.trickCd = 0;
    this.crashDistance = 0;
    this.bufferedJump = 0;
    this.bufferedDuck = 0;
    this.accumulator = 0;
    this.curRamp = null;
    this.freezeTrack = false;
    this.assist = false;
    this.sideRng = new Rng(seed ^ 0x5bd1e995);
    this.track = new TrackGenerator(seed);
    this.ensureTrack();
  }

  start(): void {
    if (this.state !== 'ready') return;
    this.state = 'playing';
    // The penguin's gift: the first crash of the run is forgiven.
    if (this.tune.startShield) {
      this.power.shield = CFG.power.shieldMax;
      this.shieldCharges = 1;
    }
  }

  command(cmd: Command): void {
    if (this.state !== 'playing') return;
    this.log.push([this.steps, CMD_CODE[cmd]]);
    const p = this.p;
    switch (cmd) {
      case 'left':
      case 'right': {
        const dir = cmd === 'left' ? -1 : 1;
        // Off a ramp, a sideways swipe is a trick (barrel roll), not a lane change.
        if (this.flight && !p.grounded && p.y > CFG.trick.minHeight) {
          if (this.tricks < CFG.trick.max && this.trickCd <= 0) {
            this.tricks++;
            this.trickCd = CFG.trick.cooldown;
            this.events.push({ type: 'trick', dir, count: this.tricks });
          }
          break;
        }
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
      this.deadSteps++;
      this.deadTime += dt;
      this.speed = Math.max(0, this.speed - 55 * dt);
      p.s += this.speed * dt;
      return;
    }

    this.steps++;
    this.time += dt;
    this.tickTimers(dt);
    this.updateZones();
    this.updateDrone(dt);
    const turbo = this.power.turbo > 0;
    const target = targetSpeed(this.time) * (turbo ? CFG.power.turboSpeedMul : 1) * (this.slowT > 0 ? CFG.drone.slowMul : 1);
    const a = (turbo ? CFG.power.turboAccel : CFG.speed.accel) * dt;
    this.speed += clamp(target - this.speed, -a, a);
    p.s += this.speed * dt;
    this.ensureTrack();

    // Lateral movement: a critically damped glide to the lane centre. It eases out of one lane and into the next
    // (no sudden start, no overshoot), and a new swipe in mid-glide carries the speed over. Plain arithmetic, so a
    // replay plays out the same on every engine.
    const laneTo = laneX(p.lane);
    const omega = CFG.player.laneRate * (this.onIce ? CFG.ice.laneMul : 1);
    const k = omega * dt;
    const decay = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
    const change = p.x - laneTo;
    const carry = (p.vx + omega * change) * dt;
    p.vx = (p.vx - omega * carry) * decay;
    p.x = laneTo + (change + carry) * decay;
    if (Math.abs(p.x - laneTo) < 0.004 && Math.abs(p.vx) < 0.05) {
      p.x = laneTo;
      p.vx = 0;
    }

    this.stepVertical(dt);

    if (p.duckT > 0) p.duckT = Math.max(0, p.duckT - dt);
    this.bufferedJump = Math.max(0, this.bufferedJump - dt);
    this.bufferedDuck = Math.max(0, this.bufferedDuck - dt);

    this.applyDynamics();
    this.collide();
    if (this.state === 'playing') this.nearMisses();
    if (this.state === 'playing') this.collect();
    if (this.state === 'playing') {
      if (this.power.magnet > 0) this.pullCoins(dt, this.tune.magnetRadius);
      else if (this.tune.sniffRadius > 0) this.pullCoins(dt, this.tune.sniffRadius);
    }

    if (this.state === 'playing') this.updateOrders();
    this.cull();
  }

  /** A fragile order does not like being thrown around: every jump and launch costs a heart. */
  private jostle(): void {
    const o = this.order;
    if (!o || o.kind !== 'fragile' || o.hearts <= 0) return;
    o.hearts--;
    this.events.push({ type: 'jostle', hearts: o.hearts });
  }

  private doJump(): void {
    const p = this.p;
    this.jostle();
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
      if (!isRamp(o.kind)) continue;
      const sp = SPECS[o.kind];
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
        const pastEnd = r !== null && p.s + 0.35 > r.s + SPECS[r.kind].len / 2;
        p.grounded = false;
        p.onRamp = false;
        this.curRamp = null;
        if (pastEnd) {
          // Rolled off the top of a ramp: launch.
          const big = r!.kind === 'megaramp';
          p.vy = rampLaunchVy(this.speed) * (big ? CFG.ramp.megaMul : 1);
          this.flight = true;
          this.stats.launches++;
          if (big) this.stats.megas++;
          this.tricks = 0;
          this.jostle();
          this.events.push({ type: 'launch', big });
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
        if (this.flight && this.tricks > 0) {
          this.stats.tricks += this.tricks;
          this.stats.bestFlight = Math.max(this.stats.bestFlight, this.tricks);
          const points = this.award(CFG.combo.trick * this.tricks, 4 * this.tricks);
          this.events.push({ type: 'trickLand', count: this.tricks, points });
        }
        this.flight = false;
        this.tricks = 0;
        if (this.bufferedJump > 0 && !p.onRamp) this.doJump();
        else if (this.bufferedDuck > 0) this.doDuck();
      }
    }
  }

  private collide(): void {
    if (this.assist) return;
    const p = this.p;
    const m = CFG.collision;
    const height = this.playerHeight;
    for (const o of this.obstacles) {
      const sp = SPECS[o.kind];
      if (!sp.solid && !isRamp(o.kind)) continue;
      if (o.smashed !== undefined) continue;
      const ds = Math.abs(p.s - o.s);
      if (ds > 10) continue;
      const hx = sp.w / 2 + CFG.player.halfW - m.marginX;
      const hs = sp.len / 2 + CFG.player.halfL - m.marginS;
      if (Math.abs(p.x - o.x) >= hx || ds >= hs) continue;

      let hit: boolean;
      if (isRamp(o.kind)) {
        // Only the side wall is dangerous: hitting it below the surface.
        const z = clamp(p.s + 0.35 - (o.s - sp.len / 2), 0, sp.len);
        hit = p.y < (z / sp.len) * sp.h - 0.45;
      } else if (sp.duckable) {
        hit = p.y + height > sp.clearance && p.y < sp.h;
      } else {
        hit = p.y < sp.h - m.marginY;
      }
      if (!hit) continue;
      if (isRamp(o.kind)) {
        // A ramp's wall is never smashed: only a protected rider rides through it.
        if (this.protectedNow || this.power.shield > 0) continue;
      } else if (this.protectedNow) {
        this.smash(o);
        continue;
      } else if (this.power.shield > 0) {
        this.shieldHit(o);
        this.smash(o);
        continue;
      }
      this.crash(o);
      return;
    }
  }

  /** The shield takes a hit: it breaks when out of charges, and the rider is safe for a moment either way. */
  private shieldHit(by: Obstacle | null): void {
    this.shieldCharges = Math.max(0, this.shieldCharges - 1);
    if (this.shieldCharges <= 0) this.power.shield = 0;
    this.invuln = this.tune.shieldGrace;
    if (by) this.events.push({ type: 'shieldBreak', by, left: this.shieldCharges });
  }

  private smash(o: Obstacle): void {
    o.smashed = this.time;
    this.stats.smashes++;
    const points = this.award(CFG.combo.smash, 2);
    this.events.push({ type: 'smash', by: o, points });
  }

  /** Points are multiplied by the combo; every award also feeds the combo. */
  private award(base: number, comboGain: number): number {
    const pts = Math.round(base * this.mult);
    this.points += pts;
    this.bump(comboGain);
    return pts;
  }

  private bump(n: number): void {
    const before = this.mult;
    // Capped just above the top multiplier: a huge stored combo would take forever to drain.
    this.combo = Math.min(this.combo + n, CFG.combo.perMult * CFG.combo.maxMult + 4);
    this.stats.maxMult = Math.max(this.stats.maxMult, this.mult);
    this.comboT = CFG.combo.window;
    if (this.mult > before) this.events.push({ type: 'combo', mult: this.mult });
  }

  private tickTimers(dt: number): void {
    // The combo holds for a moment after each gain, then drains: only a steady stream keeps the multiplier up.
    if (this.comboT > 0) this.comboT -= dt;
    else if (this.combo > 0) this.combo = Math.max(0, this.combo - CFG.combo.decay * dt);
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
    if (this.slowT > 0) this.slowT = Math.max(0, this.slowT - dt);
    if (this.trickCd > 0) this.trickCd -= dt;
    for (const k of ['magnet', 'shield', 'turbo'] as const) {
      if (this.power[k] <= 0) continue;
      this.power[k] -= dt;
      if (this.power[k] <= 0) {
        this.power[k] = 0;
        if (k === 'turbo') this.invuln = Math.max(this.invuln, CFG.power.grace);
        this.events.push({ type: 'powerEnd', power: k });
      }
    }
  }

  /** Passing an obstacle by a whisker (sideways, or just over its top) pays a bonus once. */
  private nearMisses(): void {
    const p = this.p;
    const m = CFG.collision;
    for (const o of this.obstacles) {
      const sp = SPECS[o.kind];
      if (o.nm || o.smashed !== undefined || !sp.solid || o.kind === 'arch') continue;
      if (Math.abs(p.s - o.s) > 0.8) continue;
      o.nm = true;
      let near: boolean;
      if (p.y >= sp.h - m.marginY) near = p.y - sp.h < 0.4;
      else near = Math.abs(p.x - o.x) - (sp.w / 2 + CFG.player.halfW) < CFG.combo.nearGap;
      if (!near) continue;
      this.stats.nearMisses++;
      const points = this.award(CFG.combo.nearMiss, 3);
      this.events.push({ type: 'nearMiss', by: o, points });
    }
  }

  /** The magnet drags nearby coins to the rider. */
  private pullCoins(dt: number, R: number): void {
    const p = this.p;
    const cy = p.y + 0.9;
    for (const c of this.pickups) {
      if (c.taken || c.power) continue;
      const ds = p.s - c.s;
      if (ds > 2 || ds < -R) continue;
      const dx = p.x - c.x;
      const dy = cy - c.y;
      const dist = Math.hypot(dx, dy, ds);
      if (dist > R || dist < 0.01) continue;
      const step = Math.min(dist, CFG.power.magnetPull * (1 + (R - dist) / R) * dt);
      c.x += (dx / dist) * step;
      c.y += (dy / dist) * step;
      c.s += (ds / dist) * step;
    }
  }

  /** Sleds slide in and snowballs roll down: positions follow the rider's approach (see `Dynamics`). */
  private applyDynamics(): void {
    const ps = this.p.s;
    for (const o of this.obstacles) {
      const d = o.dyn;
      if (!d) continue;
      if (o.ns === undefined) {
        o.nx = o.x;
        o.ns = o.s;
      }
      const q = Math.max(0, 1 - (o.ns - ps) / d.trig);
      // a sideways mover comes to rest at its nominal place when the rider reaches it (it must not carry on across the
      // lane the rider is in while the rider is still alongside it: a crossing car is 4.4 m wide)
      o.x = o.nx! + d.dx * (1 - (d.ds === 0 ? Math.min(1, q) : q));
      o.s = o.ns + d.ds * (1 - q);
    }
  }

  /** Announces entering / leaving the icy stretch and the blizzard. */
  private updateZones(): void {
    const ice = iceAt(this.p.s);
    if (ice !== this.onIce) {
      this.onIce = ice;
      this.events.push({ type: 'zone', zone: 'ice', on: ice });
    }
    const storm = stormAt(this.p.s) > 0.5;
    if (storm !== this.stormOn) {
      this.stormOn = storm;
      this.events.push({ type: 'zone', zone: 'storm', on: storm });
    }
  }

  private activate(power: PowerKind): void {
    this.stats.powerups++;
    this.power[power] = power === 'magnet' ? this.tune.magnetTime : power === 'turbo' ? this.tune.turboTime : CFG.power.shieldMax;
    if (power === 'shield') this.shieldCharges = this.tune.shieldCharges;
    this.events.push({ type: 'power', power });
  }

  private crash(by: Obstacle): void {
    this.crashS = this.p.s;
    this.deadSteps = 0;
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
      // Power-ups are bigger and more forgiving to grab than a coin.
      const big = c.power !== undefined;
      if (Math.abs(c.x - p.x) < (big ? 1.4 : 0.95) && Math.abs(c.s - p.s) < reach + (big ? 0.6 : 0) && Math.abs(c.y - cy) < (big ? 1.7 : 1.15)) {
        c.taken = true;
        if (c.power) {
          this.activate(c.power);
        } else {
          this.coins++;
          this.stats.coins++;
          this.award(CFG.score.coinValue, CFG.combo.coin);
          this.events.push({ type: 'coin', pickup: c });
        }
      }
    }
  }

  /** Shops hand out orders to a rider on the pad; customers take them from anyone who rides past. */
  private updateOrders(): void {
    const p = this.p;
    const o = CFG.orders;
    for (const stop of this.stops) {
      if (stop.done) continue;
      if (stop.kind === 'shop') {
        const onPad = Math.abs(p.s - stop.s) < o.padHalfS && Math.abs(p.x - laneX(stop.lane)) < o.padHalfW;
        if (onPad && !this.order) {
          stop.done = true;
          this.takeOrder(stop);
        } else if (p.s > stop.s + o.padHalfS + 0.4) {
          stop.done = true;
          this.legStartS = stop.s;
          // Only an empty-handed rider can be blamed for driving past a shop.
          if (!this.order) this.events.push({ type: 'missed', stop });
        }
      } else if (this.order && p.s >= stop.s) {
        stop.done = true;
        this.deliver(stop);
      }
    }
  }

  private takeOrder(stop: Stop): void {
    const p = this.p;
    const o = CFG.orders;
    const kind = stop.order ?? 'normal';
    const drops = kind === 'bundle' ? o.bundleDrops : 1;
    const far = kind === 'bundle' ? o.bundleDistMul : 1;
    // no houses inside the mountain tunnel: a customer there waits just past its exit (the time limit follows)
    const dist = clearOfTunnel(p.s + clamp(this.speed * o.deliverySeconds * far, o.minDistance, o.maxDistance * far)) - p.s;
    const timeMul = (kind === 'hot' ? o.hotTime : 1) * this.tune.orderTimeMul;
    this.order = {
      item: stop.item,
      startS: p.s,
      endS: p.s + dist,
      limit: (dist / Math.max(12, this.speed)) * timeMul,
      t0: this.time,
      kind,
      hearts: o.fragileHearts,
      left: drops,
    };
    for (let d = 0; d < drops; d++) {
      const side: -1 | 1 = this.sideRng.chance(0.5) ? -1 : 1;
      const s = d < drops - 1 ? clearOfTunnel(p.s + dist * o.bundleFirstAt) : this.order.endS;
      this.stops.push({ id: ++Game.stopSeq + 4_000_000_000, kind: 'customer', s, lane: 1, side, item: stop.item, done: false });
    }
    this.events.push({ type: 'pickup', stop, order: this.order });
  }

  private deliver(stop: Stop): void {
    const o = CFG.orders;
    const ord = this.order!;
    this.deliveries++;
    const base = Math.min(o.rewardMax, o.rewardBase + o.rewardStep * (this.deliveries - 1));
    const left = Math.max(0, ord.limit - (this.time - ord.t0));
    const late = left <= 0;
    let reward = base;
    if (ord.kind === 'hot') reward = Math.round(base * (late ? o.hotLatePay : o.hotPay));
    else if (ord.kind === 'bundle') reward = Math.round(base * o.bundleDropPay);
    const tip = Math.round(reward * Math.min(o.tipMax, (left / ord.limit) * o.tipGain) * this.tune.tipMul);
    const extra = ord.kind === 'fragile' ? Math.round((base * o.fragileBonus * ord.hearts) / o.fragileHearts) : 0;
    this.bonus += reward + tip + extra;
    this.bump(6);
    ord.left--;
    const last = ord.left <= 0;
    if (last) {
      if (ord.kind !== 'normal') this.stats.specials++;
      this.order = null;
      this.legStartS = stop.s;
    }
    this.events.push({ type: 'deliver', stop, reward, tip, count: this.deliveries, kind: ord.kind, extra, last, late });
  }

  // --- the drone ------------------------------------------------------------------

  private updateDrone(dt: number): void {
    const c = CFG.drone;
    const p = this.p;
    let d = this.drone;
    if (!d) {
      if (this.assist || p.s < this.droneDueS) return;
      d = this.drone = { phase: 'in', t: 0, lane: p.lane, warnT: 0, warnTotal: 0, strikes: 0, hits: 0 };
      this.events.push({ type: 'droneIn' });
      return;
    }
    d.t += dt;
    switch (d.phase) {
      case 'in':
        if (d.t >= c.intro) this.droneWarn(d);
        break;
      case 'warn':
        d.warnT -= dt;
        if (d.warnT <= 0) this.droneStrike(d);
        break;
      case 'wait':
        if (d.t >= c.gap) {
          if (d.strikes >= c.strikes) {
            d.phase = 'out';
            d.t = 0;
          } else this.droneWarn(d);
        }
        break;
      case 'out':
        if (d.t >= c.outro) this.droneEnd(d);
        break;
    }
  }

  /** The drone marks the lane the rider is in: the bomb lands there in about a second. */
  private droneWarn(d: DroneState): void {
    d.phase = 'warn';
    d.t = 0;
    d.lane = this.p.lane;
    d.warnTotal = d.warnT = CFG.drone.warn * (this.onIce ? CFG.drone.iceWarnMul : 1);
    this.events.push({ type: 'droneWarn', lane: d.lane, time: d.warnT });
  }

  private droneStrike(d: DroneState): void {
    const p = this.p;
    const c = CFG.drone;
    const onTarget = Math.abs(p.x - laneX(d.lane)) < c.hitRadius && p.y < c.hitHeight;
    let absorbed = false;
    let hit = false;
    if (onTarget) {
      if (this.protectedNow) absorbed = true;
      else if (this.power.shield > 0) {
        absorbed = true;
        this.shieldHit(null);
        this.events.push({ type: 'shieldBreak', by: { id: -1, kind: 'snowball', lane: d.lane, x: laneX(d.lane), s: p.s, variant: 0 }, left: this.shieldCharges });
      } else {
        hit = true;
        d.hits++;
        this.combo = 0;
        this.comboT = 0;
        this.slowT = c.slowTime;
        if (this.order) this.order.t0 -= this.order.limit * c.tipLoss;
      }
    }
    d.strikes++;
    d.phase = 'wait';
    d.t = 0;
    this.events.push({ type: 'droneStrike', lane: d.lane, hit, absorbed });
  }

  private droneEnd(d: DroneState): void {
    const c = CFG.drone;
    const escaped = d.hits === 0;
    if (escaped) {
      this.bonus += c.escapePoints;
      this.coins += c.escapeCoins;
      this.stats.coins += c.escapeCoins;
      this.stats.drones++;
    }
    this.drone = null;
    this.droneDueS = this.p.s + this.droneRng.range(c.spacingMin, c.spacingMax);
    this.events.push({ type: 'droneEnd', escaped, points: escaped ? c.escapePoints : 0, coins: escaped ? c.escapeCoins : 0 });
  }

  private static stopSeq = 0;

  private ensureTrack(): void {
    if (this.freezeTrack) return;
    const rows = this.track.fill(this.p.s + CFG.track.horizon, Math.max(this.speed, targetSpeed(this.time)));
    if (rows.obstacles.length) this.obstacles.push(...rows.obstacles);
    if (rows.pickups.length) this.pickups.push(...rows.pickups);
    if (rows.stops.length) this.stops.push(...rows.stops);
  }

  private cull(): void {
    const limit = this.p.s - CFG.track.behind;
    if (this.obstacles.length && this.obstacles[0].s + 12 < limit) {
      this.obstacles = this.obstacles.filter((o) => o.s + 12 > limit);
    }
    if (this.pickups.length && this.pickups[0].s < limit) {
      this.pickups = this.pickups.filter((c) => c.s > limit);
    }
    if (this.stops.length && this.stops.some((s) => s.s + 14 < limit)) {
      this.stops = this.stops.filter((s) => s.s + 14 >= limit);
    }
  }
}

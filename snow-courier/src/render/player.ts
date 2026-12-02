import * as THREE from 'three';
import { laneX } from '../core/config';
import type { Game } from '../core/game';
import { clamp } from '../core/rng';
import { SKINS } from '../skins';
import { createRider, type Rider } from './models/rider';
import type { Particles } from './particles';

const damp = (cur: number, target: number, lambda: number, dt: number): number =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));

const TAU = Math.PI * 2;

/**
 * Drives the rider model from the game state: leaning, jumping, ducking, wheels, scarf, crash tumble,
 * ramp tricks and the power-up effects (shield bubble, turbo flame, magnet arc). Every outfit is built
 * once; choosing one in the garage just switches which rider is visible.
 */
export class PlayerView {
  /** Holds every outfit's rider plus the effects; sits at the origin. */
  readonly root = new THREE.Group();
  /** Outfits are built the first time they are needed (the garage previews them), not all at load. */
  private riders: (Rider | null)[] = SKINS.map(() => null);
  rider!: Rider;
  private skin = -1;
  private trickCur = 0;
  private trickTarget = 0;
  private bubble: THREE.Mesh;
  private bubbleRim: THREE.Mesh;
  private flame: THREE.Group;
  private flameOuter: THREE.Mesh;
  private flameInner: THREE.Mesh;
  private arc: THREE.Mesh;
  private roll = 0;
  /** A reach to the side to hand something over or take it: seconds left and the side. */
  private reachT = 0;
  private reachSide = 1;
  private yaw = 0;
  private pitch = 0;
  private duck = 0;
  private spin = 0;
  private sprayTimer = 0;
  private breathT = 0;
  // Crash tumble state
  private crashed = false;
  private tumbleV = new THREE.Vector3();
  private tumbleSpin = new THREE.Vector3();
  private bikeSlide = 0;
  private bikeVy = 0;

  constructor() {

    // Shield: a soft blue bubble with a brighter skin.
    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 22, 16),
      new THREE.MeshBasicMaterial({ color: 0x74c0ff, transparent: true, opacity: 0.2, depthWrite: false }),
    );
    this.bubbleRim = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 22, 16),
      new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.BackSide }),
    );
    // Turbo: a two-layer flame out of the back.
    this.flame = new THREE.Group();
    const cone = (r: number, h: number, color: number, opacity: number): THREE.Mesh => {
      const g = new THREE.ConeGeometry(r, h, 10, 1, true);
      g.rotateX(Math.PI / 2); // tip towards +Z (backwards)
      g.translate(0, 0, h / 2);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    };
    this.flameOuter = cone(0.34, 2.4, 0xff7a1a, 0.85);
    this.flameInner = cone(0.18, 1.5, 0xffe27a, 0.95);
    this.flame.add(this.flameOuter, this.flameInner);
    this.flame.position.set(0, 0.62, 1.15);
    // Magnet: a spinning arc of pink energy.
    this.arc = new THREE.Mesh(
      new THREE.TorusGeometry(1.2, 0.055, 6, 40, Math.PI * 1.3),
      new THREE.MeshBasicMaterial({ color: 0xff6a8a, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.bubble.visible = this.bubbleRim.visible = this.flame.visible = this.arc.visible = false;
    this.root.add(this.bubble, this.bubbleRim, this.flame, this.arc);

    this.setSkin(0);
  }

  private ensure(i: number): Rider {
    let r = this.riders[i];
    if (!r) {
      const k = SKINS[i];
      r = createRider({ teal: k.bike, tealDark: k.bikeDark, jacket: k.jacket, jacketShade: k.jacketShade, helmet: k.helmet, vehicle: k.vehicle, hat: k.hat });
      r.root.visible = false;
      r.root.traverse((o) => {
        o.castShadow = true;
      });
      this.root.add(r.root);
      this.riders[i] = r;
    }
    return r;
  }

  /** The moving root of the visible rider: where the camera and effects follow. */
  get anchor(): THREE.Group {
    return this.rider.root;
  }

  setSkin(i: number): void {
    const k = Math.max(0, Math.min(this.riders.length - 1, i));
    if (k === this.skin) return;
    const from = this.rider?.root.position;
    this.skin = k;
    this.rider = this.ensure(k);
    this.riders.forEach((r, j) => {
      if (r) r.root.visible = j === k;
    });
    if (from) this.rider.root.position.copy(from);
    this.reset();
  }

  /** A barrel roll: one full turn towards `dir` (-1 left, +1 right). */
  trick(dir: number): void {
    this.trickTarget -= dir * TAU;
  }

  reset(): void {
    this.trickCur = this.trickTarget = 0;
    this.crashed = false;
    this.roll = this.yaw = this.pitch = this.duck = 0;
    const r = this.rider;
    r.lean.rotation.set(0, 0, 0);
    r.lean.position.set(0, 0, 0);
    r.body.rotation.set(0, 0, 0);
    r.body.position.copy(r.hip);
    r.root.rotation.set(0, 0, 0);
    r.root.visible = true;
  }

  /** Throws the rider off the bike. */
  crash(game: Game): void {
    this.crashed = true;
    const sp = game.speed;
    this.tumbleV.set(clamp((game.p.x - laneX(game.p.lane)) * 3, -4, 4) + (Math.random() - 0.5) * 4, 5 + sp * 0.1, -sp * 0.45);
    this.tumbleSpin.set(-6 - Math.random() * 3, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8);
    this.bikeSlide = sp * 0.5;
    this.bikeVy = game.p.vy;
  }

  /** Absolute pitch (down is positive) and yaw of every scarf piece, in the world's frame, with a little lag along the tail. */
  private scarfP: number[] = [];
  private scarfY: number[] = [];

  /**
   * The scarf tails as chains of pieces. The air flows backwards past the rider at the riding speed, gravity pulls
   * down: the tail lies back and droops by atan(g / wind) (nearly flat when fast, hanging when the bike stands). A
   * travelling wave makes it flutter, a lane change swings it the other way, a jump drops it and a fall lifts it.
   * Every piece follows the one before with a little more lag, so the tip whips. The angles are in the world's frame:
   * the tilt of the torso and the bike is taken off, so the scarf does not rise when the rider leans or ducks.
   */
  private updateScarf(speed: number, vx: number, vy: number, dt: number, time: number): void {
    const r = this.rider;
    const wind = speed * 0.85 + 1.2;
    const eq = Math.atan2(5.5, wind);
    const fast = Math.min(1, speed / 25);
    const parentPitch = r.body.rotation.x + r.lean.rotation.x;
    const parentYaw = r.root.rotation.y + r.body.rotation.y;
    let prevP = 0;
    let prevY = 0;
    for (let k = 0; k < r.scarf.length; k++) {
      const s = r.scarf[k];
      const { chain, i, n } = s.userData as { chain: number; i: number; n: number };
      const along = (i + 1) / n;
      const amp = fast * (0.05 + 0.045 * i);
      let tp = eq * (1 + 0.1 * i) + clamp(vy * 0.03, -0.45, 0.45) * along;
      tp += Math.sin(time * 13 - i * 0.9 + chain * 1.7) * amp;
      let ty = -vx * 0.022 * along + Math.sin(time * 9 + i * 1.1 + chain * 2.3) * amp * 0.7;
      ty = clamp(ty, -0.7, 0.7);
      const cur = this.scarfP[k] ?? tp;
      const curY = this.scarfY[k] ?? ty;
      const lag = Math.max(5, 17 - i * 2);
      const np = damp(cur, tp, lag, dt);
      const ny = damp(curY, ty, lag * 0.9, dt);
      this.scarfP[k] = np;
      this.scarfY[k] = ny;
      if (i === 0) {
        prevP = parentPitch;
        prevY = parentYaw;
      }
      s.rotation.x = np - prevP;
      s.rotation.y = ny - prevY;
      s.rotation.z = Math.sin(time * 10 + i * 0.8 + chain) * amp * 0.9; // the flat band twists as it flutters
      prevP = np;
      prevY = ny;
    }
  }

  /** Reach out to the side (-1 left, +1 right): hand an order over or take it. */
  reach(side: -1 | 1): void {
    this.reachT = 0.34;
    this.reachSide = side;
  }

  update(game: Game, dt: number, time: number, fx: Particles): void {
    const r = this.rider;
    const p = game.p;
    const speed = game.speed;
    if (this.crashed) {
      this.updateCrash(dt);
      return;
    }
    r.root.position.set(p.x, p.y, 0);

    // Lean into lane changes: in proportion to the sideways speed, so the bike tilts in as the glide picks up and
    // comes upright as it settles into the new lane.
    const vx = p.vx;
    this.roll = damp(this.roll, clamp(-vx * 0.026, -0.5, 0.5), 18, dt);
    this.yaw = damp(this.yaw, clamp(-vx * 0.016, -0.3, 0.3), 18, dt);
    // Barrel rolls: spin towards the target; on the ground, settle to the nearest upright pose.
    if (p.grounded) {
      const k = Math.round(this.trickCur / TAU);
      this.trickCur -= k * TAU;
      this.trickTarget = 0;
    }
    this.trickCur = damp(this.trickCur, this.trickTarget, p.grounded ? 24 : 11, dt);
    r.lean.rotation.z = this.roll + this.trickCur;
    r.root.rotation.y = this.yaw;
    r.steer.rotation.y = clamp(-vx * 0.022, -0.4, 0.4);

    // Pitch with vertical speed: nose up on take-off, down on descent
    const targetPitch = p.grounded ? (p.onRamp ? 0.25 : 0) : clamp(p.vy * 0.017, -0.45, 0.4);
    this.pitch = damp(this.pitch, targetPitch, 10, dt);
    r.lean.rotation.x = this.pitch;

    // Reaching out: the rider leans and turns towards the shop or the customer for a moment.
    let reachK = 0;
    if (this.reachT > 0) {
      this.reachT = Math.max(0, this.reachT - dt);
      reachK = Math.sin(Math.PI * (1 - this.reachT / 0.34));
    }
    r.body.rotation.z = -this.reachSide * 0.4 * reachK;
    r.body.rotation.y = -this.reachSide * 0.55 * reachK;

    // Duck: rider folds forward and low
    const duckTarget = p.duckT > 0 ? 1 : 0;
    this.duck = damp(this.duck, duckTarget, 22, dt);
    r.body.rotation.x = -0.15 - this.duck * 0.75 + Math.sin(time * 9) * 0.01 * speed * 0.05;
    r.body.position.y = r.hip.y - this.duck * 0.16;
    r.body.position.z = r.hip.z - this.duck * 0.12;

    // Wheels, bobbing, scarf
    this.spin -= (speed / r.wheelR) * dt;
    if (r.spins) {
      r.frontWheel.rotation.x = this.spin;
      r.rearWheel.rotation.x = this.spin;
    }
    const bob = p.grounded && speed > 1 ? Math.sin(time * 38) * 0.012 * Math.min(1, speed / 20) : 0;
    r.lean.position.y = bob;
    this.updateScarf(speed, p.vx, p.vy, dt, time);

    this.updateEffects(game, time, fx, dt);

    // Breath: a little white puff in the cold air every second or so, left hanging behind as the rider speeds on
    this.breathT -= dt;
    if (this.breathT <= 0 && game.state === 'playing') {
      this.breathT = 0.7 + Math.random() * 0.4;
      fx.emit({
        x: p.x + (Math.random() - 0.5) * 0.06,
        y: p.y + r.hip.y + 0.78 - this.duck * 0.3,
        z: r.hip.z - 0.52 - this.duck * 0.1,
        vx: (Math.random() - 0.5) * 0.3,
        vy: 0.35 + Math.random() * 0.25,
        vz: -0.2,
        max: 1.0 + Math.random() * 0.4,
        size: 0.11,
        grow: 1.5,
        gravity: -0.45,
        drag: 1.2,
        a: 0.34,
        color: 0xf4f9ff,
      });
    }

    // Snow spray from the rear wheel
    if (p.grounded && speed > 4 && game.state === 'playing') {
      this.sprayTimer -= dt;
      const rate = 0.026;
      while (this.sprayTimer <= 0) {
        this.sprayTimer += rate;
        // a billowing, see-through cloud of powder that hangs in the air behind the bike and slowly settles
        const k = Math.min(1.4, speed / 22);
        fx.emit({
          x: p.x + (Math.random() - 0.5) * 0.5,
          y: 0.12 + Math.random() * 0.2,
          z: 0.95,
          vx: (Math.random() - 0.5) * 2.4 - this.roll * 3,
          vy: 0.7 + Math.random() * 1.5,
          vz: 0.8 + Math.random() * 2.2 * k,
          max: 0.9 + Math.random() * 0.7,
          size: 0.42 + Math.random() * 0.4,
          grow: 2.6,
          gravity: 1.1,
          drag: 1.5,
          a: 0.42,
          color: 0xf2f8ff,
        });
        // fine powder thrown up and back: tiny bright crystals that arc away and fall
        for (let k = 0; k < 2; k++) {
          fx.emit({
            x: p.x + (Math.random() - 0.5) * 0.4,
            y: 0.12 + Math.random() * 0.12,
            z: 0.9,
            vx: (Math.random() - 0.5) * 3.2 - this.roll * 3,
            vy: 1.4 + Math.random() * 2.8,
            vz: 2.5 + Math.random() * 5 * Math.min(1.4, speed / 24),
            max: 0.45 + Math.random() * 0.5,
            size: 0.06 + Math.random() * 0.08,
            grow: 0,
            gravity: 9,
            drag: 0.6,
            color: 0xffffff,
          });
        }
      }
    }
  }

  private updateEffects(game: Game, time: number, fx: Particles, dt: number): void {
    const r = this.rider;
    const p = game.p;
    const pos = r.root.position;
    const shield = game.power.shield;
    const turbo = game.power.turbo > 0;
    // Shield bubble (blinks when about to run out)
    const showShield = shield > 0 && (shield > 4 || Math.floor(time * 8) % 2 === 0);
    this.bubble.visible = this.bubbleRim.visible = showShield;
    const pulse = 1 + Math.sin(time * 6) * 0.03;
    this.bubble.position.set(pos.x, pos.y + 1.0, 0.35);
    this.bubble.scale.setScalar(pulse);
    this.bubbleRim.position.copy(this.bubble.position);
    this.bubbleRim.scale.setScalar(pulse);
    // Turbo flame
    this.flame.visible = turbo;
    if (turbo) {
      this.flame.position.set(pos.x, pos.y + 0.62, 1.15);
      const f = 0.85 + Math.sin(time * 40) * 0.12 + Math.random() * 0.08;
      this.flameOuter.scale.set(1, 1, f * 1.1);
      this.flameInner.scale.set(1, 1, f);
      for (let i = 0; i < 2; i++) {
        fx.emit({
          x: pos.x + (Math.random() - 0.5) * 0.3,
          y: pos.y + 0.55 + Math.random() * 0.2,
          z: 2.2,
          vx: (Math.random() - 0.5) * 1.5,
          vy: Math.random() * 0.8,
          vz: 1 + Math.random() * 3,
          max: 0.35 + Math.random() * 0.2,
          size: 0.34,
          grow: 1.4,
          color: Math.random() < 0.5 ? 0xff9a2a : 0xffd54d,
        });
      }
    }
    // Magnet arc
    this.arc.visible = game.power.magnet > 0;
    if (this.arc.visible) {
      this.arc.position.set(pos.x, pos.y + 0.95, 0.3);
      this.arc.rotation.z = -time * 4;
      this.arc.scale.setScalar(1 + Math.sin(time * 5) * 0.06);
    }
    // After a shield breaks or turbo ends the rider flickers while still invulnerable
    r.lean.visible = !(game.invuln > 0 && !turbo && Math.floor(time * 16) % 2 === 0);
    void p;
    void dt;
  }

  private updateCrash(dt: number): void {
    this.bubble.visible = this.bubbleRim.visible = this.flame.visible = this.arc.visible = false;
    this.rider.lean.visible = true;
    const r = this.rider;
    // Bike slides to a stop and tips onto its side
    this.bikeSlide = Math.max(0, this.bikeSlide - 38 * dt);
    r.lean.rotation.z = damp(r.lean.rotation.z, 1.35, 6, dt);
    r.lean.rotation.x = damp(r.lean.rotation.x, 0.15, 6, dt);
    r.lean.position.y = damp(r.lean.position.y, 0.25, 8, dt);
    r.root.position.z -= this.bikeSlide * dt * 0.3;
    // Gravity for the bike too: a crash in mid-air must not leave it hovering.
    this.bikeVy -= 40 * dt;
    r.root.position.y += this.bikeVy * dt;
    if (r.root.position.y <= 0) {
      r.root.position.y = 0;
      this.bikeVy = this.bikeVy < -6 ? -this.bikeVy * 0.2 : 0;
    }
    this.spin -= (this.bikeSlide / r.wheelR) * dt;
    this.updateScarf(this.bikeSlide * 0.5, 0, 0, dt, performance.now() / 1000);
    if (r.spins) {
      r.frontWheel.rotation.x = this.spin;
      r.rearWheel.rotation.x = this.spin;
    }
    // Rider flies off and tumbles, then settles in the snow
    const b = r.body;
    this.tumbleV.y -= 24 * dt;
    b.position.addScaledVector(this.tumbleV, dt);
    b.rotation.x += this.tumbleSpin.x * dt;
    b.rotation.y += this.tumbleSpin.y * dt;
    b.rotation.z += this.tumbleSpin.z * dt;
    const floor = 0.45 - r.lean.position.y - r.root.position.y;
    if (b.position.y < floor) {
      b.position.y = floor;
      this.tumbleV.y *= -0.28;
      this.tumbleV.x *= 0.6;
      this.tumbleV.z *= 0.6;
      this.tumbleSpin.multiplyScalar(0.55);
    }
  }
}

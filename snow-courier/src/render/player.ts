import * as THREE from 'three';
import { laneX } from '../core/config';
import type { Game } from '../core/game';
import { clamp } from '../core/rng';
import { createRider, WHEEL_RADIUS, type Rider } from './models/rider';
import type { Particles } from './particles';

const damp = (cur: number, target: number, lambda: number, dt: number): number =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));

/** Drives the rider model from the game state: leaning, jumping, ducking, wheels, scarf, crash tumble. */
export class PlayerView {
  readonly rider: Rider = createRider();
  readonly root = this.rider.root;
  private roll = 0;
  private yaw = 0;
  private pitch = 0;
  private duck = 0;
  private spin = 0;
  private sprayTimer = 0;
  // Crash tumble state
  private crashed = false;
  private tumbleV = new THREE.Vector3();
  private tumbleSpin = new THREE.Vector3();
  private bikeSlide = 0;
  private bikeVy = 0;

  constructor() {
    this.root.traverse((o) => {
      o.castShadow = true;
    });
  }

  reset(): void {
    this.crashed = false;
    this.roll = this.yaw = this.pitch = this.duck = 0;
    const r = this.rider;
    r.lean.rotation.set(0, 0, 0);
    r.lean.position.set(0, 0, 0);
    r.body.rotation.set(0, 0, 0);
    r.body.position.set(0, 0.98, 0.42);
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

  update(game: Game, dt: number, time: number, fx: Particles): void {
    const r = this.rider;
    const p = game.p;
    const speed = game.speed;
    if (this.crashed) {
      this.updateCrash(dt);
      return;
    }
    r.root.position.set(p.x, p.y, 0);

    // Lean into lane changes
    const dx = laneX(p.lane) - p.x;
    this.roll = damp(this.roll, clamp(-dx * 0.28, -0.5, 0.5), 14, dt);
    this.yaw = damp(this.yaw, clamp(-dx * 0.16, -0.3, 0.3), 14, dt);
    r.lean.rotation.z = this.roll;
    r.root.rotation.y = this.yaw;
    r.steer.rotation.y = clamp(-dx * 0.22, -0.4, 0.4);

    // Pitch with vertical speed: nose up on take-off, down on descent
    const targetPitch = p.grounded ? (p.onRamp ? 0.25 : 0) : clamp(p.vy * 0.017, -0.45, 0.4);
    this.pitch = damp(this.pitch, targetPitch, 10, dt);
    r.lean.rotation.x = this.pitch;

    // Duck: rider folds forward and low
    const duckTarget = p.duckT > 0 ? 1 : 0;
    this.duck = damp(this.duck, duckTarget, 22, dt);
    r.body.rotation.x = -0.15 - this.duck * 0.75 + Math.sin(time * 9) * 0.01 * speed * 0.05;
    r.body.position.y = 0.98 - this.duck * 0.16;
    r.body.position.z = 0.42 - this.duck * 0.12;

    // Wheels, bobbing, scarf
    this.spin -= (speed / WHEEL_RADIUS) * dt;
    r.frontWheel.rotation.x = this.spin;
    r.rearWheel.rotation.x = this.spin;
    const bob = p.grounded && speed > 1 ? Math.sin(time * 38) * 0.012 * Math.min(1, speed / 20) : 0;
    r.lean.position.y = bob;
    const flutter = Math.min(1, speed / 28);
    for (const [i, s] of r.scarf.entries()) {
      s.rotation.y = Math.sin(time * 11 + i * 1.3) * (0.18 + 0.2 * flutter);
      s.rotation.x = -0.12 - flutter * 0.38 + Math.sin(time * 8 + i) * 0.1 * flutter;
    }

    // Snow spray from the rear wheel
    if (p.grounded && speed > 4 && game.state === 'playing') {
      this.sprayTimer -= dt;
      const rate = 0.035;
      while (this.sprayTimer <= 0) {
        this.sprayTimer += rate;
        fx.emit({
          x: p.x + (Math.random() - 0.5) * 0.35,
          y: 0.15 + Math.random() * 0.1,
          z: 1.0,
          vx: (Math.random() - 0.5) * 1.8 - this.roll * 3,
          vy: 1.2 + Math.random() * 1.6,
          vz: 1.2 + Math.random() * 2.5,
          max: 0.5 + Math.random() * 0.3,
          size: 0.28 + Math.random() * 0.25,
          grow: 1.6,
          gravity: 4,
          drag: 1,
          color: 0xf4faff,
        });
      }
    }
  }

  private updateCrash(dt: number): void {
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
    this.spin -= (this.bikeSlide / WHEEL_RADIUS) * dt;
    r.frontWheel.rotation.x = this.spin;
    r.rearWheel.rotation.x = this.spin;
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

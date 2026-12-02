import * as THREE from 'three';
import { laneX } from '../core/config';
import type { Game } from '../core/game';
import { clamp } from '../core/rng';

const damp = (cur: number, target: number, lambda: number, dt: number): number =>
  cur + (target - cur) * (1 - Math.exp(-lambda * dt));

const ease = (t: number): number => t * t * (3 - 2 * t);

export type CameraMode = 'menu' | 'follow';

/**
 * Chase camera: low and close behind the rider, with a wide lens like the
 * reference shots. Eases in from an orbiting hero shot on the menu.
 */
export class CameraRig {
  private x = 0;
  /** Sideways lean of the shot towards a shop or customer at the kerb (m), eased in and out. */
  private bias = 0;
  biasTarget = 0;
  private y = 3.5;
  private lookY = 1.6;
  private roll = 0;
  private fovKick = 0;
  private shake = 0;
  private duckDip = 0;
  private blend = 0; // 0 = menu orbit, 1 = follow
  private mode: CameraMode = 'menu';
  private menuT = 0;
  private garage = 0;
  private garageOn = false;
  /** Settings: no shake and only a gentle zoom with speed. */
  reduceMotion = false;
  private follow = new THREE.Vector3();
  private followLook = new THREE.Vector3();
  private menuPos = new THREE.Vector3();
  private menuLook = new THREE.Vector3(0.1, 1.15, 0);
  private look = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera) {}

  setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  /** The garage sheet covers the lower half: lift the rider into the upper half and slow the orbit. */
  setGarage(on: boolean): void {
    this.garageOn = on;
  }

  addShake(amount: number): void {
    if (this.reduceMotion) return;
    this.shake = Math.min(1.2, this.shake + amount);
  }

  update(game: Game, dt: number, baseFov: number, riderPos: THREE.Vector3): void {
    this.blend = clamp(this.blend + (this.mode === 'follow' ? dt / 0.9 : -dt / 0.7), 0, 1);
    this.menuT += dt;
    this.garage = clamp(this.garage + (this.garageOn ? dt / 0.45 : -dt / 0.45), 0, 1);
    const p = game.p;
    const dead = game.state === 'dead';

    // --- follow shot ------------------------------------------------------
    this.bias = damp(this.bias, this.reduceMotion ? 0 : this.biasTarget, 2.6, dt);
    const targetX = dead ? riderPos.x * 0.7 : p.x * 0.62 + this.bias;
    this.x = damp(this.x, targetX, 8, dt);
    this.duckDip = damp(this.duckDip, p.duckT > 0 ? 0.35 : 0, 10, dt);
    // A mountain-ramp flight reaches 9 m: above 3 m the camera climbs and looks up faster so the rider stays in frame.
    const high = Math.max(0, p.y - 3);
    const targetY = 3.45 + p.y * 0.42 + high * 0.3 - this.duckDip + (dead ? 0.5 : 0);
    this.y = damp(this.y, targetY, 7, dt);
    this.lookY = damp(this.lookY, 1.55 + p.y * 0.55 + high * 0.1, 6, dt);
    const lateral = laneX(p.lane) - p.x;
    this.roll = damp(this.roll, clamp(lateral * 0.012, -0.03, 0.03), 6, dt);
    const speedK = clamp(game.speed / 40, 0, 1);
    this.fovKick = damp(this.fovKick, (speedK * 7 + (p.grounded ? 0 : 1.5) + (game.power.turbo > 0 ? 6 : 0)) * (this.reduceMotion ? 0.3 : 1), 3, dt);

    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sx = (Math.random() - 0.5) * this.shake * 0.35;
    const sy = (Math.random() - 0.5) * this.shake * 0.35;

    const follow = this.follow.set(this.x + sx, this.y + sy, 7.6 - speedK * 0.4);
    const followLook = this.followLook.set(this.x * 1.1, this.lookY, -12);

    // --- menu hero shot: slow swing around the rider ------------------------
    const a = -0.55 + Math.sin(this.menuT * 0.45) * 0.25;
    const gz = ease(this.garage);
    const menu = this.menuPos.set(Math.sin(a) * (5.2 - gz * 1.4), 1.9 - gz * 0.35 + Math.sin(this.menuT * 0.6) * 0.15, -Math.cos(a) * (5.2 - gz * 1.4) + 0.2);
    this.menuLook.set(0.1, 1.15 - gz * 1.25, 0);

    const t = ease(this.blend);
    this.camera.position.lerpVectors(menu, follow, t);
    this.look.lerpVectors(this.menuLook, followLook, t);
    this.camera.lookAt(this.look);
    this.camera.rotateZ(this.roll * t);

    const fov = baseFov + this.fovKick * t;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Snap straight to the menu pose after a restart. */
  reset(): void {
    this.x = 0;
    this.y = 3.5;
    this.lookY = 1.6;
    this.blend = 0;
    this.fovKick = 0;
    this.shake = 0;
    this.mode = 'menu';
  }
}

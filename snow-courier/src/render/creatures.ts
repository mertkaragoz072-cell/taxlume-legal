import * as THREE from 'three';
import { CFG, laneX } from '../core/config';
import type { Game } from '../core/game';
import type { CompanionId } from '../core/progression';
import { mats } from './materials';
import { companionParts, droneParts, type CreatureParts } from './models/creatures';

const damp = (cur: number, target: number, lambda: number, dt: number): number => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const ease = (t: number): number => t * t * (3 - 2 * t);

/** Where the bomb lands relative to the rider (m ahead): inside the red marker. */
const IMPACT_Z = -2.4;

/**
 * The drone chase: a grumpy drone hovering ahead of the rider, a shrinking red marker on the lane it is
 * about to bomb, and the bomb falling into it. Purely a view of `game.drone`.
 */
export class DroneView {
  readonly root = new THREE.Group();
  private body: THREE.Mesh;
  private rotors: THREE.Mesh[] = [];
  private bomb: THREE.Mesh;
  private strip: THREE.Mesh;
  private ring: THREE.Mesh;
  private stripMat: THREE.MeshBasicMaterial;
  private ringMat: THREE.MeshBasicMaterial;
  private x = 0;
  private fly = 0;
  private lastPhase = '';
  /** Seconds since the drone appeared; drives the entrance and the exit. */
  private t = 0;

  constructor() {
    const parts = droneParts();
    this.body = new THREE.Mesh(parts.body, mats.std);
    this.body.castShadow = true;
    this.body.scale.setScalar(1.45);
    this.root.add(this.body);
    for (const at of parts.rotorAt) {
      const r = new THREE.Mesh(parts.rotor, mats.std);
      r.position.copy(at);
      this.body.add(r);
      this.rotors.push(r);
    }
    this.bomb = new THREE.Mesh(parts.bomb, mats.std);
    this.root.add(this.bomb);
    const decal = (m: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial => {
      m.transparent = true;
      m.depthWrite = false;
      m.polygonOffset = true;
      m.polygonOffsetFactor = -4;
      m.polygonOffsetUnits = -4;
      return m;
    };
    this.stripMat = decal(new THREE.MeshBasicMaterial({ color: 0xff3a2a, opacity: 0 }));
    this.ringMat = decal(new THREE.MeshBasicMaterial({ color: 0xffd0c0, opacity: 0 }));
    const sg = new THREE.PlaneGeometry(2.7, 9);
    sg.rotateX(-Math.PI / 2);
    this.strip = new THREE.Mesh(sg, this.stripMat);
    this.strip.renderOrder = 4;
    const rg = new THREE.RingGeometry(0.85, 1.15, 32);
    rg.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(rg, this.ringMat);
    this.ring.renderOrder = 5;
    this.root.add(this.strip, this.ring);
    this.root.visible = false;
  }

  /** Impact point in the rider-relative frame (for particles). */
  static impact(game: Game): { x: number; z: number } {
    return { x: laneX(game.drone?.lane ?? game.p.lane), z: IMPACT_Z };
  }

  update(game: Game, dt: number, time: number): void {
    const d = game.drone;
    if (!d) {
      if (this.root.visible && this.fly <= 0) this.root.visible = false;
      this.fly = Math.max(0, this.fly - dt);
      if (this.root.visible) this.place(game, dt, time, 'out', 1);
      return;
    }
    if (d.phase !== this.lastPhase && d.phase === 'in') this.t = 0;
    this.lastPhase = d.phase;
    this.t += dt;
    this.fly = 0.01;
    this.root.visible = true;
    this.place(game, dt, time, d.phase, d.phase === 'in' ? Math.min(1, d.t / CFG.drone.intro) : d.phase === 'out' ? Math.min(1, d.t / CFG.drone.outro) : 0);
    // warning marker and bomb
    const lane = d.lane;
    const warn = d.phase === 'warn';
    const k = warn ? 1 - d.warnT / Math.max(0.001, d.warnTotal) : 0;
    this.strip.position.set(laneX(lane), 0.07, IMPACT_Z);
    this.ring.position.set(laneX(lane), 0.08, IMPACT_Z);
    this.stripMat.opacity = warn ? 0.18 + 0.22 * Math.abs(Math.sin(time * 14)) * (0.4 + k) : 0;
    this.ringMat.opacity = warn ? 0.85 : 0;
    this.ring.scale.setScalar(warn ? 2.4 - 1.5 * ease(k) : 1);
    const FALL = 0.55;
    const falling = warn && d.warnT < FALL;
    this.bomb.visible = falling;
    if (falling) {
      const f = 1 - d.warnT / FALL;
      const h = this.body.position;
      this.bomb.position.set(h.x + (laneX(lane) - h.x) * f, h.y - 0.6 + (0.4 - (h.y - 0.6)) * f * f, h.z + (IMPACT_Z - h.z) * f);
      this.bomb.rotation.z = f * 3;
    }
  }

  private place(game: Game, dt: number, time: number, phase: string, k: number): void {
    const d = game.drone;
    const p = game.p;
    const targetX = d && phase === 'warn' ? laneX(d.lane) : p.x;
    this.x = damp(this.x, targetX, phase === 'warn' ? 9 : 3.5, dt);
    const hover = new THREE.Vector3(this.x, 5.1 + Math.sin(time * 3) * 0.22, -9.5);
    let pos = hover;
    if (phase === 'in') {
      const e = ease(k);
      pos = new THREE.Vector3(hover.x + (1 - e) * 6, hover.y + (1 - e) * 9, hover.z - (1 - e) * 55);
    } else if (phase === 'out') {
      const e = ease(k);
      pos = new THREE.Vector3(hover.x - e * 5, hover.y + e * 10, hover.z - e * 70);
    }
    this.body.position.copy(pos);
    this.body.rotation.set(Math.sin(time * 2.1) * 0.06 + (this.x - p.x) * -0.03, Math.sin(time * 1.3) * 0.12, (targetX - this.x) * -0.08);
    for (const r of this.rotors) r.rotation.y = time * 60;
    if (phase === 'out') {
      this.strip.visible = this.ring.visible = this.bomb.visible = false;
    } else {
      this.strip.visible = this.ring.visible = true;
    }
  }
}

/** A companion trotting along next to the rider: a dog, a reindeer or a penguin on a sled. */
export class CompanionView {
  readonly root = new THREE.Group();
  private id: CompanionId | null = null;
  private parts: CreatureParts | null = null;
  private body = new THREE.Group();
  private bodyMesh = new THREE.Mesh();
  private legA = new THREE.Mesh();
  private legB = new THREE.Mesh();
  private tail = new THREE.Mesh();
  private wingL = new THREE.Mesh();
  private wingR = new THREE.Mesh();
  private x = 1.6;
  private y = 0;
  private side = 1;
  private lastLane = 1;
  private phase = 0;

  constructor() {
    for (const m of [this.bodyMesh, this.legA, this.legB, this.tail, this.wingL, this.wingR]) {
      m.material = mats.std;
      m.castShadow = true;
    }
    this.body.add(this.bodyMesh, this.legA, this.legB, this.tail, this.wingL, this.wingR);
    this.root.add(this.body);
    this.root.visible = false;
  }

  setCompanion(id: CompanionId | null): void {
    if (id === this.id) return;
    this.id = id;
    this.root.visible = id !== null;
    if (!id) return;
    const p = (this.parts = companionParts(id));
    this.bodyMesh.geometry = p.body;
    const use = (m: THREE.Mesh, g: THREE.BufferGeometry | undefined): void => {
      m.visible = g !== undefined;
      if (g) m.geometry = g;
    };
    use(this.legA, p.legA);
    use(this.legB, p.legB);
    use(this.tail, p.tail);
    use(this.wingL, p.wingL);
    use(this.wingR, p.wingR);
    this.legA.position.set(0, p.hipY, 0);
    this.legB.position.set(0, p.hipY, 0);
    this.tail.position.copy(p.tailAt);
    this.wingL.position.set(-p.wingAt.x, p.wingAt.y, p.wingAt.z);
    this.wingR.position.copy(p.wingAt);
    this.x = 1.6;
  }

  update(game: Game, dt: number, time: number, moving: boolean): void {
    if (!this.id || !this.parts) return;
    const p = game.p;
    if (p.lane !== this.lastLane) {
      // Stay on the roomy side: left of the rider in the right lane, right of it in the left lane.
      if (p.lane === 0) this.side = 1;
      else if (p.lane === 2) this.side = -1;
      this.lastLane = p.lane;
    }
    this.x = damp(this.x, p.x + this.side * 1.55, 5, dt);
    const lift = Math.max(0, p.y * 0.85);
    this.y = damp(this.y, lift, 7, dt);
    const speed = moving ? Math.min(1.4, game.speed / 22) : 0;
    this.phase += dt * speed * 13;
    const s = Math.sin(this.phase);
    const air = this.y > 0.15;
    this.root.position.set(this.x, this.y, 2.5);
    this.root.rotation.y = this.side * -0.12;
    this.body.position.y = air ? 0 : Math.abs(s) * 0.07 * speed;
    this.legA.rotation.x = air ? 0.7 : s * 0.7 * speed;
    this.legB.rotation.x = air ? -0.5 : -s * 0.7 * speed;
    this.tail.rotation.z = Math.sin(time * 9) * 0.5;
    const flap = Math.sin(time * 12) * 0.5;
    this.wingL.rotation.z = flap;
    this.wingR.rotation.z = -flap;
    if (this.id === 'penguin') {
      this.body.position.y = air ? 0.05 : Math.sin(time * 6) * 0.015;
      this.body.rotation.z = (this.x - (p.x + this.side * 1.55)) * 0.15;
    }
  }
}

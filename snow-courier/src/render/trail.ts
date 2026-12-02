import * as THREE from 'three';
import type { Game } from '../core/game';

/** What the road is made of right now decides what the tyres leave on it. */
export type TrailKind = 'snow' | 'slush' | 'ice' | 'dry';

/** One mark left by the vehicle: where along the road (m), how far to the side, what it was driving on, and whether it touched down. */
export interface TrailPoint {
  s: number;
  x: number;
  kind: TrailKind;
  /** false: the vehicle was in the air here, so this point only breaks the line. */
  on: boolean;
}

/**
 * The record of where the vehicle has been, as a short ring of points. It lives in road coordinates, so the marks
 * stay where they were made while the world scrolls past (the scene recentres on the rider every frame).
 * Pure data, no three.js: unit-tested.
 */
export class TrailBuffer {
  private pts: TrailPoint[] = [];
  private lastS = -Infinity;

  constructor(
    /** How many points are kept, and how far apart they are (m). */
    readonly capacity = 72,
    readonly spacing = 0.28,
  ) {}

  get points(): readonly TrailPoint[] {
    return this.pts;
  }

  reset(): void {
    this.pts.length = 0;
    this.lastS = -Infinity;
  }

  /** Call every frame with the rider's place. `touching`: wheels (or skis) on the road. Returns true if a point was added. */
  record(s: number, x: number, touching: boolean, kind: TrailKind): boolean {
    // A jump backwards or a big leap forward (a restart, a teleport in a test) must not draw a line across the road.
    if (s < this.lastS - 0.01 || s - this.lastS > 12) this.reset();
    const last = this.pts[this.pts.length - 1];
    if (!touching) {
      // One "in the air" point is enough to cut the line: the next touchdown starts a new one.
      if (last && last.on) {
        this.push({ s, x, kind, on: false });
        this.lastS = s;
      }
      return false;
    }
    if (s - this.lastS < this.spacing) return false;
    this.push({ s, x, kind, on: true });
    this.lastS = s;
    return true;
  }

  private push(p: TrailPoint): void {
    this.pts.push(p);
    if (this.pts.length > this.capacity) this.pts.shift();
  }
}

type Vehicle = 'scooter' | 'moto' | 'snowmobile';

interface Ribbon {
  /** Sideways offset from the vehicle's line and the ribbon's width (m). */
  offset: number;
  width: number;
  /** Which of the four looks this ribbon takes (its colour and strength per kind of road). */
  role: 'groove' | 'ridge' | 'band';
}

const RIBBONS: Record<Vehicle, Ribbon[]> = {
  // A bike leaves one pressed groove with a ridge of pushed-aside snow on each side.
  scooter: [{ offset: 0, width: 0.21, role: 'groove' }, { offset: -0.2, width: 0.09, role: 'ridge' }, { offset: 0.2, width: 0.09, role: 'ridge' }],
  moto: [{ offset: 0, width: 0.24, role: 'groove' }, { offset: -0.23, width: 0.1, role: 'ridge' }, { offset: 0.23, width: 0.1, role: 'ridge' }],
  // A snowmobile: two ski lines and the wide pressed band of its track between them.
  snowmobile: [
    { offset: 0, width: 0.62, role: 'band' },
    { offset: -0.46, width: 0.14, role: 'groove' },
    { offset: 0.46, width: 0.14, role: 'groove' },
    { offset: -0.62, width: 0.07, role: 'ridge' },
    { offset: 0.62, width: 0.07, role: 'ridge' },
  ],
};
const MAX_RIBBONS = 5;

/** [r, g, b, alpha] of each ribbon role on each kind of road. */
const LOOK: Record<TrailKind, Record<Ribbon['role'], [number, number, number, number]>> = {
  // Pressed snow turns blue-grey in its own shadow; the pushed-up edges stay bright.
  snow: { groove: [0.4, 0.5, 0.7, 0.88], ridge: [0.97, 0.99, 1, 0.6], band: [0.6, 0.7, 0.88, 0.5] },
  // On a plain road the snow is thin: dark, wet lines with a faint pale edge.
  slush: { groove: [0.14, 0.18, 0.26, 0.42], ridge: [0.82, 0.88, 0.96, 0.35], band: [0.3, 0.36, 0.46, 0.22] },
  // On ice the blades scratch white lines.
  ice: { groove: [0.95, 0.98, 1, 0.8], ridge: [1, 1, 1, 0], band: [0.85, 0.93, 1, 0.25] },
  dry: { groove: [0.05, 0.07, 0.11, 0.28], ridge: [0, 0, 0, 0], band: [0.1, 0.12, 0.18, 0.12] },
};

/** Marks left by the vehicle in the snow, drawn as soft ribbons just above the road. One mesh, one draw call. */
export class TrailView {
  readonly mesh: THREE.Mesh;
  readonly buffer = new TrailBuffer();
  private vehicle: Vehicle = 'scooter';
  private pos: Float32Array;
  private col: Float32Array;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.MeshBasicMaterial;
  /** The rear wheel touches the road this far behind the rider's origin (m): the marks begin there. */
  private static readonly START = 0.62;

  constructor() {
    const maxQuads = MAX_RIBBONS * (this.buffer.capacity - 1);
    this.pos = new Float32Array(maxQuads * 4 * 3);
    this.col = new Float32Array(maxQuads * 4 * 4);
    const index = new Uint16Array(maxQuads * 6);
    for (let q = 0; q < maxQuads; q++) index.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
      fog: true,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  setVehicle(v: Vehicle): void {
    this.vehicle = v;
  }

  reset(): void {
    this.buffer.reset();
    this.geo.setDrawRange(0, 0);
  }

  /**
   * Records this frame's place and rebuilds the ribbons. `light` (0..1) dims them with the scene so they do not glow
   * at night or in the tunnel.
   */
  update(game: Game, kind: TrailKind, light: number): void {
    const p = game.p;
    const touching = game.state === 'playing' && p.y < 0.06 && p.grounded;
    this.buffer.record(p.s, p.x, touching, kind);
    this.mat.color.setScalar(light);
    this.rebuild(p.s);
  }

  private rebuild(ps: number): void {
    const pts = this.buffer.points;
    const ribbons = RIBBONS[this.vehicle];
    let q = 0;
    const n = pts.length;
    // Per-point direction along the line (from its neighbours), so the ribbon bends smoothly through lane changes.
    for (let i = 0; i < n - 1 && q < MAX_RIBBONS * (this.buffer.capacity - 1); i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a.on || !b.on) continue;
      const za = ps - a.s;
      const zb = ps - b.s;
      if (za < TrailView.START && zb < TrailView.START) continue;
      const dirA = this.dir(pts, i, ps);
      const dirB = this.dir(pts, i + 1, ps);
      // Fade in under the rear wheel and out with distance behind it.
      const alphaOf = (z: number): number => Math.min(1, Math.max(0, (z - TrailView.START) / 0.7)) * Math.min(1, Math.max(0, (20 - z) / 9));
      const fa = alphaOf(za);
      const fb = alphaOf(zb);
      if (fa <= 0 && fb <= 0) continue;
      for (const r of ribbons) {
        if (q >= MAX_RIBBONS * (this.buffer.capacity - 1)) break;
        const look = LOOK[a.kind][r.role];
        if (look[3] <= 0) continue;
        this.quad(q++, a.x, za, dirA, b.x, zb, dirB, r, look, fa, fb);
      }
    }
    this.geo.setDrawRange(0, q * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  /** Unit vector (x, z) along the line at point i. */
  private dir(pts: readonly TrailPoint[], i: number, ps: number): [number, number] {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dz = (ps - b.s) - (ps - a.s);
    const len = Math.hypot(dx, dz) || 1;
    return [dx / len, dz / len];
  }

  private quad(q: number, xa: number, za: number, da: [number, number], xb: number, zb: number, db: [number, number], r: Ribbon, look: [number, number, number, number], fa: number, fb: number): void {
    const y = r.role === 'ridge' ? 0.045 : 0.035;
    // Sideways direction of a line (dx, dz) is (dz, -dx); it points to +x when the line runs along -z (forward).
    const put = (k: number, x: number, z: number, d: [number, number], side: number, alpha: number): void => {
      const nx = -d[1];
      const nz = d[0];
      const off = r.offset + side * (r.width / 2);
      const o = (q * 4 + k) * 3;
      this.pos[o] = x + nx * off;
      this.pos[o + 1] = y;
      this.pos[o + 2] = z + nz * off;
      const c = (q * 4 + k) * 4;
      this.col[c] = look[0];
      this.col[c + 1] = look[1];
      this.col[c + 2] = look[2];
      this.col[c + 3] = look[3] * alpha;
    };
    put(0, xa, za, da, -1, fa);
    put(1, xa, za, da, 1, fa);
    put(2, xb, zb, db, -1, fb);
    put(3, xb, zb, db, 1, fb);
  }
}

import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';
import { SPECS } from '../../core/types';
import { ROAD_HALF_WIDTH } from '../../core/config';
import { personBody } from './people';
import { shell, stations } from './bikeloft';

const SNOW = PAL.snow;
const DARK = 0x3a4050;

export interface GeoPair {
  std: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
}

// ---------------------------------------------------------------------------
// Street decor (stamped into chunk builders): b = lit geometry, g = glowing bits
// ---------------------------------------------------------------------------

export function lampPost(b: GeoBuilder, g: GeoBuilder, arm = 1): void {
  b.cyl(0.09, 0.13, 4.6, 0, 2.3, 0, PAL.iron, { seg: 8 });
  b.rbox(0.34, 0.18, 0.34, 0.05, 0, 0.1, 0, PAL.iron);
  b.limb(0.05, { x: 0, y: 4.5, z: 0 }, { x: arm * 0.9, y: 4.75, z: 0 }, PAL.iron);
  b.rbox(0.5, 0.2, 0.34, 0.08, arm * 1.0, 4.72, 0, PAL.iron);
  g.sphere(0.17, arm * 1.0, 4.58, 0, 0xfff1b0, { sy: 0.7, seg: 8 });
  b.rbox(0.62, 0.1, 0.4, 0.05, arm * 1.0, 4.88, 0, SNOW, { ao: 0 });
  // Wreath with a bow, hung on the pole
  b.torus(0.3, 0.09, 0, 3.4, 0.14, PAL.green, { ao: 0, noGround: true });
  b.sphere(0.07, 0.2, 3.28, 0.2, PAL.red, { ao: 0, noGround: true, seg: 6 });
  b.sphere(0.07, -0.2, 3.5, 0.2, PAL.red, { ao: 0, noGround: true, seg: 6 });
  b.rbox(0.26, 0.12, 0.08, 0.04, 0, 3.1, 0.16, PAL.red, { ao: 0, noGround: true });
}

/** Signal pole with the lamp head hanging over the road. `arm` = +1 reaches toward +x. */
export function trafficLight(b: GeoBuilder, g: GeoBuilder, arm = -1, lit: 'red' | 'green' | 'yellow' = 'red'): void {
  b.cyl(0.1, 0.14, 5.0, 0, 2.5, 0, PAL.iron, { seg: 8 });
  b.rbox(0.36, 0.2, 0.36, 0.05, 0, 0.1, 0, PAL.iron);
  // Mast arm reaching over the lanes
  b.limb(0.065, { x: 0, y: 4.9, z: 0 }, { x: arm * 3.2, y: 5.05, z: 0 }, PAL.iron);
  for (const dx of [1.6, 3.2]) signalHead(b, g, arm * dx, 4.45, 0, lit, true);
  // Pedestrian-height head on the pole itself
  signalHead(b, g, 0, 3.4, 0.28, lit, false);
  b.rbox(0.62, 0.08, 0.5, 0.04, 0, 4.62, 0, SNOW, { ao: 0, noGround: true });
}

function signalHead(b: GeoBuilder, g: GeoBuilder, x: number, y: number, z: number, lit: string, hanging: boolean): void {
  b.rbox(0.5, 1.15, 0.44, 0.12, x, y, z, 0x2a2f3a);
  if (hanging) b.box(0.06, 0.4, 0.06, x, y + 0.75, z, PAL.iron, { ao: 0 });
  const lamps: [string, number, number][] = [
    ['red', 0.36, 0xff3b30],
    ['yellow', 0, 0xffc52e],
    ['green', -0.36, 0x37e07a],
  ];
  for (const [name, dy, col] of lamps) {
    const on = name === lit;
    (on ? g : b).sphere(0.15, x, y + dy, z + 0.2, on ? col : new THREE.Color(col).multiplyScalar(0.22), { sz: 0.5, seg: 10, ao: 0 });
  }
  // little visors
  for (const dy of [0.36, 0, -0.36]) b.rbox(0.34, 0.05, 0.18, 0.02, x, y + dy + 0.17, z + 0.25, 0x2a2f3a, { ao: 0 });
  b.rbox(0.52, 0.06, 0.42, 0.03, x, y + 0.6, z, SNOW, { ao: 0, noGround: true });
}

/**
 * A fir: a trunk, a dozen overlapping tiers of drooping branches that narrow towards the top, each a little
 * different (colour, tilt, width), and snow lying on the upper side of every tier with clumps at the tips.
 * `detail` 1 is the hero version next to the road, 0.5 the cheaper one for the backdrop.
 */
export function pineTree(b: GeoBuilder, g: GeoBuilder, scale = 1, decorated = false, rng = 0.5, detail = 1): void {
  b.place(0, 0, 0, 0, scale, () => {
    b.cyl(0.14, 0.26, 1.3, 0, 0.65, 0, PAL.woodDark, { seg: 7 });
    const n = detail >= 1 ? 7 : 4;
    const topY = 4.5;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      // tiers narrow towards the top; the lowest ones hang over the trunk like a skirt
      const r = 1.55 * Math.pow(1 - t, 0.85) + 0.24;
      const y = 0.55 + t * (topY - 0.55 - 0.5);
      const h = 1.25 - 0.45 * t;
      const j = (rng * 9.7 + i * 0.61) % 1;
      const green = new THREE.Color().setHSL(0.37 + 0.02 * j, 0.5 - 0.08 * t, 0.2 + 0.07 * j + 0.03 * t);
      const tilt = (j - 0.5) * 0.06;
      b.cone(r, h, 0, y, 0, green, { seg: detail >= 1 ? 13 : 9, sx: 1 + 0.1 * Math.sin(i * 2.3 + rng * 9), sz: 1 + 0.1 * Math.cos(i * 1.9 + rng * 7), ry: i * 0.8 + rng * 6, rx: tilt, ao: 0.2 });
      // snow settled on the branches: a thin white cap over most of the tier, heavier near the middle
      b.cone(r * 0.86, h * 0.7, 0, y + h * 0.2, 0, SNOW, { seg: detail >= 1 ? 13 : 9, ao: 0.04, noGround: true, ry: i * 0.8 + rng * 6, rx: tilt });
      if (detail >= 1 && i < n - 1) {
        // clumps of snow on the tips of the branches, a few per tier
        for (let k = 0; k < 2; k++) {
          const a = i * 1.7 + k * 3.1 + rng * 6.28;
          b.sphere(0.13 + 0.05 * j, Math.cos(a) * r * 0.78, y + 0.12, Math.sin(a) * r * 0.78, SNOW, { sy: 0.55, seg: 4, ao: 0, noGround: true });
        }
      }
    }
    b.cone(0.06, 0.55, 0, topY - 0.05, 0, 0x2a7f48, { seg: 6, ao: 0 });
    if (decorated) {
      b.sphere(0.14, 0, topY + 0.55, 0, 0xffd54d, { ao: 0, seg: 6 });
      g.sphere(0.2, 0, topY + 0.55, 0, 0xffe06a, { seg: 8 });
      const orn: [number, number, number, number][] = [
        [0.62, 1.5, 0.75, 0],
        [-0.7, 1.9, 0.6, 1],
        [0.25, 2.5, 0.68, 2],
        [-0.55, 2.9, -0.35, 3],
        [0.5, 3.3, -0.3, 4],
        [-0.12, 3.8, 0.4, 0],
        [0.4, 1.2, -1.0, 1],
        [-0.3, 2.1, -0.8, 2],
      ];
      for (const [x, y, z, ci] of orn) g.gem(0.13, x, y, z, PAL.lights[ci % PAL.lights.length]);
    }
  });
}

export function giftBox(b: GeoBuilder, x: number, z: number, size: number, color: number, ribbon = PAL.warm): void {
  b.rbox(size, size * 0.85, size, size * 0.12, x, size * 0.43, z, color);
  b.box(size * 1.03, size * 0.14, size * 0.16, x, size * 0.43, z, ribbon, { ao: 0 });
  b.box(size * 0.16, size * 0.88, size * 1.03, x, size * 0.43, z, ribbon, { ao: 0 });
  b.sphere(size * 0.16, x, size * 0.92, z, ribbon, { ao: 0, seg: 6 });
}

export function mailbox(b: GeoBuilder, color = 0x3f86dc): void {
  b.rbox(0.2, 1.0, 0.2, 0.05, 0, 0.5, 0, PAL.iron);
  b.rbox(0.74, 0.78, 0.62, 0.22, 0, 1.28, 0, color);
  b.rbox(0.5, 0.06, 0.4, 0.02, 0, 1.2, 0.33, 0x24508f, { ao: 0, noGround: true });
  b.rbox(0.8, 0.12, 0.68, 0.05, 0, 1.72, 0, SNOW, { ao: 0, noGround: true });
}

export function trashBin(b: GeoBuilder, color = 0x2fa3a6): void {
  b.cyl(0.38, 0.32, 0.9, 0, 0.45, 0, color, { seg: 10 });
  b.cyl(0.4, 0.4, 0.1, 0, 0.95, 0, shadeHex(color, 0.8), { seg: 10 });
  b.cyl(0.3, 0.38, 0.1, 0, 1.03, 0, SNOW, { seg: 10, ao: 0, noGround: true });
}

export function hydrant(b: GeoBuilder): void {
  b.cyl(0.2, 0.24, 0.62, 0, 0.31, 0, PAL.red, { seg: 8 });
  b.sphere(0.2, 0, 0.66, 0, PAL.red, { sy: 0.8, seg: 8 });
  b.cyl(0.07, 0.07, 0.6, 0, 0.4, 0, PAL.red, { rz: Math.PI / 2, seg: 6 });
  b.sphere(0.14, 0, 0.8, 0, SNOW, { sy: 0.5, ao: 0, seg: 6, noGround: true });
}

export function cone(b: GeoBuilder, x: number, z: number): void {
  b.rbox(0.5, 0.06, 0.5, 0.02, x, 0.03, z, DARK);
  b.cone(0.22, 0.7, x, 0.4, z, 0xff7a1f, { seg: 8 });
  b.cyl(0.13, 0.15, 0.12, x, 0.4, z, 0xffffff, { seg: 8, ao: 0 });
  b.sphere(0.12, x, 0.7, z, SNOW, { sy: 0.5, ao: 0, seg: 6, noGround: true });
}

export function bench(b: GeoBuilder): void {
  b.rbox(1.5, 0.1, 0.5, 0.03, 0, 0.5, 0, PAL.wood);
  b.rbox(1.5, 0.4, 0.08, 0.03, 0, 0.8, 0.22, PAL.wood);
  for (const sx of [-1, 1]) b.rbox(0.08, 0.5, 0.45, 0.02, sx * 0.65, 0.25, 0, PAL.iron);
  b.rbox(1.55, 0.1, 0.52, 0.05, 0, 0.6, 0, SNOW, { ao: 0, noGround: true });
}

export function newsStand(b: GeoBuilder): void {
  b.rbox(0.66, 1.0, 0.56, 0.1, 0, 0.5, 0, 0xd9433a);
  b.rbox(0.5, 0.4, 0.04, 0.02, 0, 0.72, 0.29, 0x9cd8ff, { ao: 0, noGround: true });
  b.rbox(0.72, 0.1, 0.62, 0.04, 0, 1.04, 0, SNOW, { ao: 0, noGround: true });
}

export function snowPile(b: GeoBuilder, r = 0.6, sy = 0.5): void {
  b.sphere(r, 0, 0, 0, SNOW, { sy, seg: 8, ao: 0.15 });
  b.sphere(r * 0.7, r * 0.8, 0, r * 0.2, SNOW, { sy: sy * 0.9, seg: 8, ao: 0.15 });
}

export function fence(b: GeoBuilder, length: number): void {
  const n = Math.max(2, Math.round(length / 1.0));
  for (let i = 0; i <= n; i++) {
    const z = -length / 2 + (i * length) / n;
    b.box(0.14, 1.0, 0.14, 0, 0.5, z, PAL.wood);
    b.box(0.2, 0.07, 0.2, 0, 1.03, z, SNOW, { ao: 0, noGround: true });
  }
  for (const y of [0.35, 0.75]) {
    b.rbox(0.08, 0.1, length, 0.02, 0, y, 0, PAL.wood);
    b.rbox(0.1, 0.05, length, 0.02, 0, y + 0.07, 0, SNOW, { ao: 0, noGround: true });
  }
}

/** A string of Christmas lights between two points (sagging like a catenary). */
export function lightString(g: GeoBuilder, b: GeoBuilder, a: THREE.Vector3Like, c: THREE.Vector3Like, sag: number, seed = 0): void {
  const n = Math.max(4, Math.round(Math.hypot(c.x - a.x, c.z - a.z) / 0.9));
  const prev = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = new THREE.Vector3(
      a.x + (c.x - a.x) * t,
      a.y + (c.y - a.y) * t - sag * 4 * t * (1 - t),
      a.z + (c.z - a.z) * t,
    );
    if (i > 0) b.wire(prev, p, 0.035, 0x2a5a3a);
    prev.copy(p);
    g.gem(0.065, p.x, p.y - 0.06, p.z, PAL.lights[(i + seed) % PAL.lights.length]);
  }
}

/** Evergreen garland draped between two points: thick green rope with baubles + lights. */
export function garland(b: GeoBuilder, g: GeoBuilder, a: THREE.Vector3Like, c: THREE.Vector3Like, sag: number): void {
  const n = Math.max(6, Math.round(Math.hypot(c.x - a.x, c.z - a.z) / 0.55));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a.x + (c.x - a.x) * t;
    const y = a.y + (c.y - a.y) * t - sag * 4 * t * (1 - t);
    const z = a.z + (c.z - a.z) * t;
    b.sphere(0.22, x, y, z, i % 2 ? 0x2c7f4b : 0x37955a, { seg: 5, ao: 0, noGround: true });
    if (i % 3 === 1) g.gem(0.07, x, y - 0.16, z + 0.12, PAL.lights[(i / 3) % PAL.lights.length | 0]);
    if (i % 4 === 2) b.sphere(0.1, x, y - 0.2, z, PAL.red, { seg: 5, ao: 0, noGround: true });
  }
}

const shadeHex = (c: number, f: number): THREE.Color => new THREE.Color(c).multiplyScalar(f);

// ---------------------------------------------------------------------------
// Gameplay obstacles. Each geometry is built once and shared by every instance.
// ---------------------------------------------------------------------------

type P2 = [number, number];

/** Keeps the part of a polygon with x between x0 and x1 (Sutherland–Hodgman against two vertical lines). */
function clipX(poly: P2[], x0: number, x1: number): P2[] {
  const cut = (pts: P2[], keep: (p: P2) => boolean, X: number): P2[] => {
    const out: P2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const kp = keep(p);
      const kq = keep(q);
      if (kp) out.push(p);
      if (kp !== kq) out.push([X, p[1] + ((X - p[0]) / (q[0] - p[0])) * (q[1] - p[1])]);
    }
    return out;
  };
  return cut(cut(poly, (p) => p[0] >= x0, x0), (p) => p[0] <= x1, x1);
}

/**
 * Diagonal stripes painted on a board (the way reflective sheeting is on a real barricade): parallelograms clipped to
 * the board's outline, on both faces. The board is w wide, h high, d thick, centred at (x, y, z), facing ±Z.
 */
function diagonalStripes(b: GeoBuilder, x: number, y: number, z: number, w: number, h: number, d: number, period: number, color: number, lean = 1): void {
  const slant = h * lean;
  const sw = period / 2;
  for (let x0 = -w / 2 - Math.abs(slant); x0 < w / 2; x0 += period) {
    const poly: P2[] = lean >= 0
      ? [[x0, -h / 2], [x0 + sw, -h / 2], [x0 + sw + slant, h / 2], [x0 + slant, h / 2]]
      : [[x0 - slant, -h / 2], [x0 + sw - slant, -h / 2], [x0 + sw, h / 2], [x0, h / 2]];
    const c = clipX(poly, -w / 2, w / 2);
    if (c.length < 3) continue;
    const geo = new THREE.ShapeGeometry(new THREE.Shape(c.map(([px, py]) => new THREE.Vector2(px, py))));
    b.add(geo, color, x, y, z + d / 2 + 0.004, { ao: 0, noGround: true });
    // the back face: the same stripes seen from behind (mirrored by turning the piece round)
    b.add(geo.clone(), color, x, y, z - d / 2 - 0.004, { ry: Math.PI, ao: 0, noGround: true });
  }
}

/** A road-works barricade: two white boards with red reflective stripes on A-frame legs, sandbags, amber lamps. */
function barrierGeo(variant: number): GeoPair {
  const b = new GeoBuilder();
  const g = b.g;
  const sp = SPECS.barrier;
  const legX = sp.w / 2 - 0.2;
  const boardW = sp.w - 0.18;
  const lean = variant % 2 === 0 ? 1 : -1;
  // A-frame legs: two raked steel tubes meeting at the top rail, a rubber foot at the bottom
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.limb(0.032, { x: sx * legX, y: 0.05, z: sz * 0.4 }, { x: sx * legX, y: 0.86, z: sz * 0.03 }, 0xdfe4ec);
      b.box(0.1, 0.05, 0.22, sx * legX, 0.025, sz * 0.4, 0x2a2e38, { ao: 0, noGround: true });
    }
    b.box(0.09, 0.09, 0.14, sx * legX, 0.86, 0, 0xdfe4ec, { ao: 0.1 });
    // sandbags holding the frame down
    b.rbox(0.5, 0.15, 0.3, 0.05, sx * (legX - 0.02), 0.1, 0.33, 0xb7a57c, { ao: 0.15, noGround: true });
    b.rbox(0.44, 0.13, 0.28, 0.05, sx * (legX + 0.03), 0.09, -0.34, 0xaa9a72, { ao: 0.15, noGround: true });
    b.sphere(0.2, sx * (legX - 0.02), 0.2, 0.33, SNOW, { sy: 0.35, sx: 1.4, ao: 0, seg: 6, noGround: true });
  }
  // The boards: white, with red diagonal reflective bands, a rubber edge below
  for (const [y, h] of [
    [0.7, 0.22],
    [0.38, 0.22],
  ] as const) {
    b.box(boardW, h, 0.05, 0, y, 0, 0xf6f8fb, { ao: 0.1 });
    diagonalStripes(b, 0, y, 0, boardW, h, 0.05, 0.46, 0xd9352c, lean);
    b.box(boardW, 0.025, 0.06, 0, y - h / 2 - 0.012, 0, 0x2a2e38, { ao: 0, noGround: true });
  }
  // snow on the top board and in a drift against it
  b.box(boardW - 0.1, 0.05, 0.14, 0, 0.83, 0, SNOW, { ao: 0, noGround: true });
  b.sphere(0.14, 0.7, 0.84, 0, SNOW, { sy: 0.5, ao: 0, seg: 6, noGround: true });
  // Flashing lamps (amber) in their housings
  for (const sx of [-1, 1]) {
    b.box(0.18, 0.08, 0.18, sx * legX, 0.95, 0, 0x2a2e38, { ao: 0 });
    g.sphere(0.09, sx * legX, 1.03, 0, 0xffa31a, { seg: 8 });
    b.cyl(0.06, 0.09, 0.03, sx * legX, 1.1, 0, 0x2a2e38, { seg: 8, ao: 0, noGround: true });
  }
  return { std: b.build(), glow: g.build() };
}

function snowmanGeo(variant: number): GeoPair {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.12;
  const COAL = 0x23232e;
  // Three packed snowballs: each a lumpy cluster (hand-rolled snow is never a perfect sphere)
  const ball = (r: number, y: number, seed: number): void => {
    b.sphere(r, 0, y, 0, SNOW, { seg: 12, ao: 0.18 });
    for (let i = 0; i < 3; i++) {
      const a = seed + i * 2.1;
      b.sphere(r * 0.42, Math.cos(a) * r * 0.66, y + Math.sin(a * 1.3) * r * 0.4, Math.sin(a) * r * 0.66, SNOW, { seg: 5, ao: 0.1, noGround: true });
    }
  };
  ball(0.52, 0.46, 0.3);
  ball(0.37, 1.02, 1.4);
  ball(0.28, 1.43, 2.6);
  // Face towards +Z (the player): coal eyes and mouth, a carrot nose
  b.cone(0.055, 0.34, 0, 1.4, 0.4, 0xf27a1a, { rx: Math.PI / 2, seg: 7, ao: 0 });
  for (const sx of [-1, 1]) {
    b.sphere(0.045, sx * 0.1, 1.5, 0.25, COAL, { sy: 1.2, sz: 0.6, seg: 6, ao: 0 });
    b.sphere(0.03, sx * 0.1 + 0.012, 1.512, 0.28, 0xd8dde6, { seg: 4, ao: 0, noGround: true });
  }
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    b.sphere(0.028, Math.sin(a) * 0.14, 1.27 + (1 - Math.cos(a * 1.6)) * 0.05, 0.26 + Math.cos(a) * 0.04, COAL, { seg: 5, ao: 0 });
  }
  for (const dy of [0.92, 1.08, 0.76]) b.sphere(0.04, 0, dy, 0.37, COAL, { seg: 6, ao: 0 });
  // A knitted scarf with stripes and tassels
  b.torus(0.3, 0.075, 0, 1.17, 0, 0xe0443c, { rx: Math.PI / 2, ao: 0 });
  b.torus(0.3, 0.03, 0, 1.19, 0, 0xfbfdff, { rx: Math.PI / 2, ao: 0 });
  b.rbox(0.13, 0.4, 0.06, 0.02, 0.2, 0.95, 0.28, 0xe0443c, { ao: 0, rz: -0.2 });
  b.rbox(0.135, 0.06, 0.065, 0.02, 0.22, 0.93, 0.285, 0xfbfdff, { ao: 0, rz: -0.2 });
  for (let i = 0; i < 3; i++) b.box(0.025, 0.1, 0.03, 0.12 + i * 0.045 + 0.05, 0.74, 0.28, 0xe0443c, { ao: 0, noGround: true });
  // Twig arms with forks
  for (const sx of [-1, 1]) {
    b.limb(0.026, { x: sx * 0.3, y: 1.0, z: 0 }, { x: sx * 0.86, y: 1.32, z: 0.05 }, PAL.woodDark, { ao: 0 });
    b.limb(0.018, { x: sx * 0.66, y: 1.22, z: 0.03 }, { x: sx * 0.9, y: 1.4, z: 0.05 }, PAL.woodDark, { ao: 0 });
    b.limb(0.016, { x: sx * 0.72, y: 1.26, z: 0.03 }, { x: sx * 0.9, y: 1.12, z: 0.06 }, PAL.woodDark, { ao: 0 });
    b.limb(0.014, { x: sx * 0.5, y: 1.12, z: 0.02 }, { x: sx * 0.62, y: 0.98, z: 0.04 }, PAL.woodDark, { ao: 0 });
  }
  // Hat: a felt top hat with a ribbon and buckle, or a bobble beanie
  if (variant % 2 === 0) {
    b.cyl(0.36, 0.36, 0.035, 0, 1.64, 0, COAL, { seg: 14, ao: 0 });
    b.cyl(0.21, 0.23, 0.34, 0, 1.82, 0, COAL, { seg: 14, ao: 0.05 });
    b.cyl(0.215, 0.215, 0.07, 0, 1.7, 0, 0xb02a25, { seg: 14, ao: 0 });
    b.box(0.07, 0.08, 0.02, 0, 1.7, 0.22, 0xe6c64a, { ao: 0, noGround: true });
    b.cyl(0.18, 0.18, 0.025, 0, 1.995, 0, SNOW, { seg: 10, ao: 0, noGround: true });
  } else {
    b.sphere(0.28, 0, 1.56, 0, 0x2f9a58, { sy: 0.8, seg: 12, ao: 0 });
    b.torus(0.26, 0.065, 0, 1.52, 0, SNOW, { rx: Math.PI / 2, ao: 0 });
    b.sphere(0.09, 0, 1.8, 0, SNOW, { seg: 7, ao: 0 });
  }
  return { std: b.build(), glow: g.build() };
}

/**
 * A height-limit gantry across the whole road: two steel posts on concrete footings, a girder over the top and a low
 * hazard-striped bar hanging from it on chains, so you have to duck. Signs on the posts, amber lamps, a string of lights.
 */
function archGeo(): GeoPair {
  const b = new GeoBuilder();
  const g = b.g;
  const half = ROAD_HALF_WIDTH + 0.6;
  const topY = 3.6;
  const steel = 0x9aa3b2;
  const steelDark = 0x5a6373;
  const clr = SPECS.arch.clearance;
  const barH = 0.56;
  const barY = clr + barH / 2;
  const flat = { ao: 0, noGround: true } as const;

  for (const sx of [-1, 1]) {
    const x = sx * half;
    // footing, base plate with bolts, the post, a cap with snow
    b.box(1.1, 0.3, 1.1, x, 0.15, 0, 0xb6bbc6, { ao: 0.15 });
    b.box(0.74, 0.07, 0.74, x, 0.335, 0, steelDark, { ao: 0.1 });
    for (const dx of [-0.28, 0.28]) for (const dz of [-0.28, 0.28]) b.cyl(0.04, 0.04, 0.07, x + dx, 0.4, dz, steelDark, { seg: 6, ao: 0, noGround: true });
    b.box(0.4, topY, 0.4, x, 0.37 + topY / 2, 0, steel, { ao: 0.22 });
    for (const dz of [-1, 1]) b.box(0.07, 0.55, 0.12, x, 0.65, dz * 0.25, steelDark, { ao: 0.1, noGround: true }); // gusset ribs
    b.box(0.5, 0.08, 0.5, x, topY + 0.41, 0, steelDark, { ao: 0.1, noGround: true });
    b.box(0.46, 0.1, 0.46, x, topY + 0.5, 0, SNOW, flat);
    b.sphere(0.18, x + sx * 0.05, topY + 0.55, 0.05, SNOW, { sy: 0.5, seg: 6, ao: 0, noGround: true });
    // yellow-black hazard band on the lower post, and reflectors
    b.box(0.41, 1.0, 0.41, x, 0.95, 0, 0xf2c200, { ao: 0.1, noGround: true });
    diagonalStripes(b, x, 0.95, 0, 0.41, 1.0, 0.41, 0.34, 0x1b1e25, 1);
    // round "maximum height" sign on the post, facing the rider
    const sy = 2.6;
    b.cyl(0.36, 0.36, 0.04, x, sy, 0.22, 0xf6f8fb, { rx: Math.PI / 2, seg: 18, ao: 0, noGround: true });
    b.torus(0.31, 0.045, x, sy, 0.245, 0xd9352c, { ao: 0, noGround: true });
    b.box(0.06, 0.34, 0.012, x, sy, 0.255, 0x1b1e25, flat);
    for (const dy of [1, -1]) {
      const tri = new THREE.Shape([new THREE.Vector2(-0.1, 0), new THREE.Vector2(0.1, 0), new THREE.Vector2(0, 0.1 * dy)]);
      b.add(new THREE.ShapeGeometry(tri), 0x1b1e25, x, sy + dy * 0.17, 0.26, { ao: 0, noGround: true });
    }
    b.box(0.3, 0.05, 0.012, x, sy + 0.4, 0.255, 0xd9352c, flat);
    // a post lamp
    b.box(0.16, 0.08, 0.16, x, topY + 0.63, 0, 0x2a2e38, { ao: 0, noGround: true });
    g.sphere(0.1, x, topY + 0.72, 0, 0xffa31a, { seg: 8 });
  }
  // The girder across the top (a box section with a bottom flange) and its snow
  const span = half * 2;
  b.box(span, 0.42, 0.32, 0, topY - 0.05 + 0.37, 0, steel, { ao: 0.2, noGround: true });
  b.box(span, 0.06, 0.4, 0, topY - 0.28 + 0.37, 0, steelDark, { ao: 0.1, noGround: true });
  b.box(span - 0.1, 0.12, 0.38, 0, topY + 0.2 + 0.37, 0, SNOW, flat);
  for (let x = -half + 0.7; x < half - 0.3; x += 1.4) b.box(0.05, 0.38, 0.34, x, topY - 0.05 + 0.37, 0, steelDark, { ao: 0, noGround: true });
  // The hanging bar: yellow with black diagonal stripes front and back, a rubber strip underneath, reflectors at the ends
  const barW = span - 0.9;
  b.box(barW, barH, 0.34, 0, barY, 0, 0xf2c200, { ao: 0.12 });
  diagonalStripes(b, 0, barY, 0, barW, barH, 0.34, 0.62, 0x1b1e25, 1);
  b.box(barW, 0.06, 0.36, 0, clr - 0.03, 0, 0x2a2e38, { ao: 0, noGround: true });
  for (const sx of [-1, 1]) {
    b.box(0.22, 0.2, 0.01, sx * (barW / 2 - 0.2), barY, 0.176, 0xf6f8fb, flat);
    b.box(0.18, 0.16, 0.012, sx * (barW / 2 - 0.2), barY, 0.178, 0xd9352c, flat);
  }
  b.box(barW - 0.12, 0.05, 0.3, 0, barY + barH / 2 + 0.03, 0, SNOW, flat);
  for (let i = 0; i < 4; i++) b.sphere(0.2, -barW / 2 + 0.7 + i * (barW / 4), barY + barH / 2 + 0.05, 0, SNOW, { sy: 0.4, seg: 6, ao: 0, noGround: true });
  // Chains from the girder: links as short dark cylinders alternating in direction
  for (const x of [-barW / 2 + 0.5, -barW / 6, barW / 6, barW / 2 - 0.5]) {
    const y0 = topY - 0.3 + 0.37;
    const y1 = barY + barH / 2;
    const n = Math.max(3, Math.round((y0 - y1) / 0.16));
    for (let i = 0; i < n; i++) {
      const y = y0 - ((i + 0.5) * (y0 - y1)) / n;
      b.cyl(0.028, 0.028, (y0 - y1) / n - 0.01, x, y, i % 2 ? 0.02 : -0.02, steelDark, { seg: 5, ao: 0, noGround: true });
    }
    b.sphere(0.06, x, y0 + 0.02, 0, steelDark, { seg: 6, ao: 0, noGround: true });
  }
  // Warning lamps on the bar and a string of festive lights under the girder
  for (const sx of [-1, 1]) {
    g.sphere(0.08, sx * (barW / 2 - 0.55), barY + barH / 2 + 0.14, 0.12, 0xffa31a, { seg: 8 });
    b.box(0.12, 0.06, 0.12, sx * (barW / 2 - 0.55), barY + barH / 2 + 0.06, 0.12, 0x2a2e38, flat);
  }
  lightString(g, b, { x: -half + 0.3, y: topY - 0.35 + 0.37, z: 0.22 }, { x: half - 0.3, y: topY - 0.35 + 0.37, z: 0.22 }, 0.25, 1);
  return { std: b.build(), glow: g.build() };
}

/** Yellow ramp with black chevrons, rising towards -Z (forward). The mountain ramp is the big blue one. */
function rampGeo(mega = false): GeoPair {
  const b = new GeoBuilder();
  const sp = mega ? SPECS.megaramp : SPECS.ramp;
  const L = sp.len;
  const H = sp.h;
  const W = sp.w;
  // Wedge body: shape in (forward, up), extruded across X.
  const shape = new THREE.Shape();
  shape.moveTo(-L / 2, 0);
  shape.lineTo(L / 2, 0);
  shape.lineTo(L / 2, H);
  shape.closePath();
  const wedge = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
  wedge.translate(0, 0, -W / 2);
  wedge.rotateY(Math.PI / 2); // forward -> -Z, depth -> X
  b.groundAO = 0.05;
  const slope = Math.atan2(H, L);
  const slopeLen = Math.hypot(L, H);
  const deckCol = mega ? 0x3f86dc : 0xffc61a;
  // A steel frame (the wedge, painted dark) under a deck plate in the ramp's own colour that overhangs the sides a little
  b.add(wedge, 0x4b5362, 0, 0, 0, { ao: 0.2 });
  b.box(W + 0.06, 0.07, slopeLen, 0, H / 2 + 0.045 * (L / slopeLen), 0.045 * (H / slopeLen), deckCol, { rx: slope, ao: 0.16, noGround: true });
  // Edge rails along both sides, and the frame's ribs showing under the deck
  for (const sx of [-1, 1]) {
    b.limb(0.055, { x: sx * (W / 2 + 0.03), y: 0.06, z: L / 2 }, { x: sx * (W / 2 + 0.03), y: H + 0.04, z: -L / 2 }, 0x2f3542, { ao: 0, noGround: true });
    for (const f of [0.25, 0.5, 0.75]) b.box(0.05, Math.max(0.1, H * f - 0.08), 0.09, sx * (W / 2 + 0.03), Math.max(0.1, H * f - 0.08) / 2 + 0.04, L / 2 - L * f, 0x3a4150, { ao: 0, noGround: true });
  }
  // Anti-slip ridges across the deck
  for (const f of [0.12, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82]) {
    b.box(W - 0.3, 0.03, 0.06, 0, H * f + 0.13, L / 2 - L * f - 0.0, new THREE.Color(deckCol).multiplyScalar(0.8), { rx: slope, ao: 0, noGround: true });
  }
  // Rear lip + hazard stripes along the high edge
  b.rbox(W + 0.08, 0.22, 0.34, 0.08, 0, H - 0.05, -L / 2 + 0.05, 0x2b2f3a, { ao: 0 });
  // Chevrons on the slope surface
  const chev = new THREE.Shape();
  const cw = W * 0.38;
  chev.moveTo(-cw, -0.2);
  chev.lineTo(0, 0.55);
  chev.lineTo(cw, -0.2);
  chev.lineTo(cw, -0.62);
  chev.lineTo(0, 0.1);
  chev.lineTo(-cw, -0.62);
  chev.closePath();
  const chevGeo = new THREE.ExtrudeGeometry(chev, { depth: 0.05, bevelEnabled: false });
  for (const f of mega ? [0.14, 0.3, 0.46, 0.62, 0.78, 0.92] : [0.28, 0.52, 0.76]) {
    const along = -L / 2 + L * f; // forward coordinate (shape x)
    const y = H * f;
    const g2 = chevGeo.clone();
    // The chevron lies in XY; stand it on the slope facing up and forward (-Z).
    g2.rotateX(-Math.PI / 2 + slope);
    b.add(g2, mega ? 0xf4f8ff : 0x1c1f28, 0, y + 0.13, -along, { ao: 0, noGround: true });
  }
  if (mega) {
    // Flag poles and a string of lights along the lip, so the launch point reads from afar.
    for (const sx of [-1, 1]) {
      b.cyl(0.05, 0.05, 1.5, sx * (W / 2 - 0.05), H + 0.7, -L / 2 + 0.3, 0xdfe6f2, { seg: 6, ao: 0 });
      b.rbox(0.05, 0.46, 0.62, 0.02, sx * (W / 2 - 0.05), H + 1.3, -L / 2 + 0.62, PAL.red, { ao: 0, noGround: true });
      for (let i = 0; i < 6; i++) b.g.gem(0.09, sx * (W / 2 - 0.05), (H * (i + 1)) / 7 + 0.15, L / 2 - ((L * (i + 1)) / 7), PAL.lights[(i * 2 + (sx > 0 ? 1 : 0)) % PAL.lights.length]);
    }
    for (let i = 0; i < 9; i++) b.g.gem(0.1, -W / 2 + 0.2 + (i * (W - 0.4)) / 8, H + 0.12, -L / 2 + 0.2, PAL.lights[i % PAL.lights.length]);
  }
  // Snow dust at the foot and little drifts on the sides
  for (const sx of [-1, 1]) b.sphere(0.5, sx * (W / 2 + 0.1), 0.04, L / 2 - 0.4, SNOW, { sy: 0.4, seg: 8, ao: 0.1, noGround: true });
  b.sphere(0.8, 0, 0.02, L / 2 + 0.3, SNOW, { sy: 0.18, sx: 1.8, seg: 8, ao: 0.1, noGround: true });
  return { std: b.build(), glow: b.g.build() };
}

function grandmaGeo(variant: number): GeoPair {
  const coat = variant % 2 ? 0x7d4aa8 : 0x3f6fb5;
  const geo = personBody({
    coat,
    coatShade: shadeHex(coat, 0.8).getHex(),
    pants: 0x4a4458,
    boots: 0x5a3b2c,
    skin: 0xf2cbb0,
    hat: 'beanie',
    hatColor: variant % 2 ? 0x6c4aa0 : 0xd9433a,
    hatTrim: 0xf2f2f7,
    scarf: 0xe0443c,
    hair: 0xf2f2f7,
    long: true,
    quilted: false,
    cane: true,
    stoop: 0.7,
  });
  geo.scale(1.22, 1.22, 1.22);
  return { std: geo, glow: new GeoBuilder(true).build() };
}

/**
 * A dog at a gallop, nose towards -Z (the view turns it to face the way it runs): a deep chest, a tapering body, a
 * lifted head with a muzzle, pricked ears and a plume of a tail, legs reaching out in front and behind.
 */
function dogGeo(variant: number): GeoPair {
  const b = new GeoBuilder();
  b.groundAO = 0.12;
  const COATS: [number, number, number][] = [
    [0x9aa3ad, 0xf2f4f7, 0x3a3f4a], // husky: grey back, white belly and legs
    [0xd9a24a, 0xf0d9a8, 0x5e3b27], // golden
    [0x3a2f2a, 0xc9843a, 0x1b1b1f], // black and tan
    [0xeeeeef, 0xffffff, 0x3a3f4a], // white
  ];
  const [coat, belly, dark] = COATS[variant % COATS.length];
  // body: chest, mid, haunch as three overlapping ellipsoids
  b.sphere(0.2, 0, 0.4, -0.2, coat, { sx: 0.82, sy: 1.0, sz: 1.15, seg: 9, ao: 0.15 });
  b.sphere(0.18, 0, 0.39, 0.08, coat, { sx: 0.78, sy: 0.95, sz: 1.2, seg: 9, ao: 0.15 });
  b.sphere(0.17, 0, 0.41, 0.3, coat, { sx: 0.85, sy: 1.0, sz: 1.0, seg: 8, ao: 0.1 });
  b.sphere(0.15, 0, 0.3, -0.12, belly, { sx: 0.7, sy: 0.7, sz: 1.6, seg: 7, ao: 0.1, noGround: true });
  // neck and head with a muzzle and a dark nose
  b.limb(0.085, { x: 0, y: 0.44, z: -0.3 }, { x: 0, y: 0.58, z: -0.44 }, coat, { ao: 0 });
  b.sphere(0.12, 0, 0.6, -0.5, coat, { sx: 0.95, seg: 9, ao: 0.1 });
  b.sphere(0.075, 0, 0.55, -0.62, belly, { sx: 0.8, sy: 0.75, sz: 1.2, seg: 7, ao: 0 });
  b.sphere(0.03, 0, 0.57, -0.7, dark, { seg: 5, ao: 0, noGround: true });
  for (const sx of [-1, 1]) {
    b.cone(0.045, 0.14, sx * 0.07, 0.73, -0.47, dark, { rz: sx * -0.2, seg: 4, ao: 0 });
    b.sphere(0.02, sx * 0.07, 0.62, -0.58, 0x1b1b1f, { seg: 4, ao: 0, noGround: true });
  }
  // tail: a plume curling up over the back
  b.limb(0.04, { x: 0, y: 0.45, z: 0.42 }, { x: 0, y: 0.62, z: 0.55 }, coat, { ao: 0 });
  b.limb(0.035, { x: 0, y: 0.62, z: 0.55 }, { x: 0, y: 0.72, z: 0.45 }, belly, { ao: 0 });
  // legs at a gallop: the front pair reaching forward, the back pair thrown out behind
  for (const sx of [-1, 1]) {
    b.limb(0.045, { x: sx * 0.09, y: 0.36, z: -0.26 }, { x: sx * 0.08, y: 0.04, z: -0.5 }, belly, { ao: 0 });
    b.limb(0.05, { x: sx * 0.09, y: 0.36, z: 0.3 }, { x: sx * 0.08, y: 0.04, z: 0.56 }, belly, { ao: 0 });
    b.sphere(0.04, sx * 0.08, 0.035, -0.52, dark, { sy: 0.7, seg: 5, ao: 0, noGround: true });
    b.sphere(0.04, sx * 0.08, 0.035, 0.58, dark, { sy: 0.7, seg: 5, ao: 0, noGround: true });
  }
  return { std: b.build(), glow: new GeoBuilder(true).build() };
}

/**
 * A snowplough coming down the road towards you: an orange cab-over truck with a big yellow V-blade out in front (snow
 * heaped on it), an amber light bar flashing on the cab, a salt spreader behind. Front towards +Z.
 */
function plowGeo(): GeoPair {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.1;
  const ORANGE = 0xee8a1e;
  const YELLOW = 0xf2c200;
  const DARK = 0x2a2e38;
  const flat = { ao: 0, noGround: true } as const;
  // chassis and wheels
  b.box(2.2, 0.5, 6.4, 0, 0.78, 0.1, 0x3a4050, { ao: 0.2 });
  for (const [z, w] of [[2.35, 1], [-1.7, 1.1], [-3.0, 1.1]] as const) {
    for (const sx of [-1, 1]) {
      b.cyl(0.55, 0.55, 0.42, sx * 1.05, 0.55, z, 0x1a1c22, { rz: Math.PI / 2, seg: 14, ao: 0.1 });
      b.cyl(0.3, 0.3, 0.44, sx * 1.05, 0.55, z, 0xaab0bc, { rz: Math.PI / 2, seg: 8, ao: 0 });
    }
    void w;
  }
  // the cab: lofted shell, a tall windscreen and a lit light bar
  b.addPrebuilt(
    shell(
      stations(0.7, 3.4, 10, [[0.7, 1.1], [2.0, 1.15], [3.4, 1.1]], [[0.7, 3.0], [2.2, 3.1], [3.0, 2.9], [3.4, 2.2]], [[0.7, 1.05], [3.4, 1.05]]),
      { paint: ORANGE, trim: DARK, low: 0.2 },
      { crown: 0.12, trimEdge: true },
    ),
  );
  b.box(2.0, 1.0, 0.06, 0, 2.55, 3.2, 0x2a3e55, { rx: 0.22, ao: 0.1, noGround: true });
  for (const sx of [-1, 1]) b.box(0.06, 0.9, 1.0, sx * 1.14, 2.5, 2.4, 0x2a3e55, { ao: 0.1, noGround: true });
  b.box(2.3, 0.18, 0.5, 0, 1.15, 3.55, DARK, { ao: 0 });
  b.box(1.8, 0.42, 0.06, 0, 1.55, 3.62, 0x23262e, flat);
  for (const sx of [-1, 1]) g.sphere(0.17, sx * 0.85, 1.2, 3.62, 0xfff3c4, { seg: 8, sz: 0.5 });
  b.box(1.5, 0.12, 0.34, 0, 3.22, 1.7, DARK, flat);
  for (let i = 0; i < 6; i++) g.sphere(0.1, -0.62 + i * 0.25, 3.32, 1.7, 0xffa31a, { seg: 6 });
  for (const sx of [-1, 1]) {
    b.box(0.2, 0.34, 0.5, sx * 1.2, 2.2, 2.9, 0x2a2e38, flat); // mirrors
    b.box(0.5, 0.1, 0.2, sx * 1.05, 0.9, 3.7, 0x2a2e38, flat);
  }
  // the V-blade: two yellow panels angled back from the nose, black cutting edge, frame arms, heaped snow
  for (const sx of [-1, 1]) {
    b.box(1.95, 1.05, 0.14, sx * 0.88, 0.85, 4.35, YELLOW, { ry: sx * 0.52, ao: 0.12 });
    b.box(1.95, 0.1, 0.18, sx * 0.88, 0.32, 4.38, DARK, { ry: sx * 0.52, ao: 0, noGround: true });
    b.box(1.9, 0.1, 0.2, sx * 0.88, 1.4, 4.33, 0xd9352c, { ry: sx * 0.52, ao: 0, noGround: true });
    b.limb(0.07, { x: sx * 0.5, y: 0.9, z: 3.4 }, { x: sx * 0.6, y: 0.95, z: 4.2 }, DARK, { ao: 0 });
    b.sphere(0.5, sx * 1.3, 0.9, 4.1, SNOW, { sx: 1.3, sy: 0.6, sz: 1.2, seg: 7, ao: 0.1, noGround: true });
  }
  b.sphere(0.55, 0, 0.7, 4.7, SNOW, { sx: 1.4, sy: 0.6, seg: 7, ao: 0.1, noGround: true });
  // the salt spreader behind the cab: an orange hopper with a white mound of salt and a spinner at the back
  b.box(2.3, 0.9, 2.4, 0, 1.6, -1.2, ORANGE, { ao: 0.2 });
  b.box(2.0, 0.1, 2.2, 0, 2.1, -1.2, DARK, flat);
  b.sphere(0.95, 0, 2.15, -1.2, 0xe6ebf2, { sx: 1.0, sy: 0.4, sz: 1.1, seg: 7, ao: 0.1, noGround: true });
  b.cyl(0.4, 0.4, 0.06, 0, 1.0, -3.55, 0x8a93a2, { seg: 10, ao: 0, noGround: true });
  b.sphere(0.9, 0, 0.9, -3.9, SNOW, { sx: 1.3, sy: 0.35, sz: 1.0, seg: 6, ao: 0.1, noGround: true });
  // tail lights, mudflaps, a plate with snow on the roof
  for (const sx of [-1, 1]) {
    g.sphere(0.11, sx * 0.95, 1.1, -3.3, 0xff3b30, { seg: 6, sz: 0.5 });
    b.box(0.5, 0.6, 0.05, sx * 1.05, 0.4, -3.6, DARK, flat);
  }
  b.box(2.0, 0.1, 1.6, 0, 3.12, 2.2, SNOW, flat);
  return { std: b.build(), glow: g.build() };
}

/** A kid on a wooden sled, facing -Z (the view turns it to face its direction of travel). */
function sledGeo(variant: number): GeoPair {
  const b = new GeoBuilder();
  b.groundAO = 0.12;
  const coat = [0xff7a3d, 0x3f9ad9, 0x8e66d2, 0x2faa6a][variant % 4];
  const wood = 0xc58a4a;
  // Sled: seat plank, two runners with a curled nose, cross bars
  b.rbox(0.8, 0.1, 1.6, 0.04, 0, 0.3, 0, wood);
  for (const sx of [-1, 1]) {
    b.rbox(0.08, 0.14, 1.9, 0.03, sx * 0.34, 0.1, 0.05, 0xd9433a);
    b.rbox(0.08, 0.14, 0.4, 0.03, sx * 0.34, 0.26, -1.0, 0xd9433a, { rx: 0.7 });
    b.box(0.06, 0.2, 0.06, sx * 0.34, 0.2, -0.5, PAL.iron, { ao: 0 });
    b.box(0.06, 0.2, 0.06, sx * 0.34, 0.2, 0.6, PAL.iron, { ao: 0 });
  }
  b.box(0.8, 0.05, 0.08, 0, 0.34, -0.6, 0x8a5a3a, { ao: 0 });
  // Rider: puffy coat, round head with a pompom beanie, legs stretched forward
  b.sphere(0.34, 0, 0.72, 0.3, coat, { sy: 1.15, seg: 10, ao: 0.15 });
  b.sphere(0.27, 0, 1.2, 0.28, 0xffcba0, { seg: 12 });
  b.sphere(0.29, 0, 1.32, 0.3, 0xe0443c, { sy: 0.8, seg: 10, ao: 0 });
  b.torus(0.25, 0.06, 0, 1.24, 0.3, 0xffffff, { rx: Math.PI / 2, ao: 0 });
  b.sphere(0.09, 0, 1.58, 0.3, 0xffffff, { seg: 6, ao: 0 });
  for (const sx of [-1, 1]) {
    b.limb(0.1, { x: sx * 0.16, y: 0.5, z: 0.15 }, { x: sx * 0.2, y: 0.55, z: -0.7 }, 0x3d5a99, { ao: 0 });
    b.sphere(0.12, sx * 0.2, 0.52, -0.82, 0x5a3b2c, { seg: 6, ao: 0 });
    b.limb(0.07, { x: sx * 0.32, y: 0.85, z: 0.3 }, { x: sx * 0.26, y: 0.55, z: -0.5 }, coat, { ao: 0 });
  }
  b.wire({ x: -0.34, y: 0.3, z: -0.95 }, { x: 0, y: 0.5, z: -0.55 }, 0.025, 0x6a4a3a);
  b.wire({ x: 0.34, y: 0.3, z: -0.95 }, { x: 0, y: 0.5, z: -0.55 }, 0.025, 0x6a4a3a);
  return { std: b.build(), glow: new GeoBuilder(true).build() };
}

/** A big rolling snowball with a scarf and stones stuck in it. Centre at y = radius. */
function snowballGeo(): GeoPair {
  const b = new GeoBuilder();
  b.groundAO = 0;
  const R = 1.05;
  // Slightly blue-grey so a white ball still reads against white snow, with dark patches of dirt.
  b.sphere(R, 0, R, 0, 0xbad0ec, { seg: 16, ao: 0.25, noGround: true });
  const dirs: [number, number, number][] = [
    [0.9, 0.3, 0.3], [-0.8, 0.4, 0.45], [0.2, 0.9, 0.4], [-0.3, -0.4, 0.86], [0.5, -0.6, 0.62], [-0.9, -0.1, -0.4], [0.6, 0.2, -0.77], [0.0, 0.5, -0.86],
  ];
  for (const [x, y, z] of dirs) {
    const l = Math.hypot(x, y, z);
    b.sphere(0.24, (x / l) * R, R + (y / l) * R, (z / l) * R, 0x8fa8cc, { sx: 1.4, sy: 1.4, sz: 0.5, seg: 6, ao: 0, noGround: true });
  }
  for (const [x, y, z] of [[0.7, 0.55, 0.45], [-0.5, 0.2, 0.84], [0.3, -0.7, 0.65]] as const) {
    const l = Math.hypot(x, y, z);
    b.sphere(0.13, (x / l) * R * 1.01, R + (y / l) * R * 1.01, (z / l) * R * 1.01, 0x3b4256, { seg: 5, ao: 0, noGround: true });
  }
  b.torus(R * 0.98, 0.16, 0, R, 0, 0xe0443c, { rx: 0.5, rz: 0.25, ao: 0, noGround: true });
  return { std: b.build(), glow: new GeoBuilder(true).build() };
}

/** White zebra bars lying on the road, parallel to the direction of travel. */
function crosswalkGeo(): GeoPair {
  const b = new GeoBuilder();
  const sp = SPECS.crosswalk;
  const n = 11;
  const w = (ROAD_HALF_WIDTH * 2 - 0.4) / n;
  for (let i = 0; i < n; i++) {
    const x = -ROAD_HALF_WIDTH + 0.2 + w * (i + 0.5);
    b.plane(w * 0.56, sp.len - 0.4, x, 0.02, 0, 0xfdfeff);
  }
  return { std: b.build(), glow: new GeoBuilder(true).build() };
}

const cache = new Map<string, GeoPair>();
function memo(key: string, make: () => GeoPair): GeoPair {
  let g = cache.get(key);
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
}

export const obstacleGeo = {
  barrier: (v: number) => memo(`barrier${v % 2}`, () => barrierGeo(v)),
  snowman: (v: number) => memo(`snowman${v % 2}`, () => snowmanGeo(v)),
  arch: () => memo('arch', archGeo),
  ramp: () => memo('ramp', rampGeo),
  megaramp: () => memo('megaramp', () => rampGeo(true)),
  sled: (v: number) => memo(`sled${v % 4}`, () => sledGeo(v)),
  snowball: () => memo('snowball', snowballGeo),
  grandma: (v: number) => memo(`grandma${v % 2}`, () => grandmaGeo(v)),
  dog: (v: number) => memo(`dog${v % 4}`, () => dogGeo(v)),
  plow: () => memo('plow', plowGeo),
  crosswalk: () => memo('crosswalk', crosswalkGeo),
};

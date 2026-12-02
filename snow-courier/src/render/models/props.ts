import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';
import { SPECS } from '../../core/types';
import { ROAD_HALF_WIDTH } from '../../core/config';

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

function barrierGeo(variant: number): GeoPair {
  const b = new GeoBuilder();
  const g = b.g;
  const sp = SPECS.barrier;
  // A-frame legs
  for (const sx of [-1, 1]) {
    b.limb(0.07, { x: sx * 1.12, y: 0.04, z: -0.3 }, { x: sx * 1.12, y: 0.78, z: 0 }, 0xe8ebf2);
    b.limb(0.07, { x: sx * 1.12, y: 0.04, z: 0.3 }, { x: sx * 1.12, y: 0.78, z: 0 }, 0xe8ebf2);
    b.rbox(0.2, 0.06, 0.78, 0.02, sx * 1.12, 0.03, 0, DARK, { ao: 0 });
  }
  // Striped planks
  const segs = 7;
  const w = (sp.w - 0.24) / segs;
  for (const [y, h] of [
    [0.66, 0.24],
    [0.34, 0.22],
  ] as const) {
    for (let i = 0; i < segs; i++) {
      const red = (i + (variant % 2)) % 2 === 0;
      b.rbox(w + 0.005, h, 0.12, 0.03, -sp.w / 2 + 0.12 + w * (i + 0.5), y, 0, red ? 0xe0443c : 0xfbfdff, { ao: 0.12 });
    }
  }
  b.rbox(sp.w - 0.1, 0.07, 0.2, 0.03, 0, 0.82, 0, SNOW, { ao: 0, noGround: true });
  b.sphere(0.16, 0.9, 0.84, 0, SNOW, { sy: 0.5, ao: 0, seg: 6, noGround: true });
  // Flashing lamps (orange)
  for (const sx of [-1, 1]) g.sphere(0.1, sx * 1.12, 0.93, 0, 0xffa31a, { seg: 8 });
  // Snow drifts at the feet
  for (const sx of [-1, 1]) b.sphere(0.34, sx * 1.1, 0.02, 0.1, SNOW, { sy: 0.45, ao: 0.1, seg: 7, noGround: true });
  return { std: b.build(), glow: g.build() };
}

function snowmanGeo(variant: number): GeoPair {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.12;
  b.sphere(0.5, 0, 0.45, 0, SNOW, { seg: 14, ao: 0.18 });
  b.sphere(0.36, 0, 1.0, 0, SNOW, { seg: 14, ao: 0.1 });
  b.sphere(0.27, 0, 1.4, 0, SNOW, { seg: 14, ao: 0.1 });
  // Face towards +Z (the player)
  b.cone(0.05, 0.3, 0, 1.38, 0.34, 0xff8a1f, { rx: Math.PI / 2, seg: 6, ao: 0 });
  for (const sx of [-1, 1]) {
    b.sphere(0.04, sx * 0.1, 1.48, 0.24, 0x23232e, { seg: 6, ao: 0 });
    b.sphere(0.035, sx * 0.07, 1.3, 0.25, 0x23232e, { seg: 6, ao: 0 });
  }
  for (const dy of [0.9, 1.05, 0.75]) b.sphere(0.04, 0, dy, 0.35, 0x23232e, { seg: 6, ao: 0 });
  // Scarf
  b.torus(0.28, 0.07, 0, 1.15, 0, 0xe0443c, { rx: Math.PI / 2, ao: 0 });
  b.rbox(0.12, 0.34, 0.06, 0.02, 0.18, 0.95, 0.27, 0xe0443c, { ao: 0, rz: -0.2 });
  // Stick arms
  for (const sx of [-1, 1]) {
    b.limb(0.025, { x: sx * 0.3, y: 1.0, z: 0 }, { x: sx * 0.82, y: 1.3, z: 0.05 }, PAL.woodDark, { ao: 0 });
    b.limb(0.018, { x: sx * 0.66, y: 1.22, z: 0.03 }, { x: sx * 0.86, y: 1.1, z: 0.05 }, PAL.woodDark, { ao: 0 });
  }
  // Hat: top hat or bobble beanie
  if (variant % 2 === 0) {
    b.cyl(0.33, 0.33, 0.04, 0, 1.64, 0, 0x23232e, { seg: 12, ao: 0 });
    b.cyl(0.2, 0.2, 0.3, 0, 1.8, 0, 0x23232e, { seg: 12, ao: 0 });
    b.cyl(0.205, 0.205, 0.06, 0, 1.72, 0, 0xe0443c, { seg: 12, ao: 0 });
  } else {
    b.sphere(0.27, 0, 1.55, 0, 0x2f9a58, { sy: 0.8, seg: 12, ao: 0 });
    b.torus(0.25, 0.06, 0, 1.52, 0, SNOW, { rx: Math.PI / 2, ao: 0 });
    b.sphere(0.08, 0, 1.78, 0, SNOW, { seg: 7, ao: 0 });
  }
  return { std: b.build(), glow: g.build() };
}

function archGeo(): GeoPair {
  const b = new GeoBuilder();
  const g = b.g;
  const half = ROAD_HALF_WIDTH + 0.45;
  const top = 3.0;
  // Candy-cane posts
  for (const sx of [-1, 1]) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      b.cyl(0.2, 0.2, top / n + 0.005, sx * half, (i + 0.5) * (top / n), 0, i % 2 ? 0xfbfdff : 0xe0443c, { seg: 8, ao: 0.05 });
    }
    b.rbox(0.6, 0.18, 0.6, 0.05, sx * half, 0.09, 0, DARK);
    b.sphere(0.3, sx * half, top + 0.02, 0, SNOW, { sy: 0.7, seg: 8, ao: 0, noGround: true });
  }
  // Cross beam (underside at the clearance height) with stripes
  const y = SPECS.arch.clearance + 0.32;
  const n = 16;
  const w = (half * 2) / n;
  for (let i = 0; i < n; i++) {
    b.box(w + 0.005, 0.62, 0.5, -half + w * (i + 0.5), y, 0, i % 2 ? 0xfbfdff : 0xe0443c, { ao: 0.12, noGround: true });
  }
  b.rbox(half * 2 + 0.2, 0.16, 0.62, 0.06, 0, y + 0.4, 0, SNOW, { ao: 0, noGround: true });
  // Garland + lights hanging in front of the beam
  garland(b, g, { x: -half, y: y + 0.55, z: 0.32 }, { x: half, y: y + 0.55, z: 0.32 }, 0.4);
  lightString(g, b, { x: -half, y: y - 0.2, z: 0.34 }, { x: half, y: y - 0.2, z: 0.34 }, 0.15, 1);
  // Big bows on the posts
  for (const sx of [-1, 1]) {
    b.sphere(0.22, sx * half - 0.2, 2.15, 0.28, PAL.red, { sx: 1.2, sy: 0.8, seg: 8, ao: 0 });
    b.sphere(0.22, sx * half + 0.2, 2.15, 0.28, PAL.red, { sx: 1.2, sy: 0.8, seg: 8, ao: 0 });
    b.sphere(0.1, sx * half, 2.15, 0.3, 0xc0302a, { seg: 6, ao: 0 });
  }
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
  b.add(wedge, mega ? 0x3f86dc : 0xffc61a, 0, 0, 0, { ao: 0.18 });
  // Rear lip + hazard stripes along the high edge
  const slope = Math.atan2(H, L);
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
    b.add(g2, mega ? 0xf4f8ff : 0x1c1f28, 0, y + 0.05, -along, { ao: 0, noGround: true });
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
  const b = new GeoBuilder();
  b.groundAO = 0.1;
  const coat = variant % 2 ? 0x7d4aa8 : 0x3f6fb5;
  // Boots + coat
  for (const sx of [-1, 1]) b.rbox(0.2, 0.2, 0.32, 0.07, sx * 0.14, 0.1, 0.03, 0x5a3b2c);
  b.cone(0.46, 1.0, 0, 0.7, 0, coat, { seg: 12, ao: 0.2 });
  b.sphere(0.34, 0, 1.0, 0, coat, { sy: 0.9, seg: 12, ao: 0.1 });
  b.torus(0.2, 0.07, 0, 1.28, 0.02, 0xe0443c, { rx: Math.PI / 2, ao: 0 });
  b.rbox(0.14, 0.4, 0.07, 0.03, 0.14, 1.05, 0.22, 0xe0443c, { ao: 0, rz: -0.15 });
  // Head (faces +Z, the player)
  b.sphere(0.24, 0, 1.52, 0.02, 0xffd0b0, { seg: 14 });
  for (const sx of [-1, 1]) {
    b.sphere(0.03, sx * 0.08, 1.55, 0.22, 0x2a2230, { seg: 6, ao: 0 });
    b.torus(0.062, 0.012, sx * 0.08, 1.55, 0.235, 0x6a4a3a, { ao: 0, noGround: true });
    b.sphere(0.045, sx * 0.14, 1.46, 0.19, 0xff9a8a, { sz: 0.5, seg: 6, ao: 0 });
  }
  b.sphere(0.035, 0, 1.49, 0.25, 0xffb089, { seg: 6, ao: 0 });
  // White curls + knit hat with pompom
  for (const sx of [-1, 1]) b.sphere(0.1, sx * 0.22, 1.46, -0.02, 0xf2f2f7, { seg: 7, ao: 0 });
  b.sphere(0.27, 0, 1.64, -0.02, 0x6c4aa0, { sy: 0.7, seg: 12, ao: 0 });
  b.torus(0.23, 0.05, 0, 1.6, 0, 0xf2f2f7, { rx: Math.PI / 2, ao: 0 });
  b.sphere(0.07, 0, 1.84, -0.02, 0xf2f2f7, { seg: 6, ao: 0 });
  // Arms + cane
  b.limb(0.07, { x: -0.3, y: 1.0, z: 0.0 }, { x: -0.32, y: 0.7, z: 0.2 }, coat, { ao: 0 });
  b.limb(0.07, { x: 0.3, y: 1.0, z: 0 }, { x: 0.45, y: 0.72, z: 0.22 }, coat, { ao: 0 });
  b.sphere(0.07, 0.46, 0.7, 0.23, 0xe0443c, { seg: 6, ao: 0 });
  b.limb(0.022, { x: 0.46, y: 0.78, z: 0.25 }, { x: 0.5, y: 0.0, z: 0.3 }, 0x7a5030, { ao: 0, noGround: true });
  return { std: b.build(), glow: new GeoBuilder(true).build() };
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
  crosswalk: () => memo('crosswalk', crosswalkGeo),
};

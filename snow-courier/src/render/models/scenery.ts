import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';
import { LAYOUT } from '../layout';
import { Rng } from '../../core/rng';
import { shell, stations } from './bikeloft';
import { WALL_TILE } from '../textures';
import { fence, giftBox, lampPost, lightString, pineTree, snowPile } from './props';
import { pineGroup } from './buildings';
import { glbModel, modelSize } from './glb';
import type { Placement } from '../placed';
import type { SideGeo } from './street';

const L = LAYOUT.chunk;
const SNOW = PAL.snow;
const flat = { ao: 0, noGround: true } as const;

/** Lamp posts and a few bits of street furniture every side of the road shares. */
function curbSide(b: GeoBuilder, g: GeoBuilder, rng: Rng): void {
  const curbX = LAYOUT.curbOut + 0.55;
  const z = -rng.range(4, 12);
  b.place(curbX, 0, z, 0, 1, () => lampPost(b, g, -1));
  b.place(curbX, 0, z - 20, 0, 1, () => lampPost(b, g, -1));
  for (let i = 0; i < 9; i++) {
    b.sphere(rng.range(0.45, 0.9), LAYOUT.curbOut - 0.1 + rng.range(-0.1, 0.3), 0, -rng.range(0, L), SNOW, { sy: 0.42, sx: 0.9, seg: 7, ao: 0.1, noGround: true });
  }
}

// ---------------------------------------------------------------------------
// The frozen lake
// ---------------------------------------------------------------------------

function iceHut(b: GeoBuilder, g: GeoBuilder, rng: Rng): void {
  const wall = rng.pick([0xb86a4b, 0x3f7fb5, 0xd9a441, 0x6a9a55]);
  b.box(3.2, 2.3, 2.8, 0, 1.15, 0, wall, { ao: 0.25 });
  b.gable(3.7, 1.3, 3.3, 0, 2.3, 0, 0x5e3b27, { ao: 0.1, noGround: true });
  b.gable(3.95, 1.4, 3.5, 0, 2.38, 0, SNOW, { ao: 0.1, noGround: true });
  b.box(0.12, 1.7, 0.9, -1.62, 0.9, 0.2, PAL.frame, { ao: 0.1 });
  b.box(0.08, 0.7, 0.7, -1.62, 1.55, -0.85, PAL.glass, { ao: 0.2, noGround: true, alpha: 0.5 });
  g.box(0.06, 0.55, 0.55, -1.66, 1.55, -0.85, 0xffe3a0);
  b.box(0.5, 1.4, 0.5, 0.9, 3.2, 0.7, 0xa05a45, { ao: 0.2, noGround: true });
  b.box(0.6, 0.12, 0.6, 0.9, 3.95, 0.7, SNOW, flat);
  g.sphere(0.12, -1.75, 2.0, 0, 0xffe6a0, { seg: 6 });
}

function skater(b: GeoBuilder, rng: Rng, x: number, z: number, ry: number): void {
  const coat = rng.pick([0xe2433f, 0x2f8fd0, 0xf0a030, 0x7d4aa8, 0x2faa6a]);
  b.place(x, 0.18, z, ry, 1, () => {
    b.cone(0.3, 1.0, 0, 0.75, 0, coat, { seg: 8, ao: 0.2 });
    b.sphere(0.22, 0, 1.5, 0, 0xffd0b0, { seg: 8, ao: 0.1 });
    b.cone(0.2, 0.34, 0, 1.78, 0, 0xe0443c, { seg: 7, ao: 0 });
    b.sphere(0.07, 0, 1.97, 0, 0xffffff, { seg: 5, ao: 0 });
    b.limb(0.06, { x: 0.22, y: 1.1, z: 0 }, { x: 0.7, y: 1.3, z: 0.3 }, coat, { ao: 0 });
    b.limb(0.06, { x: -0.22, y: 1.1, z: 0 }, { x: -0.62, y: 0.95, z: -0.2 }, coat, { ao: 0 });
    b.limb(0.07, { x: 0.1, y: 0.35, z: 0 }, { x: 0.28, y: 0.08, z: 0.4 }, 0x39414f, { ao: 0 });
    b.limb(0.07, { x: -0.1, y: 0.35, z: 0 }, { x: -0.22, y: 0.08, z: -0.3 }, 0x39414f, { ao: 0 });
    b.box(0.08, 0.04, 0.5, 0.28, 0.06, 0.4, 0xdfe6f2, flat);
    b.box(0.08, 0.04, 0.5, -0.22, 0.06, -0.3, 0xdfe6f2, flat);
  });
}

/** The right-hand side of a road across a frozen lake (mirrored for the left). */
export function buildLakeSide(seed: number): SideGeo {
  const rng = new Rng(seed * 7919 + 211);
  const b = new GeoBuilder();
  const g = b.g;
  const d = new GeoBuilder();
  const placed: Placement[] = [];
  // Tripo models for the huts, the skaters and the boat when they are loaded, the shapes built in code otherwise
  const hutModels = !!glbModel('prop-hut-a') && !!glbModel('prop-hut-b');
  const addSkater = (x: number, z: number, ry: number): void => {
    if (glbModel('prop-skater')) placed.push({ key: 'prop-skater', x, z, y: 0.2, yaw: ry });
    else skater(b, rng, x, z, ry);
  };
  curbSide(b, g, rng);
  b.place(LAYOUT.sidewalkOut + 0.4, 0, -L / 2, 0, 1, () => fence(b, L));
  // Dark fishing holes and jagged cracks in the ice (each a zigzag of thin pale strips, some branching)
  for (let i = 0; i < 3; i++) b.cyl(0.55, 0.55, 0.02, rng.range(14, 30), 0.2, -rng.range(2, L - 2), 0x27517f, { seg: 10, ...flat });
  for (let i = 0; i < 5; i++) {
    let cx = rng.range(13, 36);
    let cz = -rng.range(2, L - 2);
    let ang = rng.range(0, Math.PI * 2);
    for (let k = 0; k < rng.int(5, 9); k++) {
      const segLen = rng.range(1.0, 2.4);
      const nx = cx + Math.cos(ang) * segLen;
      const nz = cz + Math.sin(ang) * segLen;
      b.wire({ x: cx, y: 0.21, z: cz }, { x: nx, y: 0.21, z: nz }, 0.07, 0xeaf6ff, { ao: 0, noGround: true });
      if (rng.chance(0.25)) {
        const ba = ang + rng.range(-1.1, 1.1);
        b.wire({ x: nx, y: 0.21, z: nz }, { x: nx + Math.cos(ba) * 1.3, y: 0.21, z: nz + Math.sin(ba) * 1.3 }, 0.05, 0xeaf6ff, { ao: 0, noGround: true });
      }
      cx = nx;
      cz = nz;
      ang += rng.range(-0.6, 0.6);
    }
  }
  // Reeds and cattails frozen in at the shore, with snow caps
  for (let i = 0; i < 8; i++) {
    const rx = rng.range(12.3, 14.6);
    const rz = -rng.range(1, L - 1);
    for (let k = 0; k < 6; k++) {
      const h = rng.range(0.9, 1.7);
      const ox = rx + rng.range(-0.35, 0.35);
      const oz = rz + rng.range(-0.35, 0.35);
      b.limb(0.018, { x: ox, y: 0.12, z: oz }, { x: ox + rng.range(-0.25, 0.25), y: h, z: oz + rng.range(-0.25, 0.25) }, 0x8a7550, { ao: 0, noGround: true });
      if (k % 2 === 0) b.cyl(0.04, 0.04, 0.22, ox, h, oz, 0x5e3b27, { seg: 5, ao: 0, noGround: true });
    }
    b.sphere(0.45, rx, 0.18, rz, SNOW, { sy: 0.35, seg: 6, ao: 0, noGround: true });
  }
  // A rowing boat frozen in near the shore with a little jetty
  if (rng.chance(0.7)) {
    const jz = -rng.range(10, L - 10);
    jetty(b, g, 13.4, 19, jz, 0.35);
    const by = Math.PI / 2 + rng.range(-0.3, 0.3);
    if (glbModel('prop-boat')) placed.push({ key: 'prop-boat', x: 17, z: jz + 2.8, y: 0.12, yaw: by });
    else rowBoat(b, 17, 0.12, jz + 2.8, by, rng.pick([0x2c5f8e, 0x9b3a2e, 0xc9822f]));
  }
  // Two huts on the ice with a fishing hole in front, a pine, and sometimes a lit Christmas tree
  for (let i = 0; i < 2; i++) {
    const hz = -((i + 0.5) * (L / 2)) + rng.range(-4, 4);
    const hx = rng.range(17, 27);
    if (hutModels) placed.push({ key: i % 2 ? 'prop-hut-a' : 'prop-hut-b', x: hx, z: hz, y: 0.1, yaw: rng.range(-0.2, 0.2), facade: true });
    else b.place(hx, 0.1, hz, rng.range(-0.2, 0.2), 1, () => iceHut(b, g, rng));
    b.cyl(0.5, 0.5, 0.02, hx - 3, 0.2, hz + 1, 0x27517f, { seg: 10, ...flat });
    giftBox(b, hx - 2.4, hz - 1.4, 0.5, rng.pick([PAL.red, 0x2f8fd0, 0xf0a030]), PAL.frame);
  }
  if (rng.chance(0.55)) b.place(rng.range(13.2, 15), 0.1, -rng.range(6, L - 6), 0, rng.range(1.5, 2.1), () => pineTree(b, g, 1, true, rng.next()));
  // A fenced skating rink with light poles, now and then
  if (rng.chance(0.6)) {
    const rx = rng.range(17, 22);
    const rz = -rng.range(10, L - 10);
    b.plane(10, 15, rx, 0.21, rz, 0xeaf7ff);
    b.plane(10.4, 0.25, rx, 0.22, rz - 7.6, 0xd6341f);
    b.plane(10.4, 0.25, rx, 0.22, rz + 7.6, 0xd6341f);
    for (const sx of [-1, 1]) {
      b.box(0.14, 0.9, 15.2, rx + sx * 5.1, 0.5, rz, PAL.wood, { ao: 0.1 });
      b.box(0.2, 0.08, 15.2, rx + sx * 5.1, 1.0, rz, SNOW, flat);
      for (const sz of [-1, 1]) {
        b.cyl(0.07, 0.09, 3.6, rx + sx * 5.1, 1.9, rz + sz * 7.4, PAL.iron, { seg: 5, ao: 0, noGround: true });
        g.sphere(0.2, rx + sx * 5.1, 3.7, rz + sz * 7.4, 0xfff0c8, { seg: 6 });
      }
      lightString(g, b, { x: rx + sx * 5.1, y: 3.6, z: rz - 7.4 }, { x: rx + sx * 5.1, y: 3.6, z: rz + 7.4 }, 0.5, seed + sx);
    }
    for (let i = 0; i < 2; i++) addSkater(rx + rng.range(-3.5, 3.5), rz + rng.range(-5, 5), rng.range(0, 6.28));
  }
  // Little pines along the shore road
  for (let i = 0; i < 4; i++) b.place(rng.range(12.4, 15.5), 0.1, -rng.range(2, L - 2), 0, rng.range(0.6, 0.95), () => pineTree(b, g, 1, rng.chance(0.4), rng.next()));
  // Skaters, a snowman, snow lumps
  for (let i = 0; i < 3; i++) addSkater(rng.range(13, 32), -rng.range(2, L - 2), rng.range(0, 6.28));
  b.place(rng.range(12, 15), 0.1, -rng.range(3, L - 3), 0, 1, () => {
    b.sphere(0.6, 0, 0.55, 0, SNOW, { seg: 9, ao: 0.1 });
    b.sphere(0.44, 0, 1.4, 0, SNOW, { seg: 9, ao: 0.05 });
    b.sphere(0.32, 0, 2.0, 0, SNOW, { seg: 8, ao: 0 });
    b.cone(0.06, 0.4, 0, 2.0, 0.3, 0xff8a1f, { rx: Math.PI / 2, seg: 5, ao: 0 });
  });
  for (let i = 0; i < 4; i++) b.place(rng.range(12, 34), 0.1, -rng.range(1, L - 1), 0, 1, () => snowPile(b, rng.range(0.5, 1), 0.45));
  // The far shore: pines and snowy hills, reflected nowhere in particular
  pineGroup({ b, g }, rng, 42, -rng.range(6, L - 6), 5);
  b.sphere(20, 58, -4, -rng.range(8, L - 8), SNOW, { sy: 0.5, sx: 1.1, seg: 9, ao: 0.1, noGround: true });
  // String lights between the lamps, as if along a skating rink
  lightString(g, b, { x: LAYOUT.curbOut + 0.55, y: 5.6, z: -3 }, { x: LAYOUT.curbOut + 0.55, y: 5.6, z: -L + 3 }, 0.9, seed);
  return { std: b.build(), glow: g.build(), decal: d.build(), placed };
}

// ---------------------------------------------------------------------------
// The harbour
// ---------------------------------------------------------------------------

/** The model's container is grey: the paint is a lighter tint of the stock colour so the texture still reads. */
function tintOf(c: number): number {
  const mix = (v: number): number => Math.min(255, Math.round(v + (255 - v) * 0.5));
  return (mix((c >> 16) & 255) << 16) | (mix((c >> 8) & 255) << 8) | mix(c & 255);
}

const CONTAINERS = [0x9b3a2e, 0x2c5f8e, 0xc9822f, 0x2f6b4a, 0xdfe4ec, 0x6a4a8e, 0x2f8c8a, 0x7a4a36];

/**
 * A shipping container: corrugated steel (textured wall), corner castings, locking bars on the end, a plate with its
 * number, snow on the lid. Long side along z.
 */
function container(b: GeoBuilder, w: GeoBuilder, x: number, y: number, z: number, color: number, len = 6): void {
  w.box(2.45, 2.5, len, x, y + 1.25, z, color, { ao: 0.22 });
  const dark = 0x2a2e38;
  // corner castings and the frame rail along the bottom and the top
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.3, 0.26, 0.3, x + sx * 1.12, y + (sz > 0 ? 0.13 : 2.37), z + sz * (len / 2 - 0.15), dark, { ao: 0, noGround: true });
  b.box(0.1, 0.12, len, x - 1.23, y + 0.06, z, shade(color, 0.7), flat);
  b.box(0.1, 0.12, len, x - 1.23, y + 2.44, z, shade(color, 0.7), flat);
  // locking bars on both ends
  for (const sz of [-1, 1]) for (const k of [-0.7, -0.25, 0.25, 0.7]) b.box(0.05, 2.2, 0.06, x + k * 1.0, y + 1.25, z + sz * (len / 2 + 0.02), 0xaab0bc, { ao: 0, noGround: true });
  // the plate with the container's number
  b.box(0.04, 0.34, 0.9, x - 1.24, y + 1.9, z - len * 0.25, 0xf2f4f8, flat);
  b.box(0.045, 0.06, 0.7, x - 1.25, y + 1.9, z - len * 0.25, 0x23232e, flat);
  b.box(2.5, 0.08, len + 0.04, x, y + 2.52, z, SNOW, flat);
}

function shade(c: number, f: number): number {
  const r = Math.round(((c >> 16) & 255) * f);
  const gg = Math.round(((c >> 8) & 255) * f);
  const bb = Math.round((c & 255) * f);
  return (r << 16) | (gg << 8) | bb;
}

function gantryCrane(b: GeoBuilder, g: GeoBuilder, x: number, z: number): void {
  const red = 0xd9433a;
  for (const dz of [-3.2, 3.2]) {
    for (const dx of [-3.4, 3.4]) b.box(0.45, 13, 0.45, x + dx, 6.5, z + dz, red, { ao: 0.15 });
  }
  for (const dx of [-3.4, 3.4]) b.box(0.45, 0.45, 6.9, x + dx, 13, z, red, flat);
  b.box(8.6, 0.6, 1.0, x, 13.4, z, 0xf2f4f8, { ao: 0.1 });
  b.box(1.3, 0.8, 1.3, x + 1.2, 12.5, z, 0x39414f, flat);
  b.box(0.08, 4, 0.08, x + 1.2, 10.3, z, 0x39414f, flat);
  b.box(2.2, 0.4, 1.0, x + 1.2, 8.2, z, 0xffc533, flat);
  g.sphere(0.2, x - 3.4, 13.9, z - 3.2, 0xff4d4d, { seg: 6 });
  g.sphere(0.2, x + 3.4, 13.9, z + 3.2, 0xff4d4d, { seg: 6 });
}

function warehouse(b: GeoBuilder, g: GeoBuilder, w: GeoBuilder, rng: Rng, x: number, z: number, len: number): void {
  const wall = rng.pick([0x7d8fa8, 0xa85548, 0x51657f, 0xc9d3e0]);
  w.box(8, 5.5, len, x, 2.75, z, wall, { ao: 0.28 });
  b.gable(8.8, 2.2, len + 0.6, x, 5.5, z, 0x39414f, { ao: 0.1, noGround: true });
  b.gable(9.1, 2.3, len + 0.9, x, 5.6, z, SNOW, { ao: 0.1, noGround: true });
  b.box(0.15, 3.4, 4, x - 4.05, 1.7, z, 0xe9edf5, { ao: 0.1 });
  b.box(0.1, 0.12, 4.2, x - 4.1, 3.5, z, 0xffc533, flat);
  for (const dz of [-len / 2 + 2, len / 2 - 2]) {
    b.box(0.1, 1.1, 1.6, x - 4.05, 4.3, z + dz, PAL.glass, { ao: 0.1, noGround: true, alpha: 0.5 });
    g.box(0.05, 0.9, 1.4, x - 4.12, 4.3, z + dz, 0xffe3a0);
  }
  g.sphere(0.14, x - 4.3, 3.8, z + 2.6, 0xffe6a0, { seg: 6 });
}

function ship(b: GeoBuilder, g: GeoBuilder, w: GeoBuilder, rng: Rng, x: number, z: number): void {
  const hull = rng.pick([0x2f4f7f, 0xb5483f, 0x2f6f4e]);
  b.place(x, 0, z, 0, 1, () => {
    b.box(5, 2.4, 20, 0, 0.9, 0, hull, { ao: 0.25, noGround: true });
    b.cone(2.5, 5, 0, 0.9, -12, hull, { rx: -Math.PI / 2, seg: 4, ao: 0.2, noGround: true, sy: 1, sz: 0.5 });
    b.box(5.1, 0.35, 20.1, 0, 2.2, 0, 0xe9edf5, flat);
    b.box(3.4, 2.6, 5, 0, 3.4, 4.5, 0xf4f6ff, { ao: 0.2, noGround: true });
    b.box(3.6, 0.8, 5.2, 0, 4.9, 4.5, 0x39414f, flat);
    b.cyl(0.45, 0.55, 2.2, 0, 6.5, 6.2, 0xd9433a, { seg: 8, noGround: true });
    b.box(4.8, 0.2, 18, 0, 2.45, -1, SNOW, flat);
    for (let i = 0; i < 8; i++) g.sphere(0.12, -2.6, 2.6, -9 + i * 2.4, PAL.lights[i % PAL.lights.length], { seg: 5 });
    g.sphere(0.2, 0, 7.8, 6.2, 0xffe6a0, { seg: 6 });
  });
  w.place(x, 0, z, 0, 1, () => {
    for (let i = 0; i < 5; i++) container(b, w, 0, 2.3, -9 + i * 3.4, CONTAINERS[(i + 2) % CONTAINERS.length], 3);
  });
}

/** A wooden jetty reaching out over the water from x0 to x1 (planks with gaps, posts, a rope), with snow on it. */
function jetty(b: GeoBuilder, g: GeoBuilder, x0: number, x1: number, z: number, y: number): void {
  const wood = 0x8a5a3a;
  const len = x1 - x0;
  b.box(len, 0.1, 2.2, (x0 + x1) / 2, y, z, 0x5e3b27, { ao: 0.2, noGround: true });
  for (let x = x0 + 0.15; x < x1 - 0.1; x += 0.42) b.box(0.32, 0.07, 2.4, x, y + 0.08, z, wood, { ao: 0.12, noGround: true });
  b.box(len - 0.2, 0.05, 1.6, (x0 + x1) / 2, y + 0.14, z, SNOW, { ao: 0, noGround: true });
  for (let x = x0 + 0.6; x <= x1; x += 3) for (const sz of [-1, 1]) {
    b.cyl(0.12, 0.13, 1.5, x, y + 0.25, z + sz * 1.05, 0x4a3426, { seg: 6, ao: 0.1, noGround: true });
    b.sphere(0.13, x, y + 1.0, z + sz * 1.05, SNOW, { sy: 0.5, seg: 5, ao: 0, noGround: true });
  }
  // a lantern at the end
  b.cyl(0.05, 0.05, 1.6, x1 - 0.2, y + 0.9, z + 1.0, PAL.iron, { seg: 5, ao: 0, noGround: true });
  g.sphere(0.14, x1 - 0.2, y + 1.78, z + 1.0, 0xffe3a0, { seg: 6 });
}

/** A rowing boat, hauled up or frozen in: a lofted hull with benches, oars and a drift of snow. */
function rowBoat(b: GeoBuilder, x: number, y: number, z: number, ry: number, color: number): void {
  const hull = shell(
    stations(-1.7, 1.7, 10, [[-1.7, 0.1], [-1.2, 0.5], [0, 0.72], [1.2, 0.55], [1.7, 0.3]], [[-1.7, 0.75], [-0.4, 0.5], [1.7, 0.62]], [[-1.7, 0.35], [-0.5, 0.0], [1.7, 0.2]]),
    { paint: color, trim: 0x39414f, low: 0.2 },
    { crown: -0.2, trimEdge: true },
  );
  hull.rotateY(ry);
  hull.translate(x, y, z);
  b.addPrebuilt(hull);
  const c = Math.cos(ry);
  const sn = Math.sin(ry);
  const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * sn, z - dx * sn + dz * c];
  for (const k of [-0.6, 0.5]) {
    const [bx, bz] = at(0, k);
    b.box(0.5 * Math.abs(sn) + 1.1 * Math.abs(c), 0.06, 0.5 * Math.abs(c) + 1.1 * Math.abs(sn), bx, y + 0.45, bz, 0x9a6a44, { ao: 0.1, noGround: true });
  }
  const [sx, sz] = at(0, 0);
  b.sphere(0.9, sx, y + 0.55, sz, SNOW, { sx: 1.1, sy: 0.3, sz: 1.5, seg: 7, ao: 0, noGround: true });
  const [ox, oz] = at(0.7, -0.4);
  b.limb(0.035, { x: ox, y: y + 0.6, z: oz }, { x: ox + 1.2 * c, y: y + 0.2, z: oz - 1.2 * sn }, 0xb58a5a, { ao: 0, noGround: true });
}

/** The right-hand side of a road along the docks (mirrored for the left). */
export function buildHarborSide(seed: number): SideGeo {
  const rng = new Rng(seed * 7919 + 397);
  const b = new GeoBuilder();
  const g = b.g;
  const d = new GeoBuilder();
  const w = new GeoBuilder();
  w.uvScale = 1 / WALL_TILE;
  const pl = new GeoBuilder();
  const placed: Placement[] = [];
  curbSide(b, g, rng);
  // The quay: a wide slab with a snowy top, bollards and rubber bumpers along its edge
  const x0 = LAYOUT.sidewalkOut;
  const x1 = 25;
  b.box(x1 - x0, 0.6, L, (x0 + x1) / 2, 0.3, -L / 2, 0x8d95a8, { ao: 0.2, noGround: true });
  b.box(x1 - x0 - 0.3, 0.1, L, (x0 + x1) / 2, 0.64, -L / 2, SNOW, flat);
  for (let z = -2; z > -L; z -= 8) {
    b.cyl(0.22, 0.28, 0.6, x1 - 0.6, 0.9, z, 0x39414f, { seg: 7, ao: 0.1, noGround: true });
    b.box(0.3, 0.4, 0.5, x1 + 0.1, 0.35, z - 2.5, 0x2a2d36, flat);
  }
  // Container stacks near the road, a warehouse behind them; sometimes a crane
  const kind = rng.int(0, 2);
  const boxModel = glbModel('prop-container') ? modelSize('prop-container') : undefined;
  let z = -rng.range(1.5, 4);
  while (z > -L + 7) {
    const stack = rng.int(1, 3);
    const len = rng.pick([6, 6, 4.5]);
    for (let k = 0; k < stack; k++) {
      const colour = rng.pick(CONTAINERS);
      if (boxModel) {
        const sc = len / 5.2;
        placed.push({ key: 'prop-container', x: 14 + rng.range(-0.1, 0.1), z: z - len / 2, y: 0.64 + k * boxModel.h * sc, scale: sc, color: tintOf(colour) });
      } else container(b, w, 14 + rng.range(-0.1, 0.1), 0.7 + k * 2.55, z - len / 2, colour, len);
    }
    z -= len + rng.range(0.5, 3);
  }
  if (kind === 0) {
    const hall = glbModel('street-warehouse') && glbModel('street-office');
    if (hall) {
      // a warehouse or the harbour office, its front towards the road
      const key = rng.chance(0.55) ? 'street-warehouse' : 'street-office';
      const sz = modelSize(key) ?? { w: 11, d: 8, h: 6 };
      const sc = rng.range(0.9, 1.1);
      placed.push({ key, x: 15.9 + (sz.d * sc) / 2, z: -rng.range(10, L - 10), y: 0.6, scale: sc, facade: true });
    } else warehouse(b, g, w, rng, 21, -rng.range(10, L - 10), rng.range(12, 18));
  } else if (kind === 1) {
    if (glbModel('prop-crane')) placed.push({ key: 'prop-crane', x: 19.5, z: -L / 2 + rng.range(-6, 6), y: 0.6 });
    else b.place(18.5, 0.6, -L / 2 + rng.range(-6, 6), 0, 1, () => gantryCrane(b, g, 0, 0));
  }
  else {
    // a Christmas tree on the quay and a pile of presents for the ships
    b.place(18, 0.6, -rng.range(8, L - 8), 0, 1.7, () => pineTree(b, g, 1, true, rng.next()));
    for (let i = 0; i < 3; i++) giftBox(b, 16.5 + rng.range(-1, 1), -rng.range(4, L - 4), rng.range(0.7, 1.1), rng.pick([PAL.red, 0x2f8fd0, 0xf0a030]), PAL.frame);
  }
  // Out on the water: a ship or a few ice floes and buoys
  if (rng.chance(0.65)) {
    if (glbModel('prop-ship')) placed.push({ key: 'prop-ship', x: rng.range(33, 38), z: -L / 2 + rng.range(-8, 8), y: -0.2, yaw: rng.chance(0.5) ? 0 : Math.PI });
    else ship(b, g, w, rng, rng.range(33, 38), -L / 2 + rng.range(-8, 8));
  }
  else {
    // no ship: a jetty with a rowing boat tied up beside it
    const jz = -rng.range(8, L - 8);
    jetty(b, g, 25, 38, jz, 0.55);
    const by = Math.PI / 2 + rng.range(-0.15, 0.15);
    if (glbModel('prop-boat')) placed.push({ key: 'prop-boat', x: 31, z: jz + 2.8, y: 0, yaw: by });
    else rowBoat(b, 31, 0.0, jz + 2.8, by, rng.pick([0x2c5f8e, 0x9b3a2e, 0x2f6b4a]));
  }
  // lamp light on the quay at night
  for (const lz of [-6, -26]) pl.pool(x0 + 1.2, lz, 3.4, 4, 0xffe3a0, 0.26);
  for (let i = 0; i < 5; i++) {
    b.cyl(rng.range(1, 2.2), rng.range(1, 2.2), 0.14, rng.range(27, 55), 0.12, -rng.range(1, L - 1), 0xeaf6ff, { seg: 8, ...flat });
  }
  for (let i = 0; i < 2; i++) {
    const bx = rng.range(27, 44);
    const bz = -rng.range(3, L - 3);
    b.sphere(0.45, bx, 0.3, bz, rng.pick([PAL.red, 0xffc533]), { seg: 7, sy: 1.1, ao: 0.1, noGround: true });
    g.sphere(0.1, bx, 0.95, bz, 0xffe06a, { seg: 5 });
  }
  b.sphere(22, 66, -6, -rng.range(8, L - 8), SNOW, { sy: 0.5, sx: 1.1, seg: 9, ao: 0.1, noGround: true });
  // oil drums and pallets by the containers
  for (let i = 0; i < 3; i++) {
    const dz = -rng.range(3, L - 3);
    for (let k = 0; k < 3; k++) b.cyl(0.3, 0.3, 0.9, 11.4 + (k % 2) * 0.62, 0.6 + 0.45, dz + k * 0.5, [0xb5483f, 0x2f6b8e, 0x3a4050][(i + k) % 3], { seg: 8, ao: 0.15, noGround: true });
    b.box(0.5, 0.06, 0.5, 11.7, 1.55, dz + 0.5, SNOW, flat);
  }
  return { std: b.build(), glow: g.build(), decal: d.build(), wall: w.build(), pool: pl.build(), placed };
}

// ---------------------------------------------------------------------------
// The mountain tunnel
// ---------------------------------------------------------------------------

export type TunnelPiece = 'in' | 'mid' | 'out';

const TILE = 0xaab7cc;
const TILE_DARK = 0x56719e;
const CONCRETE = 0x8e99ad;

/** The mountain the tunnel goes through: a smooth bell, 9.5 m high and 48 m wide. */
const MOUNT_H = 9.5;
const MOUNT_W = 24;
const mountY = (x: number): number => MOUNT_H * Math.pow(Math.cos((Math.PI * Math.min(Math.abs(x), MOUNT_W)) / (2 * MOUNT_W)), 2);

/**
 * The mountain over a stretch of tunnel, from z0 down to z1 (z0 > z1). It is a solid with the tunnel's own shape cut out
 * of it, so it never reaches into the road: seen from outside it is a rock face with the portal in it, seen from the
 * road it is not there at all. (A plain ellipsoid pushed its front face into the road, a flat blue wall in the way of
 * the rider every 40 m.)
 */
function mountain(b: GeoBuilder, z0: number, z1: number, half: number, roof: number): void {
  const rock = new THREE.Shape();
  rock.moveTo(-MOUNT_W, 0);
  const N = 16;
  for (let k = 1; k <= N; k++) {
    const x = -MOUNT_W + (2 * MOUNT_W * k) / N;
    rock.lineTo(x, mountY(x));
  }
  // back along the ground, around the opening for the road, and out to the start
  rock.lineTo(half, 0);
  rock.lineTo(half, roof);
  rock.lineTo(-half, roof);
  rock.lineTo(-half, 0);
  rock.closePath();
  const depth = z0 - z1;
  b.add(new THREE.ExtrudeGeometry(rock, { depth, bevelEnabled: false, curveSegments: 1 }), 0x8a9bb8, 0, 0, z1, { ao: 0.12, noGround: true });

  // A blanket of snow on the crest and down the slopes; never inside the opening.
  const snow = new THREE.Shape();
  const xs: number[] = [];
  for (let x = -20; x <= 20.001; x += 2.5) xs.push(x);
  snow.moveTo(xs[0], mountY(xs[0]) + 0.14);
  for (const x of xs) snow.lineTo(x, mountY(x) + 0.14);
  for (let i = xs.length - 1; i >= 0; i--) {
    const x = xs[i];
    const low = Math.abs(x) < half ? Math.max(mountY(x) - 0.9, roof + 0.05) : Math.max(mountY(x) - 0.9, 0);
    snow.lineTo(x, low);
  }
  snow.closePath();
  b.add(new THREE.ExtrudeGeometry(snow, { depth, bevelEnabled: false, curveSegments: 1 }), SNOW, 0, 0, z1, { ao: 0.05, noGround: true });
}

/** A whole cross-section (both walls and the ceiling) of the tunnel for one chunk: not mirrored. */
export function buildTunnel(piece: TunnelPiece, seed: number): SideGeo {
  const rng = new Rng(seed * 104729 + 17);
  const b = new GeoBuilder();
  const g = b.g;
  const d = new GeoBuilder();
  b.groundAO = 0.12;
  const wallX = 5.4;
  const H = 5.7;
  for (const s of [-1, 1]) {
    b.box(0.9, H, L, s * (wallX + 0.45), H / 2, -L / 2, TILE, { ao: 0.25 });
    // a dark blue band along the foot of the wall, and a pale one just above the lights
    b.box(0.12, 1.3, L, s * (wallX - 0.05), 0.65, -L / 2, TILE_DARK, { ao: 0.1 });
    b.box(0.1, 0.18, L, s * (wallX - 0.04), 4.3, -L / 2, 0xf4ead2, flat);
    // dark ribs every 5 m so the speed reads, wall lamps between them
    for (let z = -5; z >= -L; z -= 5) b.box(0.3, H, 0.55, s * (wallX - 0.12), H / 2, z, TILE_DARK, { ao: 0.1 });
    for (let z = -2.5; z > -L; z -= 5) {
      g.box(0.1, 0.5, 1.0, s * (wallX - 0.1), 3.4, z, 0xffd27a);
      b.box(0.16, 0.7, 0.14, s * (wallX - 0.08), 1.4, z - 1.2, 0xffc533, flat);
    }
  }
  // Ceiling slab with rows of long ceiling lights
  b.box(2 * wallX + 2.6, 0.9, L, 0, H + 0.45, -L / 2, CONCRETE, { ao: 0.2, noGround: true });
  const pools = new GeoBuilder();
  for (let z = -2; z > -L; z -= 5) {
    // each row of ceiling lights drops a pool of light on the road under it
    for (const x of [-4.3, 0, 4.3]) {
      g.box(0.5, 0.12, 2.2, x, H - 0.1, z, 0xfff0c8);
      pools.pool(x, z, 2.1, 3.0, 0xfff0c8, 0.26);
    }
    b.box(2 * wallX, 0.18, 0.5, 0, H - 0.05, z - 1.6, 0x3a4458, flat);
  }
  // Christmas garland along the ceiling edge
  for (const s of [-1, 1]) {
    for (let z = -1; z > -L; z -= 2) g.gem(0.08, s * (wallX - 0.3), H - 0.5, z, PAL.lights[Math.floor(rng.next() * 5)]);
  }
  // The mountain on top of it all (seen from outside, on the approach): rock with a cap of snow and a few pines. It is
  // cut away where the road runs, and starts behind the portal frame at the mouth and ends before it at the exit.
  mountain(b, piece === 'in' ? -1.0 : 0, piece === 'out' ? -L + 1.0 : -L, wallX + 2.3, H + 0.9);
  if (piece !== 'mid') {
    for (let i = 0; i < 4; i++) {
      const sx = i % 2 ? 1 : -1;
      const px = sx * rng.range(9, 17);
      b.place(px, mountY(px) - 0.15, -rng.range(piece === 'in' ? 6 : 20, piece === 'in' ? 20 : 34), 0, rng.range(0.9, 1.3), () => pineTree(b, g, 1, i === 0, rng.next()));
    }
  }
  // Portals: a heavy frame with a wreath and a lit sign
  const portal = (z: number, face: 1 | -1): void => {
    for (const s of [-1, 1]) b.box(1.6, H + 1.6, 1.5, s * (wallX + 0.9), (H + 1.6) / 2, z, CONCRETE, { ao: 0.25 });
    b.box(2 * wallX + 4.2, 1.7, 1.5, 0, H + 0.85, z, CONCRETE, { ao: 0.2, noGround: true });
    b.box(2 * wallX + 4.4, 0.35, 1.7, 0, H + 1.8, z, SNOW, flat);
    b.box(6.4, 1.0, 0.25, 0, H + 0.85, z + face * 0.85, 0x1f3a6e, flat);
    g.box(5.6, 0.6, 0.12, 0, H + 0.85, z + face * 1.0, 0xfff0c8);
    // wreath over the opening
    b.torus(1.0, 0.28, 0, H - 0.9, z + face * 0.8, PAL.green, { ao: 0, noGround: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.gem(0.1, Math.cos(a) * 1.0, H - 0.9 + Math.sin(a) * 1.0, z + face * 1.05, PAL.lights[i % PAL.lights.length]);
    }
    b.sphere(0.3, 0, H - 1.9, z + face * 0.95, PAL.red, { ao: 0, seg: 6, noGround: true });
  };
  if (piece === 'in') portal(-0.8, 1);
  if (piece === 'out') portal(-L + 0.8, -1);
  return { std: b.build(), glow: g.build(), decal: d.build(), pool: pools.build() };
}

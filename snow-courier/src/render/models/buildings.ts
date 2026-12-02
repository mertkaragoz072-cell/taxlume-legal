import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';
import { LAYOUT } from '../layout';
import { Rng } from '../../core/rng';
import { garland, lightString, pineTree, giftBox, fence } from './props';

const SNOW = PAL.snow;
const ICE = PAL.ice;

export interface Builders {
  b: GeoBuilder; // lit
  g: GeoBuilder; // glowing
  w: GeoBuilder; // walls: drawn with a brick / clapboard texture
  p: GeoBuilder; // pools of light on the ground (at night)
}

function icicles(b: GeoBuilder, x: number, y: number, z0: number, z1: number, rng: Rng): void {
  const n = Math.max(3, Math.round(Math.abs(z1 - z0) / 0.55));
  for (let i = 0; i < n; i++) {
    const z = z0 + ((z1 - z0) * (i + 0.5)) / n;
    const h = rng.range(0.22, 0.55);
    b.cone(0.05, h, x, y - h / 2, z, ICE, { rx: Math.PI, seg: 5, ao: 0, noGround: true });
  }
}

const STONE = 0x9aa0ae;
const TRIM = 0xf1ead8;
const CURTAINS = [0xd9433a, 0xf0d9a0, 0x7a9ac0, 0xe8a0b4, 0xcfd6a8];

interface Sash {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  trim?: number;
  glass: number;
  lit: boolean;
  /** Glows warm at night (the glow channel's "window" alpha). */
  night: boolean;
  lintel?: boolean;
  curtain?: number;
}

/**
 * A sash window on a wall facing the street (-x): a frame, the glass (a lamp-lit pane with curtains drawn half way, or a
 * dark one that glows at night), glazing bars, a stone sill with snow on it, optionally a lintel above.
 */
function sash(B: Pick<Builders, 'b' | 'g'>, o: Sash): void {
  const { b, g } = B;
  const { x, y, z, w, h } = o;
  const trim = o.trim ?? TRIM;
  const flat = { ao: 0, noGround: true } as const;
  b.box(0.14, h + 0.24, w + 0.24, x - 0.05, y, z, trim, { ao: 0.08, noGround: true });
  if (o.lit) {
    g.box(0.06, h, w, x - 0.11, y, z, 0xffe3a0);
    const cur = o.curtain ?? 0xd9433a;
    for (const sz of [-1, 1]) b.box(0.05, h * 0.62, w * 0.3, x - 0.13, y + h * 0.19, z + sz * w * 0.34, cur, flat);
  } else b.box(0.06, h, w, x - 0.11, y, z, o.glass, { ao: 0.15, noGround: true, alpha: o.night ? 0.5 : 1 });
  b.box(0.045, h, 0.05, x - 0.14, y, z, trim, flat);
  b.box(0.045, 0.05, w, x - 0.14, y + h * 0.12, z, trim, flat);
  // the sill: stone, with the snow lying on it (one box, light enough to read as both)
  b.box(0.3, 0.14, w + 0.36, x - 0.12, y - h / 2 - 0.15, z, 0xdde4ee, { ao: 0.1, noGround: true });
  if (o.lintel) b.box(0.2, 0.16, w + 0.44, x - 0.07, y + h / 2 + 0.2, z, STONE, flat);
}

function wreath(b: GeoBuilder, x: number, y: number, z: number, r = 0.3): void {
  b.torus(r, r * 0.3, x, y, z, PAL.green, { ry: Math.PI / 2, ao: 0, noGround: true });
  b.sphere(r * 0.28, x - 0.02, y - r, z - r * 0.3, PAL.red, { ao: 0, seg: 6, noGround: true });
  b.sphere(r * 0.28, x - 0.02, y - r, z + r * 0.3, PAL.red, { ao: 0, seg: 6, noGround: true });
  b.rbox(0.05, 0.12, 0.14, 0.02, x - 0.04, y - r, z, PAL.red, { ao: 0, noGround: true });
}

// ---------------------------------------------------------------------------
// Village house
// ---------------------------------------------------------------------------

const VILLAGE_WALLS = [0xe9dcc0, 0xe2c68a, 0xb4574a, 0x7e98bd, 0x9fb59a, 0xd39a6e, 0xf1ede4, 0xd8ad55];
const VILLAGE_ROOFS = [0x7a3a2f, 0x4a5873, 0x5c4338, 0x3d5f58, 0x55555f];
const DOORS = [0xb23a30, 0x2f6fb5, 0x2f8f6a, 0x5a3b2c, 0xd9a030];

/** The front door with its frame, panels and glass transom, two steps and a little canopy. */
function frontDoor(B: Builders, x: number, z: number, color: number, roof: number): void {
  const { b, g } = B;
  const flat = { ao: 0, noGround: true } as const;
  b.box(0.2, 2.4, 1.3, x - 0.06, 1.2, z, TRIM, { ao: 0.1 });
  b.box(0.12, 2.05, 1.02, x - 0.14, 1.04, z, color, { ao: 0.1 });
  for (const dz of [-0.25, 0.25]) for (const y of [0.62, 1.42]) b.box(0.04, y > 1 ? 0.62 : 0.5, 0.36, x - 0.2, y, z + dz, new THREE.Color(color).multiplyScalar(1.22), flat);
  g.box(0.06, 0.3, 0.9, x - 0.15, 2.22, z, 0xffe3a0);
  b.sphere(0.045, x - 0.22, 1.05, z + 0.38, 0xd9b45a, { ao: 0, seg: 6, noGround: true });
  // steps and a canopy on two posts
  b.box(0.7, 0.16, 1.7, x - 0.5, 0.08, z, 0xaeb4c6, { ao: 0 });
  b.box(0.45, 0.16, 1.5, x - 0.85, 0.08, z, 0xaeb4c6, { ao: 0 });
  b.box(0.66, 0.05, 1.66, x - 0.5, 0.18, z, SNOW, flat);
  b.box(1.3, 0.1, 2.0, x - 0.72, 2.78, z, roof, { rz: 0.22, ao: 0.1, noGround: true });
  b.box(1.36, 0.1, 2.06, x - 0.72, 2.9, z, SNOW, { rz: 0.22, ao: 0, noGround: true });
  for (const sz of [-0.85, 0.85]) b.box(0.1, 2.6, 0.1, x - 1.25, 1.3, z + sz, TRIM, { ao: 0.1 });
  g.sphere(0.1, x - 0.2, 2.5, z + 0.85, 0xffe6a0, { seg: 6 });
}

function villageChimney(b: Builders['b'], x: number, y: number, z: number): void {
  const flat = { ao: 0, noGround: true } as const;
  b.box(0.95, 2.4, 0.95, x, y, z, 0xa65a45, { ao: 0.2, noGround: true });
  b.box(1.1, 0.2, 1.1, x, y + 1.3, z, 0xcfc6bb, flat);
  b.box(1.0, 0.16, 1.0, x, y + 1.46, z, SNOW, flat);
  b.cyl(0.18, 0.2, 0.3, x, y + 1.7, z, 0x6b5448, { seg: 6, ao: 0, noGround: true });
  // a curl of smoke
  for (let i = 0; i < 3; i++) b.sphere(0.16 + i * 0.07, x + i * 0.22, y + 2.15 + i * 0.4, z + i * 0.1, 0xe6ecf4, { ao: 0, seg: 6, noGround: true });
}

export function villageHouse(B: Builders, rng: Rng, zc: number, len: number): { height: number } {
  const { b, g, w } = B;
  const F = LAYOUT.facade + rng.range(0.6, 2.2); // facade x
  const depth = rng.range(6.5, 8);
  const wallH = rng.range(4.0, 4.8);
  const wall = rng.pick(VILLAGE_WALLS);
  const roof = rng.pick(VILLAGE_ROOFS);
  const roofH = rng.range(2.2, 3.0);
  const flat = { ao: 0, noGround: true } as const;

  // Clapboard walls on a stone foundation, white corner boards
  w.box(depth, wallH, len, F + depth / 2, wallH / 2, zc, wall, { ao: 0.28 });
  b.box(depth + 0.12, 0.75, len + 0.12, F + depth / 2, 0.375, zc, 0x8a90a0, { ao: 0.1 });
  b.box(depth + 0.16, 0.12, len + 0.16, F + depth / 2, 0.78, zc, 0xaeb4c6, flat);
  for (const sz of [-1, 1]) b.box(0.14, wallH - 0.7, 0.2, F - 0.05, 0.75 + (wallH - 0.7) / 2, zc + sz * (len / 2 - 0.05), TRIM, { ao: 0.1, noGround: true });

  // Roof: shingles with the snow lying a little back from the eaves, and a fascia board
  const roofW = depth + 1.6;
  const cx0 = F + depth / 2 - 0.2;
  const eaveX = cx0 - roofW / 2;
  const y0 = wallH - 0.05;
  const slope = roofH / (roofW / 2);
  b.gable(roofW, roofH, len + 1.0, cx0, y0, zc, roof, { ao: 0.1, noGround: true });
  b.gable(roofW - 1.1, roofH * (1 - 1.1 / roofW), len + 0.9, cx0, y0 + slope * 0.55 + 0.16, zc, SNOW, { ao: 0.2, noGround: true });
  b.box(0.16, 0.2, len + 1.05, eaveX, y0 - 0.02, zc, TRIM, { ao: 0.1, noGround: true });
  b.box(0.28, 0.16, len + 0.9, eaveX + 0.4, y0 + slope * 0.4 + 0.12, zc, SNOW, flat); // the snow's rounded edge
  for (let i = 1; i <= 3; i++) {
    const t = (i / 4) * 0.55;
    b.box(0.07, 0.05, len + 1.02, eaveX + t * 1.0 + 0.2, y0 + slope * (t + 0.2) + 0.03, zc, new THREE.Color(roof).multiplyScalar(0.78), { rz: Math.atan(slope), ao: 0, noGround: true });
  }
  icicles(b, eaveX - 0.02, y0 - 0.1, zc - len / 2 - 0.3, zc + len / 2 + 0.3, rng);
  // A dormer on the street side of the roof
  if (len > 9.5 && rng.chance(0.8)) {
    const dz = zc + rng.range(-len * 0.22, len * 0.22);
    const dx = F + 1.5;
    const ry = y0 + slope * (dx - eaveX);
    w.box(1.3, 1.5, 1.7, dx + 0.65, ry + 0.55, dz, wall, { ao: 0.2, noGround: true });
    b.gable(2.0, 0.85, 1.5, dx + 0.75, ry + 1.3, dz, roof, { ry: Math.PI / 2, ao: 0.1, noGround: true });
    b.gable(2.2, 0.9, 1.7, dx + 0.75, ry + 1.45, dz, SNOW, { ry: Math.PI / 2, ao: 0.1, noGround: true });
    sash(B, { x: dx, y: ry + 0.6, z: dz, w: 0.75, h: 0.95, glass: PAL.glass, lit: rng.chance(0.4), night: rng.chance(0.7), curtain: rng.pick(CURTAINS) });
  }
  villageChimney(b, F + depth * 0.66, wallH + roofH * 0.5 + 0.3, zc + rng.range(-len / 4, len / 4));

  // Door with a wreath, a canopy and a shovelled path to the pavement
  const dz = zc + rng.range(-len * 0.18, len * 0.18);
  frontDoor(B, F, dz, rng.pick(DOORS), roof);
  wreath(b, F - 0.24, 1.75, dz, 0.28);
  b.box(F - 0.6 - 11.0, 0.03, 1.3, (11.0 + F - 0.6) / 2, 0.016, dz, 0xd3deee, flat);

  // Tall sash windows with louvred shutters either side of the door
  const wz = [dz - 3, dz + 3].filter((z) => z > zc - len / 2 + 1.2 && z < zc + len / 2 - 1.2);
  const shutter = new THREE.Color(wall === 0xf4dfb2 ? 0x6db7b0 : 0x4f6e55);
  for (const z of wz) {
    sash(B, { x: F - 0.02, y: 2.55, z, w: 0.95, h: 1.55, glass: PAL.glass, lit: rng.chance(0.38), night: rng.chance(0.7), curtain: rng.pick(CURTAINS) });
    for (const sz of [-1, 1]) {
      b.box(0.1, 1.7, 0.4, F - 0.1, 2.55, z + sz * 0.82, shutter, { ao: 0.1, noGround: true });
      b.box(0.04, 1.4, 0.26, F - 0.16, 2.55, z + sz * 0.82, shutter.clone().multiplyScalar(0.8), flat);
    }
  }
  // Lights along the eave
  lightString(g, b, { x: eaveX - 0.1, y: wallH + 0.0, z: zc - len / 2 }, { x: eaveX - 0.1, y: wallH + 0.0, z: zc + len / 2 }, 0.3, rng.int(0, 4));
  // Yard: fence, tree, presents, a bush, sometimes a snowman
  const fenceX = LAYOUT.sidewalkOut + 0.5;
  b.place(fenceX, 0, zc, 0, 1, () => fence(b, len + 1));
  if (rng.chance(0.75)) {
    const tz = zc + rng.range(-len * 0.3, len * 0.3);
    b.place(F - 3.3, 0, tz, 0, rng.range(0.85, 1.1), () => pineTree(b, g, 1, true, rng.next()));
    giftBox(b, F - 2.3, tz + 0.5, 0.5, PAL.red);
    giftBox(b, F - 2.5, tz - 0.4, 0.4, 0x2f8fd0, PAL.frame);
  } else if (rng.chance(0.5)) {
    const sz = zc + rng.range(-len * 0.3, len * 0.3);
    const sx = F - 2.2;
    b.sphere(0.5, sx, 0.4, sz, SNOW, { ao: 0.1, noGround: true, seg: 8 });
    b.sphere(0.38, sx, 1.1, sz, SNOW, { ao: 0.1, noGround: true, seg: 8 });
    b.sphere(0.27, sx, 1.65, sz, SNOW, { ao: 0.1, noGround: true, seg: 8 });
    b.cone(0.05, 0.3, sx - 0.3, 1.65, sz, 0xf28a30, { rz: Math.PI / 2, seg: 5, ao: 0, noGround: true });
    b.cyl(0.2, 0.2, 0.26, sx, 1.95, sz, 0x2a2f3a, { seg: 8, ao: 0, noGround: true });
  }
  for (let i = 0; i < 3; i++) {
    b.sphere(rng.range(0.4, 0.8), F - rng.range(1, 3), 0, zc + rng.range(-len / 2, len / 2), SNOW, { sy: 0.45, seg: 7, ao: 0.1, noGround: true });
  }
  return { height: wallH + roofH };
}

// ---------------------------------------------------------------------------
// Downtown buildings
// ---------------------------------------------------------------------------

const CITY_BRICK = [0xb4553e, 0x9a4535, 0xc0703f, 0x8a4a3a, 0xa9654c, 0xcda982, 0x8c7b6e];
const CITY_PLASTER = [0xd9c9a6, 0x7c8ea5, 0x7a9486, 0xe0d2b4, 0xb08a68];
const SHOP_TRIM = [0x2f3a4a, 0x5a3b2c, 0x2f6f5a, 0x7a2f3a, 0x39414f];
const SIGNS = [0x1f4a3a, 0x20314f, 0x6a2430, 0x3a2f4f, 0x2a2f3a];

/** A balcony: a stone slab with a railing of posts and a top rail. */
function balcony(b: Builders['b'], x: number, y: number, z: number, w: number): void {
  const flat = { ao: 0, noGround: true } as const;
  b.box(0.9, 0.12, w, x - 0.45, y, z, STONE, { ao: 0.1, noGround: true });
  b.box(0.06, 0.07, w, x - 0.9, y + 0.98, z, PAL.iron, flat);
  b.box(0.06, 0.06, w, x - 0.9, y + 0.16, z, PAL.iron, flat);
  for (let i = 0; i <= 4; i++) b.box(0.05, 0.9, 0.05, x - 0.9, y + 0.55, z - w / 2 + 0.03 + (i * (w - 0.06)) / 4, PAL.iron, flat);
  for (const s of [-1, 1]) b.box(0.9, 0.06, 0.06, x - 0.45, y + 0.98, z + s * (w / 2 - 0.03), PAL.iron, flat);
  b.box(0.8, 0.05, w - 0.1, x - 0.45, y + 0.09, z, SNOW, flat);
}

export function cityBuilding(B: Builders, rng: Rng, zc: number, len: number): { height: number } {
  const { b, g, w } = B;
  const F = LAYOUT.facade;
  const depth = rng.range(8, 11);
  const floors = rng.int(3, 7);
  const groundH = 3.6;
  const floorH = 2.8;
  const H = groundH + floors * floorH;
  const brick = rng.chance(0.72);
  const wall = brick ? rng.pick(CITY_BRICK) : rng.pick(CITY_PLASTER);
  const glass = rng.pick([0x3f6f8c, 0x2f5f82, 0x4b7c9a]);
  const flat = { ao: 0, noGround: true } as const;
  const lintel = brick;

  (brick ? w : b).box(depth, H, len, F + depth / 2, H / 2, zc, wall, { ao: 0.3 });
  // Stone base, storefront band
  b.box(0.2, 1.0, len + 0.04, F - 0.09, 0.5, zc, 0x8f95a3, { ao: 0.1, noGround: true });
  b.box(0.26, 0.12, len + 0.1, F - 0.1, 1.04, zc, 0xaeb4c6, flat);
  // Shop windows with a grid of glazing bars, a door, and a sign over them
  const doorZ = zc + rng.range(-len * 0.25, len * 0.25);
  const ww = Math.min(3.4, len * 0.34);
  const shopWindows = [-1, 1].map((s) => zc + s * (len * 0.32)).filter((z) => Math.abs(z - doorZ) > 2.2);
  const shopTrim = rng.pick(SHOP_TRIM);
  for (const z of shopWindows) {
    b.box(0.2, 2.3, ww + 0.3, F - 0.08, 1.2 + 0.55, z, shopTrim, flat);
    const warm = rng.chance(0.7);
    g.box(0.07, 2.0, ww, F - 0.16, 1.2 + 0.55, z, warm ? 0xffe0a0 : 0xbfe4ff);
    B.p.pool(F - 1.6, z, 1.9, ww * 0.8 + 0.6, warm ? 0xffd890 : 0xa8d8ff, 0.3);
    for (const f of [-1 / 6, 1 / 6]) b.box(0.07, 2.0, 0.07, F - 0.2, 1.75, z + ww * f * 3 * 0.5, shopTrim, flat);
    b.box(0.07, 0.07, ww, F - 0.2, 2.3, z, shopTrim, flat);
  }
  b.box(0.18, 2.55, 1.5, F - 0.08, 1.38, doorZ, shopTrim, { ao: 0.1 });
  g.box(0.06, 2.2, 1.05, F - 0.17, 1.28, doorZ, 0xffe0a0);
  B.p.pool(F - 1.2, doorZ, 1.5, 1.6, 0xffd890, 0.26);
  b.box(0.07, 2.2, 0.06, F - 0.2, 1.28, doorZ, shopTrim, flat);
  b.box(0.08, 0.06, 0.06, F - 0.22, 1.1, doorZ + 0.45, 0xd9b45a, flat);
  // The sign board with a glowing edge, above the shop windows
  const sign = rng.pick(SIGNS);
  const signW = len * 0.78;
  b.box(0.22, 0.62, signW, F - 0.1, groundH - 0.3, zc, sign, { ao: 0.1, noGround: true });
  g.box(0.04, 0.06, signW - 0.1, F - 0.23, groundH - 0.05, zc, 0xffd77a);
  g.box(0.04, 0.06, signW - 0.1, F - 0.23, groundH - 0.55, zc, 0xffd77a);
  // Striped awnings with snow on top
  const awn = rng.pick(PAL.awnings);
  const awnW = Math.min(4.2, len - 1);
  const stripes = Math.max(4, Math.round(awnW / 0.55));
  const sz = awnW / stripes;
  const awnZ = shopWindows.length ? shopWindows[0] : doorZ;
  for (let i = 0; i < stripes; i++) {
    b.box(1.4, 0.09, sz + 0.01, F - 0.85, 2.85, awnZ - awnW / 2 + sz * (i + 0.5), i % 2 ? 0xfbfdff : awn, { rz: 0.32, ao: 0.1, noGround: true });
  }
  b.box(1.4, 0.1, awnW, F - 0.85, 2.96, awnZ, SNOW, { rz: 0.32, ao: 0, noGround: true });

  // Upper floors: pilasters between the bays, a belt course at every floor, sash windows with stone lintels
  const cols = Math.max(2, Math.floor(len / 2.4));
  const colW = len / cols;
  const trim = brick ? 0xd9cdb8 : TRIM;
  for (let c = 0; c <= cols; c++) {
    const z = zc - len / 2 + colW * c;
    b.box(0.2, H - groundH, c === 0 || c === cols ? 0.34 : 0.26, F - 0.08, groundH + (H - groundH) / 2, z, trim, { ao: 0.15, noGround: true });
  }
  for (let f = 0; f <= floors; f++) b.box(0.16, 0.16, len, F - 0.08, groundH + floorH * f, zc, trim, { ao: 0.1, noGround: true });
  let balconies = floors >= 3 && rng.chance(0.4) ? 2 : 0;
  for (let f = 0; f < floors; f++) {
    const y = groundH + floorH * (f + 0.5) + 0.1;
    for (let c = 0; c < cols; c++) {
      const z = zc - len / 2 + colW * (c + 0.5);
      sash(B, { x: F - 0.02, y, z, w: Math.min(1.05, colW * 0.5), h: 1.6, trim, glass, lit: rng.chance(0.2), night: rng.chance(0.62), lintel, curtain: rng.pick(CURTAINS) });
      if (f === 0 && rng.chance(0.3)) wreath(b, F - 0.2, y + 0.1, z, 0.27);
      if (balconies > 0 && f >= 1 && f < floors && rng.chance(0.16)) {
        balcony(b, F - 0.05, groundH + floorH * f + 0.02, z, Math.min(1.5, colW * 0.8));
        balconies--;
      }
    }
  }
  // Cornice with dentils, parapet and thick snow on the roof
  b.box(0.55, 0.24, len + 0.3, F - 0.28, H + 0.02, zc, trim, { ao: 0.2, noGround: true });
  b.box(0.32, 0.18, len + 0.2, F - 0.17, H - 0.18, zc, trim, { ao: 0.15, noGround: true });
  for (let z = zc - len / 2 + 0.3; z < zc + len / 2 - 0.1; z += 1.3) b.box(0.16, 0.15, 0.3, F - 0.12, H - 0.36, z, trim, flat);
  b.box(depth + 0.1, 0.7, len + 0.2, F + depth / 2, H + 0.45, zc, wall, { ao: 0.2, noGround: true });
  b.box(depth + 0.3, 0.26, len + 0.34, F + depth / 2, H + 0.88, zc, SNOW, { ao: 0.15, noGround: true });
  icicles(b, F - 0.5, H - 0.25, zc - len / 2, zc + len / 2, rng);
  // Roof props
  if (rng.chance(0.5)) {
    const tx = F + depth * 0.6;
    const tz = zc + rng.range(-len / 4, len / 4);
    for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) b.box(0.1, 1.2, 0.1, tx + dx, H + 1.4, tz + dz, PAL.iron, { ao: 0, noGround: true });
    b.cyl(0.9, 0.9, 1.6, tx, H + 2.6, tz, PAL.wood, { seg: 10, noGround: true });
    b.cone(1.0, 0.7, tx, H + 3.75, tz, PAL.woodDark, { seg: 10, noGround: true });
    b.cone(0.75, 0.4, tx, H + 3.8, tz, SNOW, { seg: 10, ao: 0, noGround: true });
  } else {
    // air-conditioning units and a vent stack
    for (const dz of [-1, 1]) {
      b.box(1.1, 0.8, 0.9, F + depth * 0.55, H + 1.25, zc + dz * len * 0.2, 0xaab2c2, { ao: 0.2, noGround: true });
      b.box(1.0, 0.1, 0.8, F + depth * 0.55, H + 1.7, zc + dz * len * 0.2, SNOW, flat);
    }
    b.cyl(0.25, 0.25, 1.6, F + depth * 0.75, H + 1.5, zc, PAL.iron, { seg: 8, ao: 0, noGround: true });
  }
  // Fire escape
  if (floors >= 3 && rng.chance(0.4)) {
    const fz = zc + rng.pick([-1, 1]) * (len * 0.28);
    for (let f = 1; f <= floors; f++) {
      const y = groundH + floorH * f - 0.9;
      b.box(1.1, 0.06, 1.7, F - 0.7, y, fz, PAL.iron, { ao: 0, noGround: true });
      b.box(0.04, 0.5, 1.7, F - 1.22, y + 0.28, fz, PAL.iron, { ao: 0, noGround: true });
      b.limb(0.03, { x: F - 0.9, y: y - floorH + 0.1, z: fz - 0.5 }, { x: F - 0.9, y, z: fz + 0.5 }, PAL.iron, { ao: 0, noGround: true });
    }
  }
  // Christmas decorations across the facade
  if (rng.chance(0.85)) garland(b, g, { x: F - 0.35, y: groundH + 0.45, z: zc - len / 2 + 0.3 }, { x: F - 0.35, y: groundH + 0.45, z: zc + len / 2 - 0.3 }, 0.45);
  if (floors >= 4 && rng.chance(0.6)) {
    lightString(g, b, { x: F - 0.3, y: groundH + floorH * 2.1, z: zc - len / 2 }, { x: F - 0.3, y: groundH + floorH * 2.1, z: zc + len / 2 }, 0.35, rng.int(0, 4));
  }
  return { height: H };
}

/** A far-away tower for the skyline. Cheap: a box with a few window stripes. */
export function skyscraper(B: Pick<Builders, 'b' | 'g'>, rng: Rng, x: number, z: number): void {
  const { b } = B;
  const w = rng.range(7, 12);
  const d = rng.range(7, 12);
  const H = rng.range(26, 54);
  const col = rng.pick([0x5f86b5, 0x6f96c4, 0x7a8fb0, 0x4f78a8, 0x8aa6c8]);
  b.rbox(w, H, d, 0.2, x, H / 2, z, col, { ao: 0.35 });
  const bands = Math.floor(H / 3);
  for (let i = 1; i < bands; i++) {
    b.box(0.1, 1.15, w - 0.8, x - d / 2 - 0.04, i * 3 + 0.2, z, 0x9bd0ea, { ao: 0, noGround: true, alpha: rng.chance(0.7) ? 0.5 : 1 });
  }
  b.rbox(w + 0.3, 0.4, d + 0.3, 0.1, x, H + 0.2, z, PAL.trim, { ao: 0, noGround: true });
  b.rbox(w - 0.2, 0.3, d - 0.2, 0.1, x, H + 0.55, z, SNOW, { ao: 0, noGround: true });
  if (rng.chance(0.5)) b.cyl(0.12, 0.2, 7, x, H + 4, z, PAL.iron, { seg: 5, ao: 0, noGround: true });
}

/** Evergreen backdrop for the village. */
export function pineGroup(B: Pick<Builders, 'b' | 'g'>, rng: Rng, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) {
    B.b.place(x + rng.range(-4, 4), 0, z + rng.range(-5, 5), 0, rng.range(1.1, 1.8), () => pineTree(B.b, B.g, 1, false, rng.next(), 0.5));
  }
}

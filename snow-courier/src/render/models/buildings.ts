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
}

function icicles(b: GeoBuilder, x: number, y: number, z0: number, z1: number, rng: Rng): void {
  const n = Math.max(3, Math.round(Math.abs(z1 - z0) / 0.55));
  for (let i = 0; i < n; i++) {
    const z = z0 + ((z1 - z0) * (i + 0.5)) / n;
    const h = rng.range(0.22, 0.55);
    b.cone(0.05, h, x, y - h / 2, z, ICE, { rx: Math.PI, seg: 5, ao: 0, noGround: true });
  }
}

function windowPane(b: GeoBuilder, g: GeoBuilder, x: number, y: number, z: number, w: number, h: number, lit: boolean, glass: number, nightLit = false): void {
  b.box(0.16, h + 0.2, w + 0.2, x, y, z, PAL.frame, { ao: 0.1, noGround: true });
  if (lit) g.box(0.08, h, w, x - 0.07, y, z, 0xffe3a0);
  else b.box(0.08, h, w, x - 0.07, y, z, glass, { ao: 0.2, noGround: true, alpha: nightLit ? 0.5 : 1 });
  b.box(0.03, h + 0.12, 0.06, x - 0.12, y, z, PAL.frame, { ao: 0, noGround: true });
  b.box(0.03, 0.06, w + 0.1, x - 0.12, y, z, PAL.frame, { ao: 0, noGround: true });
  b.rbox(0.3, 0.1, w + 0.3, 0.04, x - 0.08, y + h / 2 + 0.16, z, SNOW, { ao: 0, noGround: true });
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

export function villageHouse(B: Builders, rng: Rng, zc: number, len: number): { height: number } {
  const { b, g } = B;
  const F = LAYOUT.facade + rng.range(0.6, 2.2); // facade x
  const depth = rng.range(6.5, 8);
  const wallH = rng.range(4.0, 4.8);
  const wall = rng.pick(PAL.houseWalls);
  const roof = rng.pick(PAL.houseRoofs);
  const roofH = rng.range(2.2, 3.0);

  // Walls with a darker plinth
  b.rbox(depth, wallH, len, 0.12, F + depth / 2, wallH / 2, zc, wall, { ao: 0.28 });
  b.rbox(depth + 0.06, 0.7, len + 0.06, 0.05, F + depth / 2, 0.35, zc, 0x8a8aa4, { ao: 0.1 });
  // Roof (ridge along the street) with a thick snow blanket, overhanging eaves
  const roofW = depth + 1.6;
  b.gable(roofW, roofH, len + 1.0, F + depth / 2 - 0.2, wallH - 0.05, zc, roof, { ao: 0.1, noGround: true });
  b.gable(roofW + 0.35, roofH + 0.22, len + 1.3, F + depth / 2 - 0.2, wallH + 0.08, zc, SNOW, { ao: 0.2, noGround: true });
  icicles(b, F - 0.9, wallH + 0.25, zc - len / 2 - 0.4, zc + len / 2 + 0.4, rng);
  // Chimney
  const cz = zc + rng.range(-len / 4, len / 4);
  b.rbox(0.9, 2.2, 0.9, 0.08, F + depth * 0.65, wallH + roofH * 0.55, cz, 0xa05a45, { ao: 0.2, noGround: true });
  b.rbox(1.05, 0.22, 1.05, 0.08, F + depth * 0.65, wallH + roofH * 0.55 + 1.2, cz, SNOW, { ao: 0, noGround: true });

  // Door with wreath and a little porch lamp
  const dz = zc + rng.range(-len * 0.18, len * 0.18);
  b.box(0.18, 2.2, 1.25, F - 0.06, 1.2, dz, PAL.frame, { ao: 0.1 });
  b.box(0.12, 2.0, 1.0, F - 0.12, 1.1, dz, rng.pick([0xb23a30, 0x2f6fb5, 0x2f8f6a]), { ao: 0.12 });
  wreath(b, F - 0.22, 1.7, dz, 0.3);
  b.rbox(0.9, 0.18, 1.6, 0.06, F - 0.5, 0.09, dz, 0xaeb4cc, { ao: 0 });
  b.rbox(0.9, 0.1, 1.6, 0.05, F - 0.5, 0.2, dz, SNOW, { ao: 0, noGround: true });
  g.sphere(0.1, F - 0.2, 2.45, dz + 0.85, 0xffe6a0, { seg: 6 });

  // Windows either side of the door
  const wz = [dz - 3, dz + 3].filter((z) => z > zc - len / 2 + 0.9 && z < zc + len / 2 - 0.9);
  for (const z of wz) {
    windowPane(b, g, F - 0.02, 2.5, z, 1.1, 1.4, rng.chance(0.35), PAL.glass, rng.chance(0.7));
    b.rbox(0.16, 1.6, 0.4, 0.04, F - 0.1, 2.5, z - 0.95, shadeShutter(wall), { ao: 0.1 });
    b.rbox(0.16, 1.6, 0.4, 0.04, F - 0.1, 2.5, z + 0.95, shadeShutter(wall), { ao: 0.1 });
  }
  // Attic window in the roof
  b.gable(1.5, 1.0, 1.4, F - 0.1, wallH + 0.9, zc, wall, { ao: 0.1, noGround: true });
  b.gable(1.75, 1.15, 1.6, F - 0.1, wallH + 1.0, zc, SNOW, { ao: 0.1, noGround: true });
  b.box(0.08, 0.7, 0.7, F - 0.55, wallH + 1.25, zc, PAL.glass, { ao: 0, noGround: true });

  // Lights along the eave, garland on the fence
  lightString(g, b, { x: F - 0.7, y: wallH + 0.15, z: zc - len / 2 }, { x: F - 0.7, y: wallH + 0.15, z: zc + len / 2 }, 0.3, rng.int(0, 4));
  // Yard: fence, tree, presents, snow lumps
  const fenceX = LAYOUT.sidewalkOut + 0.5;
  b.place(fenceX, 0, zc, 0, 1, () => fence(b, len + 1));
  if (rng.chance(0.75)) {
    const tz = zc + rng.range(-len * 0.3, len * 0.3);
    b.place(F - 3.3, 0, tz, 0, rng.range(0.85, 1.1), () => pineTree(b, g, 1, true, rng.next()));
    giftBox(b, F - 2.3, tz + 0.5, 0.5, PAL.red);
    giftBox(b, F - 2.5, tz - 0.4, 0.4, 0x2f8fd0, PAL.frame);
  }
  for (let i = 0; i < 3; i++) {
    b.sphere(rng.range(0.4, 0.8), F - rng.range(1, 3), 0, zc + rng.range(-len / 2, len / 2), SNOW, { sy: 0.45, seg: 7, ao: 0.1, noGround: true });
  }
  return { height: wallH + roofH };
}

const shadeShutter = (wall: number): number => (wall === 0xf4dfb2 ? 0x6db7b0 : 0xe8d9b0);

// ---------------------------------------------------------------------------
// Downtown buildings
// ---------------------------------------------------------------------------

export function cityBuilding(B: Builders, rng: Rng, zc: number, len: number): { height: number } {
  const { b, g } = B;
  const F = LAYOUT.facade;
  const depth = rng.range(8, 11);
  const floors = rng.int(3, 7);
  const groundH = 3.4;
  const floorH = 2.7;
  const H = groundH + floors * floorH;
  const wall = rng.pick(PAL.cityWalls);
  const glass = rng.pick([PAL.glass, PAL.glassDeep, 0x5b9ad0]);

  b.rbox(depth, H, len, 0.1, F + depth / 2, H / 2, zc, wall, { ao: 0.32 });
  // Storefront band + plinth
  b.rbox(depth + 0.04, groundH, len + 0.06, 0.06, F + depth / 2, groundH / 2, zc, PAL.pavementDark, { ao: 0.1, noGround: true });
  b.box(0.1, groundH - 0.1, len - 0.8, F - 0.04, groundH / 2 + 0.05, zc, wall, { ao: 0.0 });
  // Shop windows (warm lit) and a door
  const doorZ = zc + rng.range(-len * 0.25, len * 0.25);
  const shopWindows = [-1, 1].map((s) => zc + s * (len * 0.32)).filter((z) => Math.abs(z - doorZ) > 2.2);
  for (const z of shopWindows) {
    g.box(0.07, 1.9, Math.min(3.4, len * 0.34), F - 0.1, 1.55, z, rng.chance(0.7) ? 0xffe0a0 : 0xbfe4ff);
    b.box(0.14, 2.1, Math.min(3.4, len * 0.34) + 0.2, F - 0.06, 1.55, z, PAL.frame, { ao: 0, noGround: true });
  }
  b.box(0.14, 2.5, 1.5, F - 0.08, 1.35, doorZ, PAL.frame, { ao: 0.1 });
  b.box(0.1, 2.3, 1.2, F - 0.14, 1.25, doorZ, rng.pick([0x2f6fb5, 0xb23a30, 0x2f8f6a]), { ao: 0.1 });
  // Striped awnings with snow on top
  const awn = rng.pick(PAL.awnings);
  const awnW = Math.min(4.2, len - 1);
  const stripes = Math.max(4, Math.round(awnW / 0.55));
  const sz = awnW / stripes;
  const awnZ = shopWindows.length ? shopWindows[0] : doorZ;
  for (let i = 0; i < stripes; i++) {
    b.box(1.5, 0.09, sz + 0.01, F - 0.85, 3.05, awnZ - awnW / 2 + sz * (i + 0.5), i % 2 ? 0xfbfdff : awn, { rz: 0.32, ao: 0.1, noGround: true });
  }
  b.box(1.5, 0.1, awnW, F - 0.85, 3.16, awnZ, SNOW, { rz: 0.32, ao: 0, noGround: true });
  b.rbox(0.16, 0.6, awnW, 0.05, F - 0.06, 3.35, awnZ, wall, { ao: 0, noGround: true });

  // Window grid
  const cols = Math.max(2, Math.floor(len / 2.3));
  const colW = len / cols;
  for (let f = 0; f < floors; f++) {
    const y = groundH + floorH * (f + 0.5) + 0.2;
    for (let c = 0; c < cols; c++) {
      const z = zc - len / 2 + colW * (c + 0.5);
      windowPane(b, g, F - 0.02, y, z, 1.05, 1.35, rng.chance(0.18), glass, rng.chance(0.62));
      if (f === 0 && rng.chance(0.3)) wreath(b, F - 0.2, y + 0.1, z, 0.27);
    }
  }
  // Cornice, parapet, thick snow on the roof
  b.rbox(depth + 0.5, 0.55, len + 0.5, 0.08, F + depth / 2 - 0.1, H + 0.1, zc, PAL.trim, { ao: 0.2, noGround: true });
  b.rbox(depth + 0.2, 0.34, len + 0.2, 0.14, F + depth / 2 - 0.1, H + 0.55, zc, SNOW, { ao: 0.15, noGround: true });
  icicles(b, F - 0.3, H - 0.05, zc - len / 2, zc + len / 2, rng);
  // Roof props
  if (rng.chance(0.5)) {
    const tx = F + depth * 0.6;
    const tz = zc + rng.range(-len / 4, len / 4);
    for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) b.box(0.1, 1.2, 0.1, tx + dx, H + 1.2, tz + dz, PAL.iron, { ao: 0, noGround: true });
    b.cyl(0.9, 0.9, 1.6, tx, H + 2.4, tz, PAL.wood, { seg: 10, noGround: true });
    b.cone(1.0, 0.7, tx, H + 3.55, tz, PAL.woodDark, { seg: 10, noGround: true });
    b.cone(0.75, 0.4, tx, H + 3.6, tz, SNOW, { seg: 10, ao: 0, noGround: true });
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
  if (rng.chance(0.85)) garland(b, g, { x: F - 0.35, y: groundH + 0.55, z: zc - len / 2 + 0.3 }, { x: F - 0.35, y: groundH + 0.55, z: zc + len / 2 - 0.3 }, 0.45);
  if (floors >= 4 && rng.chance(0.6)) {
    lightString(g, b, { x: F - 0.3, y: groundH + floorH * 2.1, z: zc - len / 2 }, { x: F - 0.3, y: groundH + floorH * 2.1, z: zc + len / 2 }, 0.35, rng.int(0, 4));
  }
  return { height: H };
}

/** A far-away tower for the skyline. Cheap: a box with a few window stripes. */
export function skyscraper(B: Builders, rng: Rng, x: number, z: number): void {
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
export function pineGroup(B: Builders, rng: Rng, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) {
    B.b.place(x + rng.range(-4, 4), 0, z + rng.range(-5, 5), 0, rng.range(1.1, 1.8), () => pineTree(B.b, B.g, 1, false, rng.next(), 0.5));
  }
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';
import { LAYOUT } from '../layout';
import { WALL_TILE } from '../textures';
import { Rng } from '../../core/rng';
import { CFG } from '../../core/config';
import { cityBuilding, pineGroup, skyscraper, villageHouse, type Builders } from './buildings';
import { stampCar } from './vehicles';
import { buildHarborSide, buildLakeSide } from './scenery';
import { glbModel, modelSize } from './glb';
import type { Placement } from '../placed';
import { bench, cone, fence, giftBox, hydrant, lampPost, mailbox, newsStand, pineTree, snowPile, trafficLight, trashBin } from './props';

export type Theme = 'village' | 'downtown' | 'lake' | 'harbor';

export interface SideGeo {
  std: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  decal: THREE.BufferGeometry;
  /** Wall surfaces drawn with a brick / clapboard texture (see Environment); absent on sides without buildings. */
  wall?: THREE.BufferGeometry;
  /** Additive pools of light on the ground under lamps and shop windows. */
  pool?: THREE.BufferGeometry;
  /** Tripo models (buildings, parked cars, trees, lamps) standing on this side: drawn instanced by the Environment. */
  placed?: Placement[];
}

const L = LAYOUT.chunk;

/**
 * One side of the street for one 40 m chunk. Built on the +x side; the left side is mirrored at runtime.
 * `kerb`: nothing parked in the parking strip, because a shop or a customer stands there (see StopsView).
 */
export function buildSide(theme: Theme, seed: number, shadows: boolean, kerb = false): SideGeo {
  if (theme === 'lake') return buildLakeSide(seed);
  if (theme === 'harbor') return buildHarborSide(seed);
  const rng = new Rng(seed * 7919 + (theme === 'village' ? 11 : 97));
  const b = new GeoBuilder();
  const g = b.g;
  const d = new GeoBuilder();
  const w = new GeoBuilder();
  w.uvScale = 1 / WALL_TILE;
  const pl = new GeoBuilder();
  const B: Builders = { b, g, w, p: pl };

  // --- Buildings along the block (and the soft shadows they throw across the street) ---
  const placed: Placement[] = [];
  const keys = theme === 'village' ? VILLAGE_MODELS : CITY_MODELS;
  const modelled = keys.every((k) => glbModel(k));
  if (modelled) streetModels(theme, keys, rng, b, d, shadows, placed);
  let z = -rng.range(0, 1.5);
  const minLen = theme === 'village' ? 11 : 8;
  const maxLen = theme === 'village' ? 14 : 13;
  while (!modelled && z > -L + 6) {
    let len = rng.range(minLen, maxLen);
    if (z - len < -L - 2) len = -L - z + rng.range(0, 1.5);
    const zc = z - len / 2;
    if (theme === 'village') {
      const h = villageHouse(B, rng, zc, len);
      if (shadows) shadowFor(d, LAYOUT.facade + 1.5, zc, len, h.height);
    } else {
      const h = cityBuilding(B, rng, zc, len);
      if (shadows) shadowFor(d, LAYOUT.facade, zc, len, h.height);
    }
    z -= len + (theme === 'village' ? rng.range(0.5, 2.5) : rng.range(0, 1.2));
  }

  // --- Backdrop: skyline or forest ---------------------------------------
  if (theme === 'downtown') {
    // Tripo towers (instanced, lit windows at night) when they are loaded, boxes built in code otherwise
    const towers = ['street-sky1', 'street-sky2', 'street-sky3'].filter((k) => glbModel(k));
    const tower = (x: number, z: number): void => {
      if (!towers.length) return skyscraper(B, rng, x, z);
      const key = rng.pick(towers);
      const sc = rng.range(26, 54) / 40;
      placed.push({ key, x: x + ((modelSize(key)?.d ?? 15) * sc) / 2 - 4, z, scale: sc, facade: true });
    };
    tower(rng.range(26, 34), -rng.range(5, L - 5));
    if (rng.chance(0.6)) tower(rng.range(40, 54), -rng.range(5, L - 5));
  } else {
    pineGroup(B, rng, 26, -rng.range(6, L - 6), 4);
    pineGroup(B, rng, 34, -rng.range(6, L - 6), 4);
  }

  // --- Sidewalk furniture --------------------------------------------------
  const curbX = LAYOUT.curbOut + 0.55;
  const lampZ = -rng.range(4, 12);
  const lampModel = !!glbModel('prop-lamp');
  for (const lz of [lampZ, lampZ - 20]) {
    if (lampModel) placed.push({ key: 'prop-lamp', x: curbX, z: lz, facade: true });
    else b.place(curbX, 0, lz, 0, 1, () => lampPost(b, g, -1));
  }
  // the light of the lamps lies on the pavement and the road edge below them (at night)
  for (const lz of [lampZ, lampZ - 20]) pl.pool(curbX - 1.0, lz, 3.6, 3.9, 0xffe3a0, 0.34);
  if (theme === 'downtown') {
    b.place(curbX + 0.3, 0, -rng.range(14, 30), 0, 1, () => trafficLight(b, g, -1, rng.pick(['red', 'red', 'green'] as const)));
  }
  // A few items, spread along the block
  const items: ((x: number, zz: number) => void)[] = [
    (x, zz) => b.place(x, 0, zz, 0, 1, () => mailbox(b, rng.pick([0x3f86dc, 0xd9433a]))),
    (x, zz) => b.place(x, 0, zz, 0, 1, () => trashBin(b, rng.pick([0x2fa3a6, 0x3f86dc, 0x2f8f4e]))),
    (x, zz) => b.place(x, 0, zz, 0, 1, () => hydrant(b)),
    (x, zz) => b.place(x, 0, zz, Math.PI / 2, 1, () => bench(b)),
    (x, zz) => b.place(x, 0, zz, 0, 1, () => newsStand(b)),
    (x, zz) => cone(b, x, zz),
    (x, zz) => b.place(x, 0, zz, 0, 1, () => snowPile(b, 0.7, 0.5)),
    (x, zz) => giftBox(b, x, zz, 0.5, rng.pick([PAL.red, 0x2f8fd0, 0xf0a030]), PAL.frame),
  ];
  const count = theme === 'downtown' ? 5 : 3;
  for (let i = 0; i < count; i++) {
    const zz = -((i + 0.5) * (L / count)) + rng.range(-2.5, 2.5);
    rng.pick(items)(LAYOUT.curbOut + rng.range(0.9, 1.7), zz);
  }
  // Street trees in the downtown, decorated pines in the village
  for (let i = 0; i < (theme === 'downtown' ? 2 : 1); i++) {
    const zz = -rng.range(3, L - 3);
    const tilt = rng.next();
    if (glbModel('prop-tree')) placed.push({ key: 'prop-tree', x: LAYOUT.sidewalkOut - 0.9, z: zz, scale: 0.7 + tilt * 0.12, yaw: tilt * 6 });
    else b.place(LAYOUT.sidewalkOut - 0.9, 0, zz, 0, 0.62, () => pineTree(b, g, 1, true, tilt));
  }

  // --- Parked, snowed-in cars in the parking strip -----------------------
  const slots = Math.floor(L / 6.4);
  for (let i = 0; i < slots; i++) {
    // the draws are made either way, so a kerb variant is the same street minus its parked cars
    const want = rng.chance(theme === 'downtown' ? 0.34 : 0.2);
    if (!want || kerb) continue;
    const zz = -(i + 0.5) * 6.4 - rng.range(-0.4, 0.4);
    const kind = rng.chance(0.6) ? 'sedan' : 'suv';
    const paint = rng.pick(PAL.carBodies);
    const yaw = rng.range(-0.04, 0.04);
    if (glbModel(`car-${kind}`)) placed.push({ key: `car-${kind}`, x: 6.15, z: zz, yaw, color: paint });
    else stampCar(b, g, kind, paint, 6.15, zz, yaw, 1);
  }

  // --- Snow banks along the curb ---------------------------------------
  for (let i = 0; i < 14; i++) {
    const zz = -rng.range(0, L);
    b.sphere(rng.range(0.45, 0.9), LAYOUT.curbOut - 0.1 + rng.range(-0.1, 0.3), 0.0, zz, PAL.snow, { sy: 0.42, sx: 0.9, seg: 7, ao: 0.1, noGround: true });
  }
  return { std: b.build(), glow: g.build(), decal: d.build(), wall: w.build(), pool: pl.build(), placed };
}

const VILLAGE_MODELS = ['street-vil1', 'street-vil2', 'street-vil3'];
const CITY_MODELS = ['street-city1', 'street-city2', 'street-city3'];

/**
 * The buildings of one block made by Tripo, side by side along the chunk: each one a placed model (drawn instanced), with
 * its soft shadow across the street and, in the village, a fence along the pavement and drifts in the yard.
 */
function streetModels(theme: Theme, keys: string[], rng: Rng, b: GeoBuilder, d: GeoBuilder, shadows: boolean, placed: Placement[]): void {
  let z = -rng.range(0, 1.5);
  for (;;) {
    const fits = keys.filter((k) => z - modelSize(k)!.w * 0.92 >= -L);
    if (!fits.length) break;
    const key = rng.pick(fits);
    const size = modelSize(key)!;
    const s = Math.min(rng.range(0.92, 1.08), (z + L) / size.w);
    const len = size.w * s;
    const zc = z - len / 2;
    const F = LAYOUT.facade + (theme === 'village' ? rng.range(0.6, 2.2) : 0.1);
    placed.push({ key, x: F + (size.d * s) / 2, z: zc, scale: s, facade: true });
    if (shadows) shadowFor(d, F, zc, len, size.h * s);
    if (theme === 'village') {
      b.place(LAYOUT.sidewalkOut + 0.5, 0, zc, 0, 1, () => fence(b, len + 1));
      for (let i = 0; i < 3; i++) b.sphere(rng.range(0.4, 0.8), F - rng.range(0.4, 1.6), 0, zc + rng.range(-len / 2, len / 2), PAL.snow, { sy: 0.45, seg: 7, ao: 0.1, noGround: true });
    }
    z -= len + (theme === 'village' ? rng.range(0.8, 2.6) : rng.range(0, 1.0));
  }
}

function shadowFor(d: GeoBuilder, x: number, zc: number, len: number, h: number): void {
  const hh = Math.min(h, 15);
  const dx = LAYOUT.shadowDx * hh;
  const dz = LAYOUT.shadowDz * hh;
  d.decal(
    [
      [x, zc - len / 2],
      [x, zc + len / 2],
      [x + dx, zc + len / 2 + dz],
      [x + dx, zc - len / 2 + dz],
    ],
    0.05,
    0x2c4c9c,
    [0.3, 0.3, 0.0, 0.0],
  );
}

/**
 * Height of the snowfield (m above the flat ground) at lateral position x and chunk position z. Rolling drifts that
 * repeat every chunk length (so the chunks join without a seam), flat next to the pavement and growing outwards.
 */
export function snowRelief(x: number, z: number): number {
  const T = Math.PI * 2;
  const ax = Math.abs(x);
  const env = Math.min(1, Math.max(0, (ax - LAYOUT.sidewalkOut - 0.4) / 7));
  const e = env * env * (3 - 2 * env);
  const u = z / L;
  const h =
    0.34 * Math.sin(T * (2 * u) + x * 0.11 + 1.3) +
    0.24 * Math.sin(T * (3 * u + 0.31) - x * 0.17) +
    0.13 * Math.sin(T * (5 * u + 0.12) + x * 0.29 + 2.1) +
    0.08 * Math.sin(T * (8 * u) - x * 0.43);
  return e * (h * 0.7 + 0.2);
}

/** One side's snowfield as a displaced grid with analytic normals (denser near the road, where it is seen closest). */
function snowfieldSide(x0: number, x1: number, tile: number, y: number): THREE.BufferGeometry {
  const nx = 22;
  const nz = 20;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const dir = x1 > x0 ? 1 : -1;
  for (let j = 0; j <= nz; j++) {
    const z = -(j / nz) * L;
    for (let i = 0; i <= nx; i++) {
      const f = Math.pow(i / nx, 1.7);
      const x = x0 + (x1 - x0) * f;
      const h = snowRelief(x, z);
      pos.push(x, y + h, z);
      const e = 0.25;
      const dhx = (snowRelief(x + e, z) - snowRelief(x - e, z)) / (2 * e);
      const dhz = (snowRelief(x, z + e) - snowRelief(x, z - e)) / (2 * e);
      const len = Math.hypot(dhx, 1, dhz);
      nor.push(-dhx / len, 1 / len, -dhz / len);
      uv.push(((x - x0) * dir) / tile + (x0 + 200) / tile, -z / tile);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      // wound so that the top faces up on either side of the road
      if (dir > 0) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export interface RoadParts {
  /** Curbs, snow lumps, garlands: lit geometry. */
  std: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  /** Opaque painted lane markings (ground material). */
  paint: THREE.BufferGeometry;
}

/** Everything in a chunk that is not on one specific side: curbs, lane dashes and the overhead light strands. */
export function buildRoadParts(theme: Theme | 'tunnel', seed: number): RoadParts {
  const rng = new Rng(seed * 104729 + 5);
  const b = new GeoBuilder();
  const g = b.g;
  const p = new GeoBuilder();
  p.groundAO = 0;
  // Curbs (both sides)
  for (const s of [-1, 1]) {
    b.rbox(0.38, 0.26, L, 0.06, s * (LAYOUT.road + 0.17), 0.13, -L / 2, PAL.curb, { ao: 0.1 });
    b.rbox(0.42, 0.06, L, 0.03, s * (LAYOUT.road + 0.17), 0.28, -L / 2, PAL.snow, { ao: 0, noGround: true });
  }
  // Ploughed snow piled along both kerbs: long, lumpy berms, a little grey where the road spray reached them
  if (theme !== 'tunnel') {
    for (const side of [-1, 1]) {
      for (let z = -rng.range(0, 1.2); z > -L; z -= rng.range(1.5, 2.6)) {
        const r = rng.range(0.45, 0.85);
        const shade = rng.chance(0.4) ? PAL.snowShade : PAL.snow;
        b.sphere(r, side * (LAYOUT.curbOut + rng.range(0.05, 0.55)), 0.12, z, shade, { sx: rng.range(0.9, 1.5), sy: rng.range(0.4, 0.62), sz: rng.range(1.7, 2.6), seg: 6, ao: 0.12, noGround: true });
      }
    }
  }
  // Dashed lane lines
  const dashLen = 2.6;
  const period = 5.2;
  for (const x of [-1.5, 1.5]) {
    for (let z = -0.4; z > -L; z -= period) {
      p.plane(0.2, dashLen, x, 0.012, z - dashLen / 2, 0xe8eff9); // paint dusted with snow, not pure white
    }
  }
  // Asphalt streets: manhole covers, kerb drains and a patched repair or two (the snowy roads are covered)
  if (theme === 'downtown' || theme === 'harbor' || theme === 'tunnel') {
    const flatOpts = { ao: 0, noGround: true, seg: 10 } as const;
    const manholes = theme === 'tunnel' ? 1 : rng.int(1, 2);
    for (let i = 0; i < manholes; i++) {
      const mx = rng.pick([-3.1, -1.6, 0.1, 1.6, 3.1]) + rng.range(-0.3, 0.3);
      const mz = -rng.range(3, L - 3);
      b.cyl(0.56, 0.56, 0.02, mx, 0.012, mz, 0x4a5164, flatOpts); // the rim
      b.cyl(0.46, 0.46, 0.03, mx, 0.016, mz, 0x2c313e, flatOpts); // the cover
      for (const dz of [-0.16, 0.16]) b.box(0.62, 0.012, 0.045, mx, 0.034, mz + dz, 0x1d212b, { ao: 0, noGround: true });
    }
    if (theme !== 'tunnel') {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 1; i++) {
          const gz = -rng.range(2, L - 2);
          const gx = side * (LAYOUT.road - 0.32);
          b.box(0.5, 0.02, 1.0, gx, 0.012, gz, 0x2a2f3b, { ao: 0, noGround: true });
          for (let k = -1; k <= 1; k++) b.box(0.42, 0.012, 0.05, gx, 0.026, gz + k * 0.28, 0x6c7488, { ao: 0, noGround: true });
        }
      }
      // a repair: a darker, fresher rectangle of asphalt
      const pw = rng.range(1.4, 3.2);
      const pd = rng.range(2.2, 4.5);
      p.plane(pw, pd, rng.range(-3.6, 3.6), 0.009, -rng.range(4, L - 4), 0x4a5164);
    }
  }
  // Road edge lines
  for (const x of [-4.62, 4.62]) p.plane(0.14, L, x, 0.012, -L / 2, 0xe0e9f5, { alpha: 1 });
  // Overhead strand of lights across the street, hung between the facades
  const strands = theme === 'tunnel' ? 0 : 1;
  for (let i = 0; i < strands; i++) {
    const z = -rng.range(8, L - 8);
    const y = theme === 'downtown' ? 9.2 : theme === 'harbor' ? 7.4 : 6.4;
    const a = { x: -LAYOUT.facade + 0.4, y, z };
    const c = { x: LAYOUT.facade - 0.4, y, z };
    // Reuse the garland helper style inline to avoid a circular import.
    const n = 48;
    let prev: { x: number; y: number; z: number } | null = null;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = a.x + (c.x - a.x) * t;
      const yy = y - 1.7 * 4 * t * (1 - t);
      // a rope between the baubles, so the strand reads as one garland instead of floating blobs
      if (prev) b.wire(prev, { x, y: yy, z }, 0.045, 0x24563a, { ao: 0, noGround: true });
      prev = { x, y: yy, z };
      b.sphere(0.1, x, yy, z, k % 2 ? 0x2c7f4b : 0x37955a, { seg: 7, ao: 0, noGround: true });
      if (k % 3 === 1) g.gem(0.075, x, yy - 0.18, z + 0.1, PAL.lights[(k + seed) % PAL.lights.length]);
      if (k % 6 === 3) b.sphere(0.12, x, yy - 0.24, z, PAL.red, { seg: 5, ao: 0, noGround: true });
    }
  }
  return { std: b.build(), glow: g.build(), paint: p.build() };
}

/** Wide, flat meshes shared by all chunks of a theme (a single instance each). */
export function buildGroundPlanes(): {
  road: THREE.BufferGeometry;
  sidewalk: THREE.BufferGeometry;
  ground: THREE.BufferGeometry;
  tracks: THREE.BufferGeometry;
  /** The open ground with rolling drifts (snowy zones); `ground` stays flat for the lake and the harbour. */
  snowfield: THREE.BufferGeometry;
} {
  // Road, UV scaled so one texture tile = 6m.
  const road = new THREE.PlaneGeometry(LAYOUT.road * 2, L);
  road.rotateX(-Math.PI / 2);
  road.translate(0, 0, -L / 2);
  scaleUV(road, (LAYOUT.road * 2) / 6, L / 6);

  const sideGeo = (x0: number, x1: number, y: number, tile: number): THREE.BufferGeometry => {
    const w = x1 - x0;
    const geo = new THREE.PlaneGeometry(w, L);
    geo.rotateX(-Math.PI / 2);
    geo.translate((x0 + x1) / 2, y, -L / 2);
    scaleUV(geo, w / tile, L / tile);
    return geo;
  };
  const pavers = mergeGeos([sideGeo(LAYOUT.curbOut, LAYOUT.sidewalkOut, 0.26, 4.5), sideGeo(-LAYOUT.sidewalkOut, -LAYOUT.curbOut, 0.26, 4.5)]);
  const ground = mergeGeos([sideGeo(LAYOUT.sidewalkOut, 60, 0.18, 8), sideGeo(-60, -LAYOUT.sidewalkOut, 0.18, 8)]);

  // Tyre tracks: two decal strips per lane
  const tr: THREE.BufferGeometry[] = [];
  for (const lane of [-3, 0, 3]) {
    const geo = new THREE.PlaneGeometry(2.6, L);
    geo.rotateX(-Math.PI / 2);
    geo.translate(lane, 0.02, -L / 2);
    scaleUV(geo, 1, L / 10);
    tr.push(geo);
  }
  const snowfield = mergeGeos([snowfieldSide(LAYOUT.sidewalkOut, 60, 8, 0.18), snowfieldSide(-LAYOUT.sidewalkOut, -60, 8, 0.18)]);
  return { road, sidewalk: pavers, ground, tracks: mergeGeos(tr), snowfield };
}

function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(list, false);
  for (const l of list) l.dispose();
  out.computeBoundingSphere();
  return out;
}

function scaleUV(geo: THREE.BufferGeometry, u: number, v: number): void {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  uv.needsUpdate = true;
}

export const CHUNK_LENGTH = CFG.track.chunkLength;

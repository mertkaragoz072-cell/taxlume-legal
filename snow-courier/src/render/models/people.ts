import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { loft, orientOutward, type V3 } from './carloft';

/** The people at the roadside: the customer, the shopkeeper, the old lady. Standing on the origin, facing +Z, about 1.8 m. */
export interface PersonSpec {
  coat: number;
  coatShade: number;
  pants: number;
  boots: number;
  skin: number;
  /** What is on the head. */
  hat: 'beanie' | 'ushanka' | 'chef' | 'cap' | 'none';
  hatColor: number;
  hatTrim: number;
  scarf?: number;
  hair?: number;
  /** The coat reaches to the knees (an overcoat) or to the hips (a puffer). */
  long: boolean;
  /** Quilted bands (a puffer), or smooth cloth. */
  quilted: boolean;
  apron?: number;
  moustache?: boolean;
  /** Both arms hang at the sides (the raised arm is built separately, see personArm). */
  cane?: boolean;
  /** A little rounder and shorter (a child or an old person). */
  stoop?: number;
}

/** Where the raised arm turns (the shoulder) and where its hand ends up, in the figure's own coordinates (m). */
export const SHOULDER = { x: 0.27, y: 1.4, z: 0.02 };
export const RAISED_HAND = { x: 0.2, y: 0.62 };

const flat = { ao: 0, noGround: true } as const;

function coatRings(sp: PersonSpec): V3[][] {
  const hem = sp.long ? 0.52 : 0.78;
  const rings: V3[][] = [];
  const n = sp.quilted ? 10 : 8;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = hem + (1.46 - hem) * t;
    // flared at the hem, narrow at the waist, broad at the shoulders and narrow again at the neck
    const flare = sp.long ? 0.1 * Math.pow(1 - t, 1.6) : 0.02 * (1 - t);
    const waist = Math.exp(-Math.pow((y - 1.05) / 0.28, 2)) * (sp.quilted ? 0.01 : 0.04);
    const shoulders = Math.exp(-Math.pow((y - 1.38) / 0.12, 2)) * 0.05;
    const neck = y > 1.43 ? (y - 1.43) / 0.03 : 0;
    const bump = sp.quilted && i % 2 === 1 ? 0.02 : 0;
    const hx = 0.215 + flare + shoulders - waist - neck * 0.1 + bump;
    const hz = (0.145 + flare * 0.7 - waist * 0.6 + bump * 0.8) * (sp.stoop ? 1 + sp.stoop * 0.3 : 1);
    const cz = sp.stoop ? sp.stoop * 0.07 * t : 0;
    const ring: V3[] = [];
    const m = 14;
    for (let k = 0; k <= m; k++) {
      const a = (k / m) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const e = 2 / 2.4;
      ring.push([Math.sign(c) * Math.pow(Math.abs(c), e) * hx, y, cz + Math.sign(s) * Math.pow(Math.abs(s), e) * hz]);
    }
    rings.push(ring);
  }
  return orientOutward(rings);
}

/** The whole person except the raised arm. */
export function personBody(sp: PersonSpec): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0.1;
  const stoop = sp.stoop ?? 0;
  const hy = 1.64; // head centre
  const hz = 0.02 + stoop * 0.07;

  // legs and boots (mostly hidden by a long coat)
  for (const sx of [-1, 1]) {
    b.limb(0.075, { x: sx * 0.1, y: 0.92, z: 0 }, { x: sx * 0.1, y: 0.48, z: 0.02 }, sp.pants, { ao: 0 });
    b.limb(0.062, { x: sx * 0.1, y: 0.48, z: 0.02 }, { x: sx * 0.1, y: 0.13, z: 0.01 }, sp.pants, { ao: 0 });
    b.rbox(0.15, 0.15, 0.3, 0.05, sx * 0.1, 0.08, 0.06, sp.boots, { ao: 0 });
    b.box(0.16, 0.035, 0.32, sx * 0.1, 0.018, 0.06, 0x23232e, { ao: 0, noGround: true });
    b.sphere(0.07, sx * 0.1, 0.1, 0.19, sp.boots, { sy: 0.8, seg: 6, ao: 0 });
  }
  // the coat: a lofted shell, quilted in alternating bands for a puffer
  const rings = coatRings(sp);
  b.addPrebuilt(
    loft({
      rings,
      kind: (i) => (sp.quilted && i % 2 === 1 ? 'trim' : 'paint'),
      color: (k) => new THREE.Color(k === 'trim' ? sp.coatShade : sp.coat),
      capFront: 'paint',
      capBack: 'paint',
      capAlong: true,
    }),
  );
  if (sp.apron) {
    b.rbox(0.3, 0.78, 0.05, 0.02, 0, 0.98, 0.15, sp.apron, flat);
    b.rbox(0.2, 0.18, 0.04, 0.02, 0, 0.78, 0.18, sp.apron, flat);
    b.box(0.34, 0.04, 0.05, 0, 1.36, 0.14, sp.apron, flat);
  }
  // collar, scarf
  if (sp.scarf !== undefined) {
    b.torus(0.15, 0.06, 0, 1.46, 0.01 + stoop * 0.03, sp.scarf, { rx: Math.PI / 2, ao: 0 });
    b.rbox(0.12, 0.34, 0.06, 0.02, 0.1, 1.28, 0.15, sp.scarf, { ao: 0, rz: -0.1 });
  } else {
    b.torus(0.14, 0.055, 0, 1.46, 0.01 + stoop * 0.03, sp.coatShade, { rx: Math.PI / 2, ao: 0 });
  }
  // the head: skin, cheeks, nose, eyes with a catch-light, brows, a small smile
  b.sphere(0.15, 0, hy, hz, sp.skin, { seg: 14 });
  b.sphere(0.03, 0, hy - 0.03, hz + 0.14, sp.skin, { seg: 6, ao: 0 });
  for (const sx of [-1, 1]) {
    b.sphere(0.022, sx * 0.058, hy + 0.025, hz + 0.128, 0x2a2230, { sy: 1.25, seg: 6, ao: 0 });
    b.sphere(0.008, sx * 0.052, hy + 0.034, hz + 0.145, 0xffffff, { seg: 4, ao: 0, noGround: true });
    b.box(0.05, 0.012, 0.012, sx * 0.058, hy + 0.068, hz + 0.135, 0x5a4636, { ao: 0, noGround: true, rz: sx * -0.15 });
    b.sphere(0.03, sx * 0.1, hy - 0.04, hz + 0.1, 0xff9a8a, { sz: 0.45, seg: 6, ao: 0 });
  }
  b.torus(0.04, 0.008, 0, hy - 0.07, hz + 0.135, 0xb8453a, { ao: 0, noGround: true });
  if (sp.moustache) for (const sx of [-1, 1]) b.sphere(0.03, sx * 0.032, hy - 0.052, hz + 0.145, 0x4a3426, { sx: 1.5, sy: 0.55, seg: 6, ao: 0 });
  if (sp.hair !== undefined) {
    // hair at the sides and the back, under the hat
    for (const sx of [-1, 1]) b.sphere(0.07, sx * 0.13, hy - 0.02, hz - 0.03, sp.hair, { seg: 6, ao: 0 });
    b.sphere(0.13, 0, hy + 0.0, hz - 0.07, sp.hair, { seg: 8, ao: 0 });
  }
  // the hat
  const ht = hy + 0.1;
  if (sp.hat === 'beanie') {
    b.sphere(0.165, 0, ht, hz, sp.hatColor, { sy: 0.78, seg: 12, ao: 0 });
    b.torus(0.15, 0.04, 0, ht - 0.07, hz, sp.hatTrim, { rx: Math.PI / 2, ao: 0 });
    b.sphere(0.055, 0, ht + 0.15, hz - 0.02, sp.hatTrim, { seg: 7, ao: 0 });
  } else if (sp.hat === 'ushanka') {
    b.sphere(0.175, 0, ht, hz, sp.hatColor, { sy: 0.75, seg: 12, ao: 0 });
    b.torus(0.155, 0.045, 0, ht - 0.075, hz, sp.hatTrim, { rx: Math.PI / 2, ao: 0 });
    for (const sx of [-1, 1]) b.sphere(0.07, sx * 0.16, hy - 0.07, hz - 0.01, sp.hatTrim, { sy: 1.4, seg: 7, ao: 0 });
  } else if (sp.hat === 'chef') {
    b.cyl(0.155, 0.155, 0.12, 0, ht + 0.0, hz, 0xffffff, { seg: 12, ao: 0 });
    b.sphere(0.2, 0, ht + 0.19, hz, 0xffffff, { sy: 0.85, seg: 12, ao: 0.05 });
  } else if (sp.hat === 'cap') {
    b.sphere(0.16, 0, ht - 0.02, hz, sp.hatColor, { sy: 0.7, seg: 12, ao: 0 });
    b.box(0.2, 0.018, 0.12, 0, ht - 0.07, hz + 0.18, sp.hatColor, { ao: 0, noGround: true });
  }
  // the arms hang down (the right one too, unless it is the raised arm built by personArm)
  for (const sx of [-1, 1]) {
    const sh = { x: sx * SHOULDER.x, y: SHOULDER.y, z: SHOULDER.z };
    const el = { x: sx * 0.31, y: 1.12, z: 0.03 };
    const hd = { x: sx * (sp.cane && sx > 0 ? 0.3 : 0.29), y: 0.86, z: 0.06 };
    if (sx > 0 && !sp.cane) continue; // the raised arm
    b.sphere(0.07, sh.x, sh.y, sh.z, sp.coat, { ao: 0, seg: 7 });
    b.limb(0.062, sh, el, sp.coat, { ao: 0 });
    b.limb(0.056, el, hd, sp.coatShade, { ao: 0 });
    b.sphere(0.062, hd.x, hd.y, hd.z, sp.boots, { seg: 6, ao: 0 });
  }
  if (sp.cane) {
    b.limb(0.018, { x: 0.3, y: 0.92, z: 0.1 }, { x: 0.34, y: 0.0, z: 0.16 }, 0x7a5030, { ao: 0, noGround: true });
    b.torus(0.04, 0.012, 0.3, 0.95, 0.09, 0x7a5030, { ao: 0, noGround: true });
  }
  return b.build();
}

/** The raised right arm (the greeting, the catch), drawn around its shoulder so that it can turn there. */
export function personArm(sp: PersonSpec): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  b.sphere(0.07, 0, 0, 0, sp.coat, { ao: 0, seg: 7 });
  b.limb(0.062, { x: 0, y: 0, z: 0 }, { x: 0.1, y: 0.22, z: 0.03 }, sp.coat, { ao: 0 });
  b.limb(0.056, { x: 0.1, y: 0.22, z: 0.03 }, { x: RAISED_HAND.x, y: RAISED_HAND.y, z: 0.05 }, sp.coatShade, { ao: 0 });
  b.sphere(0.065, RAISED_HAND.x, RAISED_HAND.y + 0.02, 0.05, sp.boots, { seg: 6, ao: 0 });
  b.sphere(0.03, RAISED_HAND.x - 0.06, RAISED_HAND.y + 0.0, 0.06, sp.boots, { seg: 5, ao: 0 });
  return b.build();
}

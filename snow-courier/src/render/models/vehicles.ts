import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';
import { loft, poly, type FaceKind, type V3 } from './carloft';

export type CarKind = 'sedan' | 'suv' | 'van' | 'truck';

const SNOW = PAL.snow;
const TRIM = 0x23272f;
const CHROME = 0xcdd3de;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * One body style: its silhouette seen from the side (the top line of the body and of the cabin), where the windows
 * are, and how the wheels sit. Everything is measured in metres; the car faces -Z, its middle is the origin.
 */
interface CarSpec {
  length: number;
  halfWidth: number;
  clearance: number;
  /** Top of the body (hood, doors, boot) along z. */
  bodyTop: [number, number][];
  /** Cabin: z range, roof height along z, and the widths at the belt line and at the roof, as a share of the body. */
  cab: [number, number];
  roof: [number, number][];
  cabBase: number;
  cabTop: number;
  /** z ranges of the side windows and of the sloping glass (windshield, rear window). */
  sideWindows: [number, number][];
  glassTop: [number, number][];
  wheelR: number;
  wheelW: number;
  track: number;
  axles: number[];
}

const SPECS: Record<CarKind, CarSpec> = {
  sedan: {
    length: 4.5,
    halfWidth: 0.93,
    clearance: 0.2,
    bodyTop: [[-2.25, 0.6], [-2.16, 0.74], [-1.85, 0.8], [-1.2, 0.88], [-0.8, 0.94], [1.15, 0.96], [1.72, 0.95], [2.1, 0.89], [2.22, 0.82], [2.25, 0.68]],
    cab: [-0.82, 1.52],
    roof: [[-0.82, 0.96], [-0.5, 1.15], [-0.12, 1.4], [0.2, 1.46], [0.9, 1.45], [1.25, 1.3], [1.52, 0.97]],
    cabBase: 0.9,
    cabTop: 0.7,
    sideWindows: [[-0.46, 0.3], [0.4, 1.12]],
    glassTop: [[-0.78, -0.1], [1.05, 1.5]],
    wheelR: 0.34,
    wheelW: 0.24,
    track: 0.8,
    axles: [-1.42, 1.4],
  },
  suv: {
    length: 4.7,
    halfWidth: 0.98,
    clearance: 0.3,
    bodyTop: [[-2.35, 0.8], [-2.27, 0.97], [-1.9, 1.06], [-1.0, 1.13], [-0.62, 1.17], [2.0, 1.19], [2.3, 1.12], [2.35, 0.95]],
    cab: [-0.62, 2.28],
    roof: [[-0.62, 1.17], [-0.3, 1.45], [0.05, 1.8], [0.4, 1.88], [1.85, 1.88], [2.12, 1.72], [2.28, 1.2]],
    cabBase: 0.92,
    cabTop: 0.78,
    sideWindows: [[-0.2, 0.45], [0.58, 1.38], [1.5, 2.05]],
    glassTop: [[-0.6, 0.0], [2.0, 2.25]],
    wheelR: 0.43,
    wheelW: 0.28,
    track: 0.83,
    axles: [-1.55, 1.5],
  },
  van: {
    length: 5.5,
    halfWidth: 1.0,
    clearance: 0.26,
    bodyTop: [[-2.75, 0.72], [-2.66, 0.9], [-2.2, 1.0], [-1.5, 1.08], [-1.1, 1.14], [2.65, 1.16], [2.75, 1.0]],
    cab: [-1.1, 2.75],
    roof: [[-1.1, 1.14], [-0.8, 1.6], [-0.4, 2.3], [-0.1, 2.5], [2.55, 2.52], [2.72, 2.4], [2.75, 1.2]],
    cabBase: 0.97,
    cabTop: 0.93,
    sideWindows: [[-0.72, -0.1]],
    glassTop: [[-1.05, -0.2]],
    wheelR: 0.4,
    wheelW: 0.26,
    track: 0.86,
    axles: [-1.85, 1.7],
  },
  truck: {
    length: 2.6,
    halfWidth: 1.12,
    clearance: 0.5,
    bodyTop: [[-4.2, 0.9], [-4.12, 1.2], [-3.9, 1.38], [-3.4, 1.44], [-1.6, 1.46]],
    cab: [-3.85, -1.6],
    roof: [[-3.85, 1.46], [-3.7, 2.1], [-3.5, 2.7], [-3.2, 2.92], [-1.9, 2.92], [-1.7, 2.7], [-1.6, 1.5]],
    cabBase: 0.95,
    cabTop: 0.88,
    sideWindows: [[-3.55, -2.4]],
    glassTop: [[-3.82, -3.3]],
    wheelR: 0.5,
    wheelW: 0.34,
    track: 0.94,
    axles: [-3.0, 1.9, 3.1],
  },
};

interface Paint {
  body: THREE.Color;
}

function colorOf(paint: Paint, kind: FaceKind, y: number): THREE.Color {
  const c = new THREE.Color();
  switch (kind) {
    case 'glass':
      // a window mirrors the sky above and the dark interior below
      return c.setRGB(0.06, 0.09, 0.13).lerp(new THREE.Color(0.5, 0.62, 0.76), smooth(0.85, 2.0, y) * 0.75);
    case 'trim':
      return c.set(TRIM);
    case 'snow':
      return c.set(SNOW).multiplyScalar(0.94 + 0.06 * smooth(0.4, 2, y));
    case 'grime': {
      // road salt and slush thrown up on the lower body
      return c.copy(paint.body).multiplyScalar(0.55).lerp(new THREE.Color(0xb7bfcc), 0.55);
    }
    default: {
      c.copy(paint.body).multiplyScalar(0.8 + 0.22 * smooth(0.25, 1.5, y));
      // splashed with slush near the sills
      return c.lerp(new THREE.Color(0xc2cad6), 0.4 * smooth(0.6, 0.3, y));
    }
  }
}

/** Stations along z: an even spread plus the places where something starts or ends (windows, ends). */
function stations(z0: number, z1: number, n: number, extra: number[] = []): number[] {
  const zs = new Set<number>([z0, z1]);
  for (let i = 1; i < n; i++) zs.add(z0 + ((z1 - z0) * i) / n);
  for (const z of extra) if (z > z0 && z < z1) zs.add(z);
  return [...zs].sort((a, b) => a - b);
}

/** The lower body (hood, doors, boot) and the cabin (glass, pillars, roof) of one car, as smooth lofted shells. */
function bodyGeometries(spec: CarSpec, body: number, lite: boolean, snowy: boolean): THREE.BufferGeometry[] {
  const paint: Paint = { body: new THREE.Color(body) };
  const color = (k: FaceKind, y: number): THREE.Color => colorOf(paint, k, y);
  const hw = spec.halfWidth;
  const out: THREE.BufferGeometry[] = [];

  // --- the lower body ---------------------------------------------------------------------------------------
  const zLo = spec.bodyTop[0][0];
  const zHi = spec.bodyTop[spec.bodyTop.length - 1][0];
  const half = (zHi - zLo) / 2;
  const nBody = lite ? 9 : 26;
  const bz = stations(zLo, zHi, nBody, [zLo + 0.06, zHi - 0.06, zLo + 0.2, zHi - 0.2]);
  const bodyRing = (z: number): V3[] => {
    const end = Math.abs(z - (zLo + zHi) / 2) / half;
    const w = hw * (1 - 0.2 * Math.pow(smooth(0.78, 1, end), 1.4));
    const top = poly(spec.bodyTop, z);
    const y0 = spec.clearance;
    const mid = y0 + (top - y0) * 0.5;
    const p: V3[] = [
      [-0.86 * w, y0, z],
      [-0.99 * w, y0 + 0.14, z],
      [-w, mid, z],
      [-0.97 * w, top - 0.1, z],
      [-0.82 * w, top - 0.012, z],
      [-0.42 * w, top + 0.028, z],
      [0, top + 0.04, z],
    ];
    const right: V3[] = p.slice(0, 6).reverse().map(([x, y, zz]): V3 => [-x, y, zz]);
    return [...p, ...right];
  };
  out.push(
    loft({
      rings: bz.map(bodyRing),
      kind: (i, e) => {
        const z = (bz[i] + bz[i + 1]) / 2;
        const bumper = Math.abs(z - (zLo + zHi) / 2) > half - 0.42;
        if (e === 0 || e === 11) return 'grime';
        if (bumper && (e === 1 || e === 10)) return 'trim';
        if (e >= 5 && e <= 6 && snowy && (z < spec.cab[0] - 0.05 || z > spec.cab[1] + 0.05)) return 'snow';
        return 'paint';
      },
      color,
      capFront: 'paint',
      capBack: 'paint',
    }),
  );

  // --- the cabin --------------------------------------------------------------------------------------------
  const [c0, c1] = spec.cab;
  const breaks: number[] = [];
  for (const [a, b] of [...spec.sideWindows, ...spec.glassTop]) breaks.push(a, b);
  const cz = stations(c0, c1, lite ? 5 : 14, lite ? [] : breaks);
  const cabRing = (z: number): V3[] => {
    const yb = poly(spec.bodyTop, z) + 0.04;
    const yr = Math.max(yb, poly(spec.roof, z));
    const h = yr - yb;
    const wb = hw * spec.cabBase;
    const wt = hw * spec.cabTop;
    const w1 = wb + (wt - wb) * 0.85;
    const l: V3[] = [
      [-wb, yb, z],
      [-w1, yb + 0.88 * h, z],
      [-wt, yr - 0.01, z],
      [-wt * 0.5, yr + 0.018, z],
    ];
    const r: V3[] = [...l].reverse().map(([x, y, zz]): V3 => [-x, y, zz]);
    return [...l, [0, yr + 0.028, z], ...r];
  };
  const inAny = (z: number, list: [number, number][]): boolean => list.some(([a, b]) => z >= a && z <= b);
  out.push(
    loft({
      rings: cz.map(cabRing),
      kind: (i, e) => {
        const z = (cz[i] + cz[i + 1]) / 2;
        if (e === 0 || e === 7) return inAny(z, spec.sideWindows) ? 'glass' : 'paint';
        if (e === 1 || e === 6) return 'paint';
        if (inAny(z, spec.glassTop)) return 'glass';
        if (snowy && e >= 3 && e <= 4) return 'snow';
        return 'paint';
      },
      color,
    }),
  );
  return out;
}

function wheel(b: GeoBuilder, x: number, z: number, r: number, w: number, lite: boolean): void {
  const side = Math.sign(x);
  b.cyl(r, r, w, x, r, z, 0x1a1c22, { rz: Math.PI / 2, seg: lite ? 8 : 16, ao: 0.1 });
  if (lite) {
    b.cyl(r * 0.58, r * 0.58, w + 0.02, x, r, z, PAL.hub, { rz: Math.PI / 2, seg: 8, ao: 0 });
    return;
  }
  // rim: a bright disc with five spokes standing proud of the tyre
  const xo = x + side * (w / 2 + 0.004);
  b.cyl(r * 0.66, r * 0.66, 0.03, xo, r, z, 0x9aa3b5, { rz: Math.PI / 2, seg: 18, ao: 0 });
  b.cyl(r * 0.52, r * 0.52, 0.035, xo + side * 0.004, r, z, 0x2b2f3a, { rz: Math.PI / 2, seg: 14, ao: 0 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    b.box(0.036, r * 0.5, r * 0.11, xo + side * 0.012, r + Math.cos(a) * r * 0.27, z + Math.sin(a) * r * 0.27, 0xd4dae6, { rx: a, ao: 0, noGround: true });
  }
  b.cyl(r * 0.14, r * 0.14, 0.05, xo + side * 0.018, r, z, 0x7d8497, { rz: Math.PI / 2, seg: 8, ao: 0 });
}

/** A layer of snow lying on a surface: thin, rounded, and following the body's own line. */
function snowLayer(b: GeoBuilder, w: number, d: number, x: number, y: number, z: number, h = 0.06): void {
  b.box(w, h, d, x, y, z, SNOW, { ao: 0.06, noGround: true });
  b.sphere(h * 2.2, x + w * 0.18, y + h * 0.35, z - d * 0.12, SNOW, { sy: 0.4, ao: 0, noGround: true, seg: 5 });
}

/** Snow on the roof, the hood and the boot of a car, sized from its silhouette. */
function snowOnBody(b: GeoBuilder, spec: CarSpec, thick = 1): void {
  const hw = spec.halfWidth;
  const [c0, c1] = spec.cab;
  const roofMax = Math.max(...spec.roof.map((p) => p[1]));
  const flat = spec.roof.filter((p) => p[1] > roofMax - 0.05).map((p) => p[0]);
  const rz0 = Math.min(...flat);
  const rz1 = Math.max(...flat);
  snowLayer(b, hw * spec.cabTop * 1.55, Math.max(0.5, rz1 - rz0 - 0.1), 0, roofMax + 0.05, (rz0 + rz1) / 2, 0.07 * thick);
  const zLo = spec.bodyTop[0][0];
  const zHi = spec.bodyTop[spec.bodyTop.length - 1][0];
  const hoodZ = (zLo + 0.55 + c0 - 0.1) / 2;
  if (c0 - 0.1 - (zLo + 0.55) > 0.3) snowLayer(b, hw * 1.42, c0 - 0.1 - (zLo + 0.55), 0, poly(spec.bodyTop, hoodZ) + 0.05, hoodZ, 0.05 * thick);
  const bootZ = (c1 + 0.1 + zHi - 0.25) / 2;
  if (zHi - 0.25 - (c1 + 0.1) > 0.3) snowLayer(b, hw * 1.4, zHi - 0.25 - (c1 + 0.1), 0, poly(spec.bodyTop, bootZ) + 0.05, bootZ, 0.05 * thick);
}

/** Headlights, grille, plates and tail lights on the two ends of a body. */
function fascia(b: GeoBuilder, g: GeoBuilder, spec: CarSpec, body: number, lite: boolean, lamp = 0.4, rear = true): void {
  const hw = spec.halfWidth;
  const zF = spec.bodyTop[0][0];
  const zB = spec.bodyTop[spec.bodyTop.length - 1][0];
  const topF = poly(spec.bodyTop, zF + 0.04);
  const topB = poly(spec.bodyTop, zB - 0.04);
  const yL = (spec.clearance + topF) / 2 + 0.1;
  for (const s of [-1, 1]) {
    // headlight: a chrome housing with a glowing lens
    b.box(lamp + 0.06, 0.2, 0.08, s * hw * 0.62, yL, zF + 0.05, CHROME, { ao: 0, noGround: true });
    g.box(lamp, 0.14, 0.07, s * hw * 0.62, yL, zF + 0.02, 0xfff3c4);
    // tail light
    if (rear) g.box(lamp * 0.9, 0.17, 0.07, s * hw * 0.66, (spec.clearance + topB) / 2 + 0.12, zB - 0.02, 0xff2a22);
  }
  // grille and the intake under the bumper
  b.box(hw * 0.62, 0.17, 0.07, 0, yL + 0.01, zF + 0.04, TRIM, { ao: 0, noGround: true });
  if (!lite) for (let i = -1; i <= 1; i++) b.box(hw * 0.56, 0.015, 0.03, 0, yL + 0.01 + i * 0.05, zF + 0.01, CHROME, { ao: 0, noGround: true });
  b.box(hw * 1.1, 0.1, 0.07, 0, spec.clearance + 0.1, zF + 0.04, TRIM, { ao: 0, noGround: true });
  // number plates
  if (rear) b.box(0.5, 0.12, 0.025, 0, yL - 0.2, zB + 0.02, 0xf2f0e6, { ao: 0, noGround: true });
  if (!lite) b.box(0.5, 0.12, 0.025, 0, spec.clearance + 0.18, zF - 0.01, 0xf2f0e6, { ao: 0, noGround: true });
  void body;
}

function mirrors(b: GeoBuilder, spec: CarSpec, body: number): void {
  const z = spec.cab[0] + 0.28;
  const y = poly(spec.bodyTop, z) + 0.12;
  for (const s of [-1, 1]) {
    b.box(0.1, 0.12, 0.2, s * (spec.halfWidth + 0.06), y, z, body, { ao: 0.1, noGround: true });
    b.box(0.012, 0.09, 0.15, s * (spec.halfWidth + 0.112), y, z, 0x1b2430, { ao: 0, noGround: true });
  }
}

/** Door seams and handles: thin dark lines and a little chrome on each side. */
function doors(b: GeoBuilder, spec: CarSpec, seams: number[]): void {
  const lo = spec.clearance + 0.18;
  for (const s of [-1, 1]) {
    for (const z of seams) {
      const top = poly(spec.bodyTop, z) - 0.05;
      b.box(0.012, top - lo, 0.012, s * (spec.halfWidth + 0.002), (top + lo) / 2, z, 0x15181e, { ao: 0, noGround: true });
      b.box(0.02, 0.025, 0.13, s * (spec.halfWidth + 0.01), top - 0.1, z + 0.22, CHROME, { ao: 0, noGround: true });
    }
  }
}

const isTaxi = (body: number): boolean => body === PAL.carBodies[3];

function sedan(b: GeoBuilder, g: GeoBuilder, body: number, lite = false): void {
  const spec = SPECS.sedan;
  const snowy = body % 3 === 0;
  for (const geo of bodyGeometries(spec, body, lite, snowy)) b.addPrebuilt(geo);
  fascia(b, g, spec, body, lite);
  if (!lite) {
    mirrors(b, spec, body);
    doors(b, spec, [-0.5, 0.36, 1.18]);
    // exhaust tip, antenna fin
    b.cyl(0.04, 0.04, 0.1, 0.55, spec.clearance + 0.06, 2.3, CHROME, { rx: Math.PI / 2, seg: 8, ao: 0, noGround: true });
    b.rbox(0.05, 0.06, 0.18, 0.02, 0, 1.495, 0.95, TRIM, { ao: 0, noGround: true });
  }
  if (isTaxi(body)) {
    b.rbox(0.62, 0.16, 0.26, 0.05, 0, 1.55, 0.25, 0xf6f2e4, { ao: 0, noGround: true });
    g.rbox(0.52, 0.09, 0.2, 0.03, 0, 1.56, 0.25, 0xffe27a);
  }
  for (const sx of [-1, 1]) for (const z of spec.axles) wheel(b, sx * spec.track, z, spec.wheelR, spec.wheelW, lite);
  snowOnBody(b, spec, snowy ? 1.6 : 1);
}

function suv(b: GeoBuilder, g: GeoBuilder, body: number, lite = false): void {
  const spec = SPECS.suv;
  const snowy = body % 3 === 1;
  for (const geo of bodyGeometries(spec, body, lite, snowy)) b.addPrebuilt(geo);
  fascia(b, g, spec, body, lite, 0.36);
  if (!lite) {
    mirrors(b, spec, body);
    doors(b, spec, [-0.25, 0.52, 1.42]);
    // roof rails, rear wheel guard bar
    for (const s of [-1, 1]) b.box(0.04, 0.05, 2.6, s * 0.7, 1.95, 1.0, 0x9aa3b5, { ao: 0, noGround: true });
    b.box(1.4, 0.04, 0.05, 0, 1.96, 0.4, 0x9aa3b5, { ao: 0, noGround: true });
    b.box(1.4, 0.04, 0.05, 0, 1.96, 1.6, 0x9aa3b5, { ao: 0, noGround: true });
  }
  b.cyl(0.4, 0.4, 0.24, 0, 0.98, 2.46, 0x1a1c22, { rx: Math.PI / 2, seg: lite ? 8 : 14 });
  if (!lite) b.cyl(0.2, 0.2, 0.26, 0, 0.98, 2.47, PAL.hub, { rx: Math.PI / 2, seg: 10, ao: 0 });
  for (const sx of [-1, 1]) for (const z of spec.axles) wheel(b, sx * spec.track, z, spec.wheelR, spec.wheelW, lite);
  snowOnBody(b, spec, snowy ? 1.6 : 1);
}

function van(b: GeoBuilder, g: GeoBuilder, body: number, lite = false): void {
  const spec = SPECS.van;
  for (const geo of bodyGeometries(spec, body, lite, false)) b.addPrebuilt(geo);
  fascia(b, g, spec, body, lite, 0.38);
  if (!lite) {
    mirrors(b, spec, body);
    doors(b, spec, [-0.78]);
  }
  // a pale stripe along the cargo box and the split rear doors
  for (const s of [-1, 1]) b.box(0.012, 0.28, 3.4, s * 0.974, 1.35, 1.1, 0xf4f6fb, { ao: 0, noGround: true });
  b.box(0.03, 1.5, 0.03, 0, 1.55, 2.76, 0x15181e, { ao: 0, noGround: true });
  for (const s of [-1, 1]) b.box(0.02, 0.05, 0.1, s * 0.12, 1.5, 2.77, CHROME, { ao: 0, noGround: true });
  for (const sx of [-1, 1]) for (const z of spec.axles) wheel(b, sx * spec.track, z, spec.wheelR, spec.wheelW, lite);
  snowOnBody(b, spec, 1.5);
}

function truck(b: GeoBuilder, g: GeoBuilder, body: number, lite = false): void {
  const spec = SPECS.truck;
  for (const geo of bodyGeometries(spec, body, lite, false)) b.addPrebuilt(geo);
  fascia(b, g, { ...spec, clearance: 0.55 }, body, lite, 0.34, false);
  if (!lite) mirrors(b, spec, body);
  // chassis, fuel tank and mud flaps
  b.rbox(2.0, 0.36, 8.0, 0.08, 0, 0.62, -0.1, TRIM);
  b.cyl(0.26, 0.26, 0.9, 1.0, 0.7, -1.2, 0xaab2c0, { rz: Math.PI / 2, seg: 10, ao: 0.1 });
  // the cargo box: white panels with ribs, a roll-up door at the back
  b.rbox(2.3, 2.45, 5.9, 0.12, 0, 2.45, 1.2, 0xeef1f6);
  b.rbox(2.34, 0.14, 5.94, 0.05, 0, 1.2, 1.2, 0x39414f, { ao: 0 });
  if (!lite) {
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.box(0.03, 2.2, 0.06, s * 1.16, 2.45, -1.5 + i * 0.68, 0xc8d0dc, { ao: 0, noGround: true });
    b.box(2.1, 1.9, 0.04, 0, 2.3, 4.17, 0xd7dde8, { ao: 0, noGround: true });
    b.box(0.05, 0.05, 0.05, 0, 3.28, 4.2, TRIM, { ao: 0, noGround: true });
  }
  for (const s of [-1, 1]) {
    b.cyl(0.07, 0.07, 1.7, s * 0.9, 2.05, -1.55, CHROME, { seg: 8, ao: 0, noGround: true }); // exhaust stack
    b.rbox(0.5, 0.5, 0.04, 0.02, s * 0.75, 0.45, 4.15, 0xd23a2f, { ao: 0, noGround: true });
  }
  g.rbox(0.36, 0.14, 0.06, 0.03, -0.7, 0.9, 4.18, 0xff2a22);
  g.rbox(0.36, 0.14, 0.06, 0.03, 0.7, 0.9, 4.18, 0xff2a22);
  for (const sx of [-1, 1]) {
    wheel(b, sx * spec.track, spec.axles[0], spec.wheelR, spec.wheelW, lite);
    wheel(b, sx * spec.track, spec.axles[1], spec.wheelR, spec.wheelW, lite);
    wheel(b, sx * spec.track, spec.axles[2], spec.wheelR, spec.wheelW, lite);
  }
  snowLayer(b, 2.2, 5.8, 0, 3.7, 1.2, 0.2);
  snowOnBody(b, spec, 1.2);
}

const BUILDERS: Record<CarKind, (b: GeoBuilder, g: GeoBuilder, body: number, lite?: boolean) => void> = { sedan, suv, van, truck };

/** Stamps a car into existing builders (used for the parked cars lining the street). */
export function stampCar(b: GeoBuilder, g: GeoBuilder, kind: CarKind, body: number, x: number, z: number, yaw = 0, scale = 1): void {
  b.place(x, 0, z, yaw, scale, () => BUILDERS[kind](b, g, body, true));
}

const cache = new Map<string, { std: THREE.BufferGeometry; glow: THREE.BufferGeometry }>();

/** Cached geometry for one traffic vehicle (facing -Z, centred on the origin). */
export function vehicleGeometry(kind: CarKind, variant: number): { std: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const colorIdx = variant % PAL.carBodies.length;
  const key = `${kind}:${colorIdx}`;
  let hit = cache.get(key);
  if (!hit) {
    const b = new GeoBuilder();
    const g = b.g;
    BUILDERS[kind](b, g, PAL.carBodies[colorIdx]);
    hit = { std: b.build(), glow: g.build() };
    cache.set(key, hit);
  }
  return hit;
}

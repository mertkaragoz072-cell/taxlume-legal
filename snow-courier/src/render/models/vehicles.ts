import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';

export type CarKind = 'sedan' | 'suv' | 'van' | 'truck';

const DARK = 0x3a4050;
const SNOW = PAL.snow;

const shade = (c: number, f: number): THREE.Color => new THREE.Color(c).multiplyScalar(f);

function wheel(b: GeoBuilder, x: number, z: number, r: number, w = 0.3, lite = false): void {
  const side = Math.sign(x);
  if (lite) {
    b.cyl(r, r, w, x, r, z, PAL.tire, { rz: Math.PI / 2, seg: 8, ao: 0.1 });
    return;
  }
  b.cyl(r, r, w, x, r, z, PAL.tire, { rz: Math.PI / 2, seg: 14, ao: 0.1 });
  b.cyl(r * 0.55, r * 0.55, w + 0.03, x + side * 0.01, r, z, PAL.hub, { rz: Math.PI / 2, seg: 10, ao: 0 });
  b.cyl(r * 0.2, r * 0.2, w + 0.06, x + side * 0.02, r, z, 0x8a91a3, { rz: Math.PI / 2, seg: 6, ao: 0 });
}

/** Little snow drift sitting on top of something. */
function snowCap(b: GeoBuilder, w: number, d: number, x: number, y: number, z: number, h = 0.14): void {
  b.rbox(w, h, d, h * 0.45, x, y, z, SNOW, { ao: 0.08, noGround: true });
  b.sphere(h * 1.5, x + w * 0.2, y + h * 0.4, z - d * 0.15, SNOW, { sy: 0.45, ao: 0, noGround: true, seg: 6 });
}

function lights(g: GeoBuilder, halfW: number, y: number, zFront: number, zBack: number, size = 0.38): void {
  for (const sx of [-1, 1]) {
    g.rbox(size, 0.17, 0.07, 0.03, sx * halfW, y, zFront, 0xfff0b0);
    g.rbox(size, 0.17, 0.07, 0.03, sx * halfW, y, zBack, 0xff3a30);
  }
}

function sedan(b: GeoBuilder, g: GeoBuilder, body: number, lite = false): void {
  const c = body;
  const rs = lite ? 1 : 2;
  b.rbox(1.9, 0.62, 4.3, 0.26, 0, 0.58, 0, c, { rseg: rs });
  b.rbox(1.62, 0.62, 2.3, 0.26, 0, 1.18, 0.2, shade(c, 1.04), { rseg: rs });
  // Glass (a bit purple like the reference)
  for (const sx of [-1, 1]) b.rbox(0.05, 0.38, 1.9, 0.02, sx * 0.82, 1.22, 0.2, PAL.carGlass, { ao: 0, noGround: true });
  b.rbox(1.34, 0.4, 0.06, 0.02, 0, 1.2, -0.96, PAL.carGlass, { ao: 0, noGround: true });
  b.rbox(1.34, 0.4, 0.06, 0.02, 0, 1.2, 1.36, PAL.carGlass, { ao: 0, noGround: true });
  // Bumpers, grille, plate, mirrors
  b.rbox(1.86, 0.24, 0.22, 0.08, 0, 0.42, -2.12, DARK);
  b.rbox(1.86, 0.24, 0.22, 0.08, 0, 0.42, 2.12, DARK);
  b.rbox(0.8, 0.16, 0.05, 0.02, 0, 0.66, -2.16, DARK, { ao: 0 });
  b.rbox(0.5, 0.14, 0.04, 0.02, 0, 0.5, 2.24, 0xfff6dc, { ao: 0 });
  if (!lite) for (const sx of [-1, 1]) b.rbox(0.16, 0.14, 0.2, 0.05, sx * 1.0, 1.08, -0.65, shade(c, 0.9));
  // Wheels
  for (const sx of [-1, 1]) for (const z of [-1.4, 1.4]) wheel(b, sx * 0.88, z, 0.37, 0.3, lite);
  // Snow on roof, hood and trunk
  snowCap(b, 1.7, 2.34, 0, 1.54, 0.2, 0.16);
  snowCap(b, 1.74, 1.2, 0, 0.93, -1.45, 0.1);
  snowCap(b, 1.74, 0.9, 0, 0.93, 1.72, 0.1);
  lights(g, 0.68, 0.7, -2.16, 2.16);
}

function suv(b: GeoBuilder, g: GeoBuilder, body: number, lite = false): void {
  const c = body;
  const rs = lite ? 1 : 2;
  b.rbox(2.0, 0.8, 4.6, 0.2, 0, 0.74, 0, c, { rseg: rs });
  b.rbox(1.92, 0.8, 3.3, 0.18, 0, 1.52, 0.5, shade(c, 1.04), { rseg: rs });
  for (const sx of [-1, 1]) b.rbox(0.05, 0.46, 2.9, 0.02, sx * 0.97, 1.58, 0.5, PAL.carGlass, { ao: 0, noGround: true });
  b.rbox(1.62, 0.46, 0.06, 0.02, 0, 1.56, -1.14, PAL.carGlass, { ao: 0, noGround: true });
  b.rbox(1.62, 0.46, 0.06, 0.02, 0, 1.56, 2.17, PAL.carGlass, { ao: 0, noGround: true });
  b.rbox(2.0, 0.28, 0.24, 0.08, 0, 0.46, -2.3, DARK);
  b.rbox(2.0, 0.28, 0.24, 0.08, 0, 0.46, 2.3, DARK);
  b.rbox(0.9, 0.2, 0.05, 0.02, 0, 0.82, -2.33, DARK, { ao: 0 });
  // Spare wheel on the back (cute jeep detail)
  b.cyl(0.4, 0.4, 0.26, 0, 1.0, 2.46, PAL.tire, { rx: Math.PI / 2, seg: lite ? 8 : 14 });
  if (!lite) b.cyl(0.22, 0.22, 0.28, 0, 1.0, 2.47, PAL.hub, { rx: Math.PI / 2, seg: 10, ao: 0 });
  // Roof rack
  b.box(1.6, 0.05, 0.05, 0, 1.97, -0.3, DARK, { ao: 0 });
  b.box(1.6, 0.05, 0.05, 0, 1.97, 1.3, DARK, { ao: 0 });
  for (const sx of [-1, 1]) b.rbox(0.12, 0.1, 0.12, 0.03, sx * 0.97, 1.28, -1.05, shade(c, 0.9));
  for (const sx of [-1, 1]) for (const z of [-1.5, 1.5]) wheel(b, sx * 0.96, z, 0.44, 0.34, lite);
  snowCap(b, 1.96, 3.34, 0, 1.97, 0.5, 0.17);
  snowCap(b, 1.96, 1.3, 0, 1.16, -1.55, 0.1);
  lights(g, 0.7, 0.86, -2.33, 2.33, 0.36);
}

function van(b: GeoBuilder, g: GeoBuilder, body: number): void {
  const c = body;
  // Cargo box + short cab nose
  b.rbox(2.15, 2.05, 4.5, 0.3, 0, 1.55, 0.55, c);
  b.rbox(2.1, 1.35, 1.5, 0.28, 0, 1.0, -2.2, shade(c, 1.03));
  b.rbox(2.12, 0.34, 4.5, 0.12, 0, 0.62, 0.55, DARK);
  // Windshield + side windows on the cab
  b.rbox(1.7, 0.62, 0.06, 0.03, 0, 1.55, -1.5, PAL.carGlass, { ao: 0, noGround: true });
  for (const sx of [-1, 1]) b.rbox(0.05, 0.5, 0.9, 0.03, sx * 1.06, 1.45, -1.9, PAL.carGlass, { ao: 0, noGround: true });
  // Decorative stripe + rear door lines
  for (const sx of [-1, 1]) b.rbox(0.04, 0.3, 4.2, 0.02, sx * 1.09, 1.4, 0.6, PAL.snow, { ao: 0, noGround: true });
  b.box(0.05, 1.6, 0.04, 0, 1.6, 2.82, 0x2a2f3c, { ao: 0 });
  b.rbox(2.2, 0.28, 0.24, 0.08, 0, 0.45, -3.0, DARK);
  b.rbox(2.2, 0.28, 0.24, 0.08, 0, 0.45, 2.88, DARK);
  for (const sx of [-1, 1]) for (const z of [-2.0, 1.6]) wheel(b, sx * 0.98, z, 0.42, 0.32);
  snowCap(b, 2.1, 4.5, 0, 2.6, 0.55, 0.2);
  snowCap(b, 2.0, 1.3, 0, 1.7, -2.25, 0.1);
  lights(g, 0.7, 0.8, -2.97, 2.9, 0.36);
}

function truck(b: GeoBuilder, g: GeoBuilder, body: number): void {
  const c = body;
  b.rbox(2.25, 2.0, 2.3, 0.3, 0, 1.45, -3.0, c);
  b.rbox(2.3, 2.5, 5.7, 0.2, 0, 2.15, 1.35, 0xf2f4f8);
  b.rbox(2.3, 0.36, 8.2, 0.1, 0, 0.55, 0, DARK);
  b.rbox(2.34, 0.4, 5.72, 0.1, 0, 1.55, 1.35, shade(c, 1.0), { ao: 0 });
  b.rbox(1.8, 0.7, 0.06, 0.03, 0, 1.75, -4.1, PAL.carGlass, { ao: 0, noGround: true });
  for (const sx of [-1, 1]) b.rbox(0.05, 0.6, 1.2, 0.03, sx * 1.13, 1.7, -3.2, PAL.carGlass, { ao: 0, noGround: true });
  b.rbox(2.3, 0.3, 0.26, 0.08, 0, 0.5, -4.2, DARK);
  b.rbox(2.3, 0.3, 0.26, 0.08, 0, 0.5, 4.15, DARK);
  for (const sx of [-1, 1]) {
    wheel(b, sx * 1.0, -3.0, 0.5, 0.36);
    wheel(b, sx * 1.0, 1.9, 0.5, 0.36);
    wheel(b, sx * 1.0, 3.1, 0.5, 0.36);
  }
  snowCap(b, 2.3, 5.7, 0, 3.45, 1.35, 0.2);
  snowCap(b, 2.2, 2.2, 0, 2.5, -3.0, 0.12);
  lights(g, 0.8, 0.85, -4.18, 4.15, 0.36);
}

const BUILDERS: Record<CarKind, (b: GeoBuilder, g: GeoBuilder, body: number, lite?: boolean) => void> = {
  sedan,
  suv,
  van: (b, g, c) => van(b, g, c),
  truck: (b, g, c) => truck(b, g, c),
};

/** Stamps a car into existing builders (used for the parked cars lining the street). */
export function stampCar(
  b: GeoBuilder,
  g: GeoBuilder,
  kind: CarKind,
  body: number,
  x: number,
  z: number,
  yaw = 0,
  scale = 1,
): void {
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
    // Vans/trucks look better in work colours; keep the full range for cars.
    BUILDERS[kind](b, g, PAL.carBodies[colorIdx]);
    hit = { std: b.build(), glow: g.build() };
    cache.set(key, hit);
  }
  return hit;
}

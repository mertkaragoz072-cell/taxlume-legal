import * as THREE from 'three';
import { GeoBuilder, mergePair } from '../geom';
import { mats } from '../materials';
import { loft, orientOutward, type V3 } from './carloft';
import { fender, shell, stations, tyre, type Paint } from './bikeloft';
import { glbModel, type GlbModel } from './glb';
import { poseCourier, type CourierPose } from './pose';

const BASE = {
  teal: 0x2fb7a8,
  tealDark: 0x1f8f86,
  cream: 0xfdf3df,
  seat: 0x5a3b2c,
  metal: 0xc3cad6,
  tire: 0x2b2e38,
  jacket: 0xffb938,
  jacketShade: 0xf29a1e,
  fur: 0xffffff,
  helmet: 0xe2433f,
  skin: 0xffcba0,
  jeans: 0x3d5a99,
  boot: 0x6a4330,
  glove: 0x433840,
  crate: 0xf08a3c,
  crateRim: 0xffc27a,
  gift1: 0xd9433a,
  gift2: 0x2f9a58,
  ribbon: 0xffe27a,
  scarfA: 0x2f9a58,
  scarfB: 0xffffff,
  light: 0xfff2b8,
  tail: 0xff3b30,
};

type Pal = typeof BASE;

const WHEEL_R = 0.36;
const FRONT_Z = -0.82;
const REAR_Z = 0.62;
/** Where the rider's hips sit on the seat (bike-local). */
const HIP = new THREE.Vector3(0, 0.98, 0.42);

export interface Rider {
  /** Moves with the rider on the road; place this in the scene. */
  root: THREE.Group;
  /** Pitch / roll pivot (jumps, leaning into turns). */
  lean: THREE.Group;
  /** Rider torso group; tilts forward when ducking. */
  body: THREE.Group;
  steer: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  scarf: THREE.Group[];
  /** World-ish anchor (bike-local) for snow spray at the rear wheel. */
  sprayPoint: THREE.Vector3;
  /** Wheel radius, whether the front/rear groups spin (wheels do, skis and tracks do not), and the seat position. */
  wheelR: number;
  spins: boolean;
  hip: THREE.Vector3;
}

/** A wheel around the X axis: a profiled tyre, a rim with spokes, a hub and a brake disc. */
function wheelGeometry(C: Pal, R = WHEEL_R, knobby = false): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  const hw = knobby ? 0.105 : 0.1;
  b.add(tyre(R, hw), C.tire, 0, 0, 0, { rz: Math.PI / 2, ao: 0 });
  if (knobby) {
    // Off-road knobs: a row down the middle and a staggered pair on the shoulders.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.box(0.09, 0.055, 0.075, 0, Math.sin(a) * (R + 0.01), Math.cos(a) * (R + 0.01), C.tire, { rx: -a, ao: 0 });
      const a2 = a + Math.PI / 16;
      for (const sx of [-1, 1]) b.box(0.045, 0.055, 0.07, sx * 0.075, Math.sin(a2) * (R - 0.004), Math.cos(a2) * (R - 0.004), C.tire, { rx: -a2, ao: 0 });
    }
  }
  // Rim: a dark well, a bright ring on the outside and ten spokes standing proud of it.
  const rr = R - 0.11;
  b.cyl(rr, rr, 0.09, 0, 0, 0, 0xb4bccb, { rz: Math.PI / 2, ao: 0, seg: 16 });
  b.torus(rr - 0.01, 0.03, 0, 0, 0, C.metal, { ry: Math.PI / 2, ao: 0 });
  for (let i = 0; i < 5; i++) b.box(0.05, rr * 1.8, 0.04, 0, 0, 0, 0x3a3f4d, { rx: (i * Math.PI) / 5 + 0.3, ao: 0 });
  b.cyl(0.07, 0.07, 0.2, 0, 0, 0, C.cream, { rz: Math.PI / 2, ao: 0, seg: 8 });
  b.cyl(rr * 0.5, rr * 0.5, 0.012, 0.052, 0, 0, 0x6a7080, { rz: Math.PI / 2, ao: 0, seg: 14 });
  return b.build();
}

/** A delivery crate full of presents on a rear rack: slatted, strapped, with bows on the gifts. */
function crate(b: GeoBuilder, C: Pal, z: number, y: number): void {
  b.rbox(0.56, 0.05, 0.56, 0.02, 0, y, z, C.metal);
  b.rbox(0.62, 0.34, 0.62, 0.04, 0, y + 0.19, z, C.crate);
  b.rbox(0.66, 0.06, 0.66, 0.03, 0, y + 0.37, z, C.crateRim);
  // slats on the sides and the back, and a strap over the top
  for (const dy of [0.12, 0.25]) {
    b.box(0.64, 0.016, 0.014, 0, y + dy, z + 0.312, C.crateRim, { ao: 0, noGround: true });
    for (const sx of [-1, 1]) b.box(0.014, 0.016, 0.64, sx * 0.312, y + dy, z, C.crateRim, { ao: 0, noGround: true });
  }
  b.box(0.05, 0.016, 0.66, 0.2, y + 0.405, z, 0x3a3f4d, { ao: 0, noGround: true });
  b.rbox(0.3, 0.3, 0.3, 0.05, -0.12, y + 0.54, z, C.gift1);
  b.box(0.32, 0.06, 0.07, -0.12, y + 0.54, z, C.ribbon, { ao: 0 });
  b.box(0.07, 0.32, 0.32, -0.12, y + 0.54, z, C.ribbon, { ao: 0 });
  for (const sx of [-1, 1]) b.sphere(0.045, -0.12 + sx * 0.05, y + 0.71, z, C.ribbon, { sz: 0.6, sy: 0.7, ao: 0, seg: 6 });
  b.rbox(0.26, 0.24, 0.26, 0.05, 0.15, y + 0.5, z + 0.06, C.gift2);
  b.box(0.28, 0.05, 0.06, 0.15, y + 0.5, z + 0.06, C.cream, { ao: 0 });
  b.box(0.06, 0.26, 0.28, 0.15, y + 0.5, z + 0.06, C.cream, { ao: 0 });
  for (const sx of [-1, 1]) b.sphere(0.04, 0.15 + sx * 0.045, y + 0.64, z + 0.06, C.cream, { sz: 0.6, sy: 0.7, ao: 0, seg: 6 });
}

const paintOf = (C: Pal, over: Partial<Paint> = {}): Paint => ({ paint: C.teal, trim: C.tealDark, low: 0.26, ...over });

function scooterBody(C: Pal): { std: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.1;
  // One smooth shell: the leg shield rising at the front, the floor, and the rounded engine cover behind the seat.
  const hull = stations(
    -0.7,
    1.08,
    18,
    [[-0.7, 0.17], [-0.62, 0.27], [-0.45, 0.3], [-0.25, 0.27], [0, 0.3], [0.25, 0.37], [0.6, 0.37], [0.9, 0.31], [1.08, 0.2]],
    [[-0.7, 0.6], [-0.62, 1.02], [-0.5, 1.14], [-0.4, 1.12], [-0.33, 0.8], [-0.28, 0.46], [-0.05, 0.44], [0.05, 0.7], [0.2, 0.95], [0.5, 0.97], [0.85, 0.9], [1.08, 0.76]],
    [[-0.7, 0.42], [-0.45, 0.34], [-0.2, 0.32], [0.05, 0.36], [0.4, 0.46], [0.9, 0.6], [1.08, 0.62]],
    [-0.5, -0.4, -0.33, -0.28],
  );
  b.addPrebuilt(shell(hull, paintOf(C), { trimEdge: true }));
  // Seat
  b.addPrebuilt(
    shell(
      stations(0, 0.8, 8, [[0, 0.15], [0.1, 0.2], [0.45, 0.225], [0.8, 0.15]], [[0, 0.99], [0.2, 1.08], [0.5, 1.1], [0.8, 1.03]], [[0, 0.93], [0.8, 0.92]]),
      { paint: C.seat, trim: C.seat, low: 0.12 },
      { crown: 0.25 },
    ),
  );
  // Front mudguard over the wheel
  b.addPrebuilt(fender(FRONT_Z, WHEEL_R, WHEEL_R + 0.07, 0.15, 1.05, { paint: C.cream, low: 0.12 }));
  // Floor mat, a cream stripe along each flank, exhaust
  b.rbox(0.5, 0.03, 0.62, 0.01, 0, 0.455, -0.14, 0x2b2e38, { ao: 0, noGround: true });
  for (const sx of [-1, 1]) b.rbox(0.014, 0.03, 0.5, 0.007, sx * 0.372, 0.74, 0.5, C.cream, { ao: 0, noGround: true });
  b.cyl(0.06, 0.075, 0.66, 0.3, 0.5, 0.72, C.metal, { rx: Math.PI / 2, seg: 10 });
  b.cyl(0.045, 0.045, 0.05, 0.3, 0.5, 1.07, 0x3a3f4d, { rx: Math.PI / 2, seg: 8 });
  // Rear mudguard and tail, then the rack, crate, tail light and plate
  b.addPrebuilt(shell(stations(0.7, 1.24, 6, [[0.7, 0.17], [1.24, 0.12]], [[0.7, 0.8], [1.24, 0.84]], [[0.7, 0.62], [1.24, 0.7]]), { paint: C.cream, low: 0.1 }, { crown: 0.3 }));
  crate(b, C, 0.98, 0.99);
  g.rbox(0.2, 0.09, 0.05, 0.02, 0, 0.8, 1.245, C.tail);
  b.rbox(0.24, 0.11, 0.03, 0.01, 0, 0.71, 1.23, 0xf2f0e6, { ao: 0, noGround: true });
  return { std: b.build(), glow: g.build() };
}

function steerGeometry(C: Pal): { std: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.1;
  // Pivot is at the fork top (0, 1.0, -0.62).
  const py = 1.0;
  const pz = -0.62;
  // Forks down to the wheel, with a dark boot at the top of each
  for (const sx of [-1, 1]) {
    b.limb(0.032, { x: sx * 0.14, y: 0.34 - py, z: FRONT_Z - pz }, { x: sx * 0.14, y: 0.0, z: -0.02 }, C.metal);
    b.limb(0.048, { x: sx * 0.14, y: -0.02, z: -0.03 }, { x: sx * 0.14, y: -0.3, z: -0.1 }, 0x2b2e38);
  }
  b.cyl(0.055, 0.055, 0.2, 0, 0.06, 0, C.metal);
  // Bar with a body-coloured cowl over its middle, grips and brake levers
  b.cyl(0.04, 0.04, 0.84, 0, 0.2, 0, C.metal, { rz: Math.PI / 2, seg: 8 });
  b.sphere(0.2, 0, 0.17, 0.02, C.teal, { sx: 1.25, sy: 0.7, sz: 0.85, seg: 12 });
  b.rbox(0.2, 0.02, 0.1, 0.01, 0, 0.3, -0.02, 0x2b2e38, { ao: 0, noGround: true });
  for (const sx of [-1, 1]) {
    b.cyl(0.05, 0.05, 0.16, sx * 0.4, 0.2, 0, C.glove, { rz: Math.PI / 2, seg: 8 });
    b.limb(0.014, { x: sx * 0.34, y: 0.24, z: -0.06 }, { x: sx * 0.34, y: 0.26, z: -0.2 }, C.metal);
    // Round mirrors on stalks (as in the reference)
    b.limb(0.014, { x: sx * 0.34, y: 0.22, z: 0 }, { x: sx * 0.4, y: 0.52, z: 0.04 }, C.metal);
    b.cyl(0.085, 0.085, 0.025, sx * 0.4, 0.55, 0.05, C.metal, { rx: Math.PI / 2, seg: 14 });
    b.cyl(0.07, 0.07, 0.03, sx * 0.4, 0.55, 0.06, 0xa9d8ff, { rx: Math.PI / 2, seg: 14, ao: 0 });
  }
  // Headlight: a cream housing, a chrome ring and a glowing lens
  b.sphere(0.15, 0, 0.04, -0.17, C.cream, { sz: 0.8 });
  b.torus(0.105, 0.016, 0, 0.04, -0.295, C.metal, { ao: 0, noGround: true });
  g.sphere(0.1, 0, 0.04, -0.3, C.light, { sz: 0.45, seg: 10 });
  return { std: b.build(), glow: g.build() };
}

export type Hat = 'pompom' | 'santa' | 'antlers' | 'crown';
export type Vehicle = 'scooter' | 'moto' | 'snowmobile';

/** Where the rider sits and holds on, in bike-local coordinates. */
interface Seat {
  hip: THREE.Vector3;
  grip: THREE.Vector3;
  footY: number;
  footZ: number;
}

/** One slice of the puffer jacket: a rounded-square ring that bulges a little where a quilted band is. */
function jacketRing(cx: number, y: number, cz: number, hx: number, hz: number): V3[] {
  const pts: V3[] = [];
  const n = 14;
  const e = 2 / 2.6;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    pts.push([cx + Math.sign(c) * Math.pow(Math.abs(c), e) * hx, y, cz + Math.sign(sn) * Math.pow(Math.abs(sn), e) * hz]);
  }
  return pts;
}

/** The hat on the helmet. `at` turns the coordinates below (hip-relative, helmet centre at y+1.06) into the builder's space. */
function hatShapes(b: GeoBuilder, C: Pal, hat: Hat, at: (x: number, y: number, z: number) => THREE.Vector3, H: THREE.Vector3): void {
  const rim = at(0, H.y + 0.99, H.z - 0.04);
  if (hat === 'pompom' || hat === 'santa') b.torus(0.31, 0.07, rim.x, rim.y, rim.z, C.fur, { rx: Math.PI / 2 + 0.12, ao: 0 });
  if (hat === 'pompom') {
    const pom = at(0, H.y + 1.4, H.z + 0.14);
    b.sphere(0.11, pom.x, pom.y, pom.z, C.fur, { ao: 0, seg: 10 });
  } else if (hat === 'santa') {
    // A long floppy tip that drapes backwards, ending in a white bobble.
    const base = at(0, H.y + 1.28, H.z + 0.08);
    b.cone(0.3, 0.95, base.x, base.y + 0.1, base.z + 0.2, C.helmet, { rx: 1.15, seg: 10, ao: 0 });
    const tip = at(0, H.y + 1.15, H.z + 0.78);
    b.sphere(0.12, tip.x, tip.y, tip.z, C.fur, { ao: 0, seg: 10 });
  } else if (hat === 'antlers') {
    for (const sx of [-1, 1]) {
      const root = at(sx * 0.17, H.y + 1.34, H.z + 0.02);
      const tip = at(sx * 0.46, H.y + 1.86, H.z - 0.04);
      const mid = at(sx * 0.3, H.y + 1.62, H.z - 0.01);
      b.limb(0.045, root, tip, 0x8a5a3a, { ao: 0 });
      b.limb(0.035, mid, at(sx * 0.12, H.y + 1.78, H.z - 0.06), 0x8a5a3a, { ao: 0 });
      b.limb(0.035, mid, at(sx * 0.56, H.y + 1.6, H.z - 0.02), 0x8a5a3a, { ao: 0 });
      b.sphere(0.06, tip.x, tip.y, tip.z, 0xc9a07a, { ao: 0, seg: 6 });
    }
  } else {
    // Golden crown: a ring, five spikes and a ruby.
    const c = at(0, H.y + 1.3, H.z + 0.02);
    b.cyl(0.27, 0.3, 0.16, c.x, c.y, c.z, 0xffc93c, { seg: 14, ao: 0 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = at(Math.cos(a) * 0.24, H.y + 1.5, H.z + 0.02 + Math.sin(a) * 0.24);
      b.cone(0.07, 0.22, sp.x, sp.y, sp.z, 0xffd95a, { seg: 6, ao: 0 });
      b.sphere(0.04, sp.x, sp.y + 0.13, sp.z, 0xe0302a, { seg: 5, ao: 0 });
    }
    const gem = at(0, H.y + 1.3, H.z - 0.27);
    b.sphere(0.06, gem.x, gem.y, gem.z, 0xe0302a, { seg: 6, ao: 0 });
  }
}

/** A quilted puffer sleeve: a chain of overlapping pillows from `a` to `b`, in two shades that alternate like the quilting bands. */
function puffs(b: GeoBuilder, a: THREE.Vector3, to: THREE.Vector3, r: number, c1: number, c2: number): void {
  const n = Math.max(2, Math.ceil(a.distanceTo(to) / (r * 1.15)));
  const p = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    p.lerpVectors(a, to, (k + 0.5) / n);
    b.sphere(r * (k % 2 ? 0.96 : 1.04), p.x, p.y, p.z, k % 2 ? c2 : c1, { ao: 0, seg: 12, fine: true });
  }
}

/** The arms to the grips and the legs to the footrests (the same for the built-in rider and the Tripo courier). */
function limbs(b: GeoBuilder, C: Pal, seat: Seat, at: (x: number, y: number, z: number) => THREE.Vector3, H: THREE.Vector3): void {
  // Arms to the grips: padded sleeves with fur cuffs, and mittens with a thumb
  for (const sx of [-1, 1]) {
    const shoulder = at(sx * 0.34, H.y + 0.5, H.z - 0.1);
    const elbow = at(sx * 0.44, H.y + 0.34, H.z - 0.38);
    const hand = at(sx * seat.grip.x, seat.grip.y, seat.grip.z + 0.02);
    b.sphere(0.125, shoulder.x, shoulder.y, shoulder.z, C.jacket, { ao: 0, seg: 16, fine: true });
    puffs(b, shoulder, elbow, 0.105, C.jacket, C.jacketShade);
    b.sphere(0.112, elbow.x, elbow.y, elbow.z, C.jacketShade, { ao: 0, seg: 16, fine: true });
    puffs(b, elbow, hand, 0.097, C.jacketShade, C.jacket);
    const wrist = new THREE.Vector3().lerpVectors(elbow, hand, 0.82);
    b.sphere(0.1, wrist.x, wrist.y, wrist.z, C.fur, { ao: 0, seg: 16, sy: 0.7, fine: true });
    // the mitten: a rounded fist, a longer back of the hand and a thumb
    b.sphere(0.105, hand.x, hand.y, hand.z, C.glove, { seg: 18, ao: 0, fine: true, sz: 1.12 });
    b.sphere(0.05, hand.x - sx * 0.075, hand.y + 0.045, hand.z - 0.035, C.glove, { seg: 12, ao: 0, fine: true, sz: 1.2 });
  }
  // Legs: thigh to knee to boot on the footrest
  for (const sx of [-1, 1]) {
    const hip = at(sx * 0.2, H.y, H.z);
    const knee = at(sx * 0.27, H.y + 0.06, H.z - 0.5);
    const foot = at(sx * 0.27, seat.footY, seat.footZ);
    b.limb(0.13, hip, knee, C.jeans, { ao: 0, seg: 14 });
    b.sphere(0.125, knee.x, knee.y, knee.z, C.jeans, { ao: 0, seg: 16, fine: true });
    b.limb(0.105, knee, foot, C.jeans, { ao: 0, seg: 14 });
    // boots: a soft upper with a fur cuff, a darker sole and a rounded toe
    b.rbox(0.2, 0.15, 0.34, 0.06, foot.x, foot.y - 0.02, foot.z - 0.06, C.boot, { ao: 0 });
    b.rbox(0.215, 0.04, 0.38, 0.015, foot.x, foot.y - 0.1, foot.z - 0.07, 0x2b2e38, { ao: 0 });
    b.sphere(0.1, foot.x, foot.y - 0.03, foot.z - 0.22, C.boot, { ao: 0, sy: 0.8, seg: 14, fine: true });
    const cuff = new THREE.Vector3().lerpVectors(knee, foot, 0.9);
    b.sphere(0.11, cuff.x, cuff.y, cuff.z, C.fur, { ao: 0, sy: 0.6, seg: 14, fine: true });
  }
}

function riderGeometry(C: Pal, seat: Seat, hat: Hat): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  // Everything is positioned relative to the hip pivot.
  const H = seat.hip;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y - H.y, z - H.z);

  // Puffer jacket: a quilted torso, lofted from the waist to the shoulders, leaning towards the bars.
  const bands = 4;
  const per = 2;
  const rings: V3[][] = [];
  for (let i = 0; i <= bands * per; i++) {
    const t = i / (bands * per);
    const bump = i % per === 1 ? 0.03 : 0; // each quilted band swells in the middle
    const chest = Math.sin(Math.PI * (0.15 + 0.7 * t));
    const hx = 0.255 + 0.06 * chest + bump;
    const hz = 0.2 + 0.045 * chest + bump * 0.7;
    const y = H.y + 0.03 + 0.64 * t;
    const cz = H.z - 0.03 - 0.12 * t;
    const p = jacketRing(0, y, cz, hx, hz);
    rings.push(p.map(([x, yy, z]): V3 => [x, yy - H.y, z - H.z]));
  }
  const jacketTint = (kind: string): THREE.Color => new THREE.Color(kind === 'trim' ? C.jacketShade : C.jacket);
  b.addPrebuilt(
    loft({
      rings: orientOutward(rings),
      kind: (i) => (Math.floor(i / per) % 2 === 0 ? 'paint' : 'trim'),
      color: (k) => jacketTint(k),
      capFront: 'trim',
      capBack: 'paint',
      capAlong: true,
    }),
  );
  // A hood bunched behind the neck and the fur collar
  const hood = at(0, H.y + 0.66, H.z + 0.02);
  b.sphere(0.2, hood.x, hood.y, hood.z, C.jacketShade, { sz: 0.7, sy: 0.7, ao: 0, seg: 10 });
  const col = at(0, H.y + 0.65, H.z - 0.08);
  b.torus(0.2, 0.085, col.x, col.y, col.z, C.fur, { rx: Math.PI / 2, ao: 0 });
  // The scarf wound twice round the neck, with its knot at the back right (the tails start there, see createRider)
  b.torus(0.215, 0.062, col.x, col.y - 0.07, col.z, C.scarfA, { rx: Math.PI / 2, ao: 0 });
  b.torus(0.205, 0.05, col.x, col.y - 0.13, col.z + 0.01, C.scarfB, { rx: Math.PI / 2, ao: 0 });
  const knot = at(0.13, H.y + 0.58, H.z + 0.12);
  b.sphere(0.075, knot.x, knot.y, knot.z, C.scarfA, { sy: 0.85, seg: 7, ao: 0 });
  // Head + face mask (sticks out of the helmet so the face reads from the front)
  const hd = at(0, H.y + 0.94, H.z - 0.08);
  b.sphere(0.3, hd.x, hd.y, hd.z, C.skin, { seg: 16 });
  const fm = at(0, H.y + 0.91, H.z - 0.14);
  b.sphere(0.25, fm.x, fm.y, fm.z, C.skin, { seg: 14, sz: 0.9 });
  for (const sx of [-1, 1]) {
    b.sphere(0.055, fm.x + sx * 0.105, fm.y + 0.05, fm.z - 0.2, 0x2a2230, { sz: 0.6, sy: 1.2, ao: 0, seg: 8 });
    b.sphere(0.018, fm.x + sx * 0.115, fm.y + 0.075, fm.z - 0.245, 0xffffff, { ao: 0, seg: 5 });
    b.sphere(0.055, fm.x + sx * 0.17, fm.y - 0.06, fm.z - 0.15, 0xff9a8a, { sz: 0.5, ao: 0, seg: 8 });
  }
  b.sphere(hat === 'antlers' ? 0.075 : 0.045, fm.x, fm.y - 0.02, fm.z - 0.235, hat === 'antlers' ? 0xe0302a : 0xffb089, { ao: 0, seg: 8 });
  // Helmet: a dome over the top and back of the head, a flared neck guard, ear pads, a stripe and a chin strap
  const hm = at(0, H.y + 1.06, H.z + 0.04);
  b.sphere(0.36, hm.x, hm.y, hm.z, C.helmet, { sy: 0.92, seg: 18, ao: 0.1 });
  b.sphere(0.368, hm.x, hm.y + 0.004, hm.z, C.cream, { sy: 0.92, sx: 0.15, seg: 14, ao: 0 });
  const nape = at(0, H.y + 0.84, H.z + 0.2);
  b.sphere(0.22, nape.x, nape.y, nape.z, C.helmet, { sz: 0.7, sy: 0.7, seg: 10, ao: 0.1 });
  for (const sx of [-1, 1]) {
    const ear = at(sx * 0.3, H.y + 0.92, H.z - 0.06);
    b.sphere(0.075, ear.x, ear.y, ear.z, 0x2e3340, { sx: 0.55, seg: 8, ao: 0 });
    b.limb(0.014, at(sx * 0.27, H.y + 0.86, H.z - 0.1), at(sx * 0.1, H.y + 0.7, H.z - 0.24), 0x2e3340, { ao: 0 });
  }
  hatShapes(b, C, hat, at, H);
  limbs(b, C, seat, at, H);
  return b.build();
}

/** The hats for the Tripo courier: the same shapes, moved onto the model's helmet. */
function modelHat(C: Pal, hat: Hat, model: GlbModel, pose?: CourierPose): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  hatShapes(b, C, hat, (x, y, z) => new THREE.Vector3(x, y, z), new THREE.Vector3());
  const g = b.build();
  // the hats were made for a helmet centred at (0, 1.06, 0.04) with a radius of 0.36
  const head = model.headPos ?? new THREE.Vector3(0, 1.06, 0.04);
  g.translate(0, -1.06, -0.04);
  g.scale(model.headScale, model.headScale, model.headScale);
  g.translate(head.x, head.y, head.z);
  if (pose) {
    // the courier is turned to face ahead and moved onto the middle line: the hat goes with the head
    const [px, pz] = pose.pivot ?? [0, 0];
    g.translate(-px, 0, -pz);
    g.rotateY(pose.yaw ?? 0);
    g.translate(px + pose.shiftX, 0, pz);
  }
  return g;
}

interface Machine {
  wheelR: number;
  frontZ: number;
  rearZ: number;
  steerPivot: THREE.Vector3;
  seat: Seat;
  /** Wheels turn; skis and tracks do not. */
  spins: boolean;
  body: { std: THREE.BufferGeometry; glow: THREE.BufferGeometry };
  steer: { std: THREE.BufferGeometry; glow: THREE.BufferGeometry };
  front: THREE.BufferGeometry;
  rear: THREE.BufferGeometry;
  /** A model made by Tripo. When there is one, `body` only holds the parts added in code (the delivery crate) and the rest of the machine is the model. */
  model?: GlbModel;
}

/** Where a Tripo model sits the rider, the delivery crate and the tail light (bike-local, metres). */
interface ModelFit {
  seat: Seat;
  /** Only for a model without wheel nodes (skis and a track): where the "wheels" are for the effects, and the wheel radius. */
  fixed?: { wheelR: number; frontZ: number; rearZ: number };
  crate: { z: number; y: number };
  tail: { y: number; z: number };
}

const FITS: Record<Vehicle, ModelFit> = {
  scooter: {
    seat: { hip: new THREE.Vector3(0, 0.9, 0.3), grip: new THREE.Vector3(0.38, 1.36, -0.5), footY: 0.4, footZ: -0.15 },
    crate: { z: 0.86, y: 0.9 },
    tail: { y: 0.62, z: 0.93 },
  },
  snowmobile: {
    seat: { hip: new THREE.Vector3(0, 0.93, 0.55), grip: new THREE.Vector3(0.42, 1.18, -0.3), footY: 0.52, footZ: 0.15 },
    fixed: { wheelR: 0.34, frontZ: -0.95, rearZ: 0.85 },
    crate: { z: 1.1, y: 0.93 },
    tail: { y: 0.85, z: 1.38 },
  },
  moto: {
    seat: { hip: new THREE.Vector3(0, 1.1, 0.25), grip: new THREE.Vector3(0.45, 1.42, -0.45), footY: 0.5, footZ: 0.1 },
    crate: { z: 0.78, y: 1.18 },
    tail: { y: 1.12, z: 0.97 },
  },
};

/**
 * A machine made by Tripo (public/models/<name>.glb). The crate and the tail light stay procedural; the wheels are
 * separate pieces and spin.
 */
function machineFromModel(C: Pal, model: GlbModel, fit: ModelFit): Machine {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.1;
  crate(b, C, fit.crate.z, fit.crate.y);
  g.rbox(0.2, 0.09, 0.05, 0.02, 0, fit.tail.y, fit.tail.z, C.tail);
  const none = (): THREE.BufferGeometry => new THREE.BufferGeometry();
  return {
    wheelR: fit.fixed ? fit.fixed.wheelR : model.frontPos.y,
    frontZ: fit.fixed ? fit.fixed.frontZ : model.frontPos.z,
    rearZ: fit.fixed ? fit.fixed.rearZ : model.rearPos.z,
    steerPivot: new THREE.Vector3(0, fit.seat.grip.y - 0.3, fit.seat.grip.z),
    seat: fit.seat,
    spins: !fit.fixed,
    body: { std: b.build(), glow: g.build() },
    steer: { std: none(), glow: none() },
    front: none(),
    rear: none(),
    model,
  };
}

function scooter(C: Pal): Machine {
  const model = glbModel('scooter');
  if (model) return machineFromModel(C, model, FITS.scooter);
  return {
    wheelR: WHEEL_R,
    frontZ: FRONT_Z,
    rearZ: REAR_Z,
    steerPivot: new THREE.Vector3(0, 1.0, -0.62),
    seat: { hip: HIP, grip: new THREE.Vector3(0.4, 1.2, -0.62), footY: 0.46, footZ: -0.28 },
    spins: true,
    body: scooterBody(C),
    steer: steerGeometry(C),
    front: wheelGeometry(C),
    rear: wheelGeometry(C),
  };
}

/** A knobbly off-road bike, like the one in the reference shots: taller, narrower, wider bars. */
function moto(C: Pal): Machine {
  const model = glbModel('moto');
  if (model) return machineFromModel(C, model, FITS.moto);
  const R = 0.43;
  const frontZ = -0.98;
  const rearZ = 0.74;
  const paint = paintOf(C);
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.12;
  // Fuel tank and radiator shrouds, seat, tail section, mudguard: smooth shells
  b.addPrebuilt(shell(stations(-0.74, 0.08, 10, [[-0.74, 0.1], [-0.55, 0.19], [-0.3, 0.21], [0.08, 0.13]], [[-0.74, 1.0], [-0.5, 1.16], [-0.2, 1.18], [0.08, 1.08]], [[-0.74, 0.86], [0.08, 0.84]]), paint, { crown: 0.2 }));
  b.addPrebuilt(shell(stations(-0.8, -0.1, 7, [[-0.8, 0.14], [-0.6, 0.27], [-0.1, 0.23]], [[-0.8, 0.96], [-0.5, 1.1], [-0.1, 1.05]], [[-0.8, 0.76], [-0.1, 0.8]]), paint, { crown: 0.15 }));
  b.addPrebuilt(shell(stations(0.02, 1.0, 10, [[0.02, 0.1], [0.3, 0.18], [0.7, 0.18], [1.0, 0.12]], [[0.02, 1.06], [0.3, 1.1], [0.7, 1.1], [1.0, 1.02]], [[0.02, 0.96], [1.0, 0.9]]), { paint: C.seat, trim: C.seat, low: 0.1 }, { crown: 0.25 }));
  b.addPrebuilt(shell(stations(0.8, 1.32, 6, [[0.8, 0.14], [1.32, 0.1]], [[0.8, 0.99], [1.32, 1.12]], [[0.8, 0.9], [1.32, 1.06]]), paint, { crown: 0.3 }));
  b.addPrebuilt(fender(frontZ, R, R + 0.11, 0.11, 0.95, paint, 0.035));
  // Frame, engine, swing arm, shock, skid plate
  b.limb(0.032, { x: 0, y: 1.0, z: -0.62 }, { x: 0, y: 0.6, z: -0.1 }, C.metal);
  b.limb(0.032, { x: 0, y: 0.98, z: -0.5 }, { x: 0, y: 0.95, z: 0.2 }, C.metal);
  b.limb(0.03, { x: 0, y: 0.6, z: -0.1 }, { x: 0, y: 0.56, z: 0.34 }, C.metal);
  b.box(0.3, 0.32, 0.44, 0, 0.55, 0.04, 0x8d95a6, { ao: 0.12 });
  b.cyl(0.13, 0.13, 0.34, 0, 0.62, -0.1, 0xa9b0c0, { rz: Math.PI / 2, seg: 10, ao: 0.1 });
  b.rbox(0.22, 0.04, 0.55, 0.015, 0, 0.35, 0.02, 0x3a3f4d, { ao: 0 });
  for (const sx of [-1, 1]) b.limb(0.035, { x: sx * 0.12, y: 0.5, z: 0.3 }, { x: sx * 0.1, y: R, z: rearZ }, C.metal);
  b.limb(0.032, { x: 0, y: 0.92, z: 0.62 }, { x: 0, y: 0.56, z: 0.36 }, 0xd9a82a);
  b.cyl(0.04, 0.04, 0.3, 0, 0.74, 0.5, 0xd9a82a, { rx: -0.9, seg: 8, ao: 0 });
  // Exhaust: header pipe and a long silencer
  b.limb(0.04, { x: 0.15, y: 0.62, z: -0.2 }, { x: 0.27, y: 0.6, z: 0.18 }, C.metal);
  b.cyl(0.065, 0.075, 0.7, 0.28, 0.66, 0.66, 0xb9c0cd, { rx: Math.PI / 2, seg: 10 });
  b.cyl(0.048, 0.048, 0.04, 0.28, 0.66, 1.02, 0x3a3f4d, { rx: Math.PI / 2, seg: 8 });
  // Side number boards
  for (const sx of [-1, 1]) b.rbox(0.014, 0.2, 0.3, 0.01, sx * 0.19, 0.85, 0.66, C.cream, { ao: 0, noGround: true });
  crate(b, C, 0.98, 1.0);
  b.rbox(0.2, 0.1, 0.04, 0.015, 0, 0.82, 1.32, C.cream, { ao: 0, noGround: true });
  g.rbox(0.18, 0.09, 0.05, 0.02, 0, 0.94, 1.36, C.tail);

  const s = new GeoBuilder();
  const sg = s.g;
  s.groundAO = 0.1;
  const py = 1.12;
  const pz = -0.7;
  for (const sx of [-1, 1]) {
    // gold upper tubes, silver lower legs
    s.limb(0.042, { x: sx * 0.13, y: -0.02, z: 0 }, { x: sx * 0.125, y: -0.4, z: -0.12 }, 0xd9a82a);
    s.limb(0.03, { x: sx * 0.125, y: -0.4, z: -0.12 }, { x: sx * 0.12, y: R - py, z: frontZ - pz }, C.metal);
  }
  s.rbox(0.34, 0.07, 0.09, 0.02, 0, -0.02, 0, 0x3a3f4d, { ao: 0 });
  s.cyl(0.035, 0.035, 0.98, 0, 0.26, 0, C.metal, { rz: Math.PI / 2, seg: 8 });
  s.cyl(0.03, 0.03, 0.3, 0, 0.12, 0, C.metal, { rz: 0, seg: 8 });
  for (const sx of [-1, 1]) {
    s.cyl(0.05, 0.05, 0.18, sx * 0.5, 0.26, 0, C.glove, { rz: Math.PI / 2, seg: 8 });
    // hand guards
    s.limb(0.02, { x: sx * 0.42, y: 0.28, z: 0 }, { x: sx * 0.44, y: 0.3, z: -0.18 }, C.teal);
    s.limb(0.02, { x: sx * 0.58, y: 0.26, z: -0.02 }, { x: sx * 0.5, y: 0.28, z: -0.2 }, C.teal);
  }
  // Number plate with the headlight
  s.rbox(0.3, 0.26, 0.04, 0.02, 0, -0.06, -0.3, C.cream, { ao: 0, noGround: true });
  s.rbox(0.18, 0.06, 0.05, 0.02, 0, 0.02, -0.32, C.tail, { ao: 0, noGround: true });
  sg.sphere(0.09, 0, -0.04, -0.33, C.light, { sz: 0.5, seg: 8 });
  return {
    wheelR: R,
    frontZ,
    rearZ,
    steerPivot: new THREE.Vector3(0, py, pz),
    seat: { hip: new THREE.Vector3(0, 1.12, 0.38), grip: new THREE.Vector3(0.5, 1.38, -0.7), footY: 0.52, footZ: 0.0 },
    spins: true,
    body: { std: b.build(), glow: g.build() },
    steer: { std: s.build(), glow: sg.build() },
    front: wheelGeometry(C, R, true),
    rear: wheelGeometry(C, R, true),
  };
}

/** A snowmobile: a smooth hull, a curved windscreen, skis in front and a chunky track behind. */
function snowmobile(C: Pal): Machine {
  const model = glbModel('snowmobile');
  if (model) return machineFromModel(C, model, FITS.snowmobile);
  const paint = paintOf(C);
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.12;
  b.addPrebuilt(
    shell(
      stations(
        -1.72,
        1.45,
        20,
        [[-1.72, 0.15], [-1.55, 0.3], [-1.2, 0.42], [-0.8, 0.47], [0, 0.5], [0.9, 0.5], [1.45, 0.4]],
        [[-1.72, 0.5], [-1.5, 0.62], [-1.1, 0.72], [-0.8, 0.8], [-0.55, 0.84], [-0.3, 0.8], [0.2, 0.84], [1, 0.86], [1.45, 0.78]],
        [[-1.72, 0.46], [-1.2, 0.4], [0, 0.4], [1.45, 0.5]],
      ),
      paint,
      { crown: 0.14, trimEdge: true },
    ),
  );
  // Curved windscreen
  b.addPrebuilt(shell(stations(-0.98, -0.6, 6, [[-0.98, 0.3], [-0.6, 0.27]], [[-0.98, 0.84], [-0.6, 1.3]], [[-0.98, 0.8], [-0.6, 1.27]]), { paint: 0xcfeaff, low: 0 }, { crown: 0.6 }));
  // Seat, hood vents, side stripes
  b.addPrebuilt(shell(stations(0.1, 1.05, 9, [[0.1, 0.2], [0.4, 0.26], [1.05, 0.2]], [[0.1, 0.95], [0.5, 1.0], [1.05, 0.96]], [[0.1, 0.85], [1.05, 0.86]]), { paint: C.seat, trim: C.seat, low: 0.1 }, { crown: 0.25 }));
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.box(0.18, 0.02, 0.07, sx * 0.18, 0.87 - i * 0.012, -1.0 + i * 0.12, 0x1f232b, { ao: 0, noGround: true, rx: -0.12 });
    b.rbox(0.05, 0.1, 1.5, 0.02, sx * 0.495, 0.64, 0.0, C.cream, { ao: 0, noGround: true });
  }
  b.rbox(0.84, 0.3, 1.2, 0.12, 0, 0.46, 0.8, 0x3a4050);
  crate(b, C, 1.25, 0.95);
  g.rbox(0.2, 0.09, 0.05, 0.02, 0, 0.75, 1.9, C.tail);
  for (const sx of [-1, 1]) {
    b.torus(0.105, 0.018, sx * 0.26, 0.68, -1.6, C.metal, { ao: 0, noGround: true, rx: 0.1 });
    g.sphere(0.1, sx * 0.26, 0.68, -1.62, C.light, { sz: 0.5, seg: 8 });
  }

  const s = new GeoBuilder();
  s.groundAO = 0.1;
  const py = 1.0;
  const pz = -0.6;
  s.cyl(0.05, 0.05, 0.3, 0, 0.02, 0, C.metal, { seg: 8 });
  s.cyl(0.035, 0.035, 0.84, 0, 0.2, 0, C.metal, { rz: Math.PI / 2, seg: 8 });
  s.sphere(0.17, 0, 0.14, 0.04, C.tealDark, { sx: 1.4, sy: 0.6, sz: 0.9, seg: 10 });
  for (const sx of [-1, 1]) s.cyl(0.05, 0.05, 0.16, sx * 0.42, 0.2, 0, C.glove, { rz: Math.PI / 2, seg: 8 });

  // Skis: smooth runners with curled noses, joined to the hull by struts. Built around the front axle point.
  const ski = new GeoBuilder();
  ski.groundAO = 0.1;
  const skiPaint: Paint = { paint: 0xd9433a, low: 0.2 };
  for (const sx of [-1, 1]) {
    const zs = stations(-0.9, 0.5, 12, [[-0.9, 0.06], [-0.5, 0.09], [0.5, 0.09]], [[-0.9, 0.3], [-0.78, 0.22], [-0.55, 0.09], [-0.4, 0.07], [0.5, 0.07]], [[-0.9, 0.24], [-0.78, 0.16], [-0.55, 0.0], [-0.4, 0], [0.5, 0]]);
    const geo = shell(zs, skiPaint, { crown: 0.3 });
    geo.translate(sx * 0.55, 0, 0);
    ski.addPrebuilt(geo);
    ski.limb(0.04, { x: sx * 0.55, y: 0.06, z: 0.25 }, { x: sx * 0.34, y: 0.52, z: 0.6 }, C.metal);
    ski.limb(0.03, { x: sx * 0.55, y: 0.06, z: -0.1 }, { x: sx * 0.3, y: 0.5, z: 0.45 }, C.metal);
  }
  // Track: two rubber belts with tread blocks, built around the rear axle point.
  const trk = new GeoBuilder();
  trk.groundAO = 0.1;
  for (const sx of [-1, 1]) {
    trk.rbox(0.3, 0.26, 1.35, 0.1, sx * 0.34, 0.0, 0.0, 0x262a33);
    for (let i = 0; i < 9; i++) trk.box(0.32, 0.05, 0.09, sx * 0.34, -0.14, -0.6 + i * 0.15, 0x3a4050, { ao: 0 });
    for (const dz of [-0.45, 0, 0.45]) trk.cyl(0.07, 0.07, 0.32, sx * 0.34, -0.02, dz, C.metal, { rz: Math.PI / 2, seg: 8, ao: 0 });
  }
  return {
    wheelR: 0.34,
    frontZ: -0.95,
    rearZ: 0.85,
    steerPivot: new THREE.Vector3(0, py, pz),
    seat: { hip: new THREE.Vector3(0, 0.96, 0.5), grip: new THREE.Vector3(0.42, 1.2, -0.58), footY: 0.46, footZ: -0.4 },
    spins: false,
    body: { std: b.build(), glow: g.build() },
    steer: { std: s.build(), glow: new THREE.BufferGeometry() },
    front: ski.build(),
    rear: trk.build(),
  };
}

const MACHINES: Record<Vehicle, (C: Pal) => Machine> = { scooter, moto, snowmobile };

/** Length of one piece of a scarf tail (m) and how many pieces the long and the short tail have. */
const SCARF_SEG = 0.13;
const SCARF_TAILS = [4, 3];

/**
 * One piece of a knitted scarf tail: a stripe of a flat band that narrows a little towards the tip. The last piece
 * ends in a fringe. Built along +Z from its pivot at the origin. The tails are short (about 0.5 m and 0.4 m): they
 * must end before the delivery crate behind the rider.
 */
function scarfSegment(i: number, n: number, A: number, B: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  const w = 0.2 - (i / n) * 0.035;
  // one stripe per piece: the colours alternate along the whole tail
  b.box(w, 0.045, SCARF_SEG, 0, 0, SCARF_SEG / 2, i % 2 === 0 ? A : B, { ao: 0, noGround: true });
  if (i === n - 1) {
    for (let k = 0; k < 5; k++) b.box(0.018, 0.02, 0.07, -w / 2 + 0.02 + (k * (w - 0.04)) / 4, 0, SCARF_SEG + 0.035, k % 2 ? B : A, { ao: 0, noGround: true });
  }
  return b.build();
}

export interface RiderLook {
  teal?: number;
  tealDark?: number;
  jacket?: number;
  jacketShade?: number;
  helmet?: number;
  vehicle?: Vehicle;
  hat?: Hat;
}

/** How the Tripo courier is re-posed (see pose.ts): untwisted, arms and legs cut away (they are built in code). */
const COURIER_POSE: CourierPose = { twist: 0.45, shiftX: -0.073, yaw: -0.34, pivot: [0.073, -0.189], cutY: -0.1, halfW: 0.3, frontZ: -0.4 };

/** Builds the rider on their machine, facing -Z, standing on the road at the origin. */
export function createRider(look: RiderLook = {}): Rider {
  const { vehicle = 'scooter', hat = 'pompom', ...palette } = look;
  const C: Pal = { ...BASE, ...palette };
  const m = MACHINES[vehicle](C);
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);

  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material = mats.std): THREE.Mesh => {
    const mm = new THREE.Mesh(geo, mat);
    mm.castShadow = true;
    return mm;
  };

  // Painted bodywork is glossy (the sky and the snow slide over it); cloth and rubber stay matte.
  lean.add(mesh(mergePair(m.body.std, m.body.glow), mats.car));

  const frontWheel = new THREE.Group();
  frontWheel.position.set(0, m.spins ? m.wheelR : 0.1, m.frontZ);
  const rearWheel = new THREE.Group();
  rearWheel.position.set(0, m.spins ? m.wheelR : 0.3, m.rearZ);
  const steer = new THREE.Group();
  steer.position.copy(m.steerPivot);
  if (m.model) {
    // The model's own texture carries the colours; the outfit tints it (cream paint × colour), black rubber and seat stay dark.
    const tint = new THREE.Color(C.teal);
    const mat = new THREE.MeshStandardMaterial({ map: m.model.map, color: tint, roughness: 0.5, metalness: 0.05, envMapIntensity: 1.1 });
    lean.add(mesh(m.model.body, mat));
    if (m.model.front) {
      frontWheel.position.copy(m.model.frontPos);
      frontWheel.add(mesh(m.model.front, mat));
    }
    if (m.model.rear) {
      rearWheel.position.copy(m.model.rearPos);
      rearWheel.add(mesh(m.model.rear, mat));
    }
  } else {
    frontWheel.add(mesh(m.front));
    rearWheel.add(mesh(m.rear));
    steer.add(mesh(mergePair(m.steer.std, m.steer.glow), mats.car));
  }
  lean.add(frontWheel, rearWheel, steer);

  const body = new THREE.Group();
  body.position.copy(m.seat.hip);
  const courier = glbModel('rider');
  if (courier && courier.jacket && courier.helmet) {
    // The Tripo courier: the jacket and the helmet are grey in the texture, so the outfit's colour tints them.
    const part = (geo: THREE.BufferGeometry, color: number): THREE.Mesh =>
      mesh(geo, new THREE.MeshStandardMaterial({ map: courier.map, color, roughness: 0.8, metalness: 0 }));
    const posed = poseCourier({ body: courier.body, jacket: courier.jacket, helmet: courier.helmet }, COURIER_POSE);
    const lb = new GeoBuilder();
    lb.groundAO = 0;
    const H = m.seat.hip;
    limbs(lb, C, m.seat, (x, y, z) => new THREE.Vector3(x, y - H.y, z - H.z), H);
    body.add(part(posed.body, 0xffffff), part(posed.jacket, C.jacket), part(posed.helmet, C.helmet), mesh(modelHat(C, hat, courier, COURIER_POSE)), mesh(lb.build()));
  } else {
    body.add(mesh(riderGeometry(C, m.seat, hat)));
  }
  lean.add(body);

  // Two scarf tails (a long and a short one) from the knot at the back of the neck: chains of short pieces that the
  // player view lets stream in the wind, hang when the bike stands, and swing with the lateral motion.
  const scarf: THREE.Group[] = [];
  SCARF_TAILS.forEach((n, chain) => {
    let parent: THREE.Object3D = body;
    for (let i = 0; i < n; i++) {
      const seg = new THREE.Group();
      seg.add(mesh(scarfSegment(i, n, C.scarfA, C.scarfB)));
      if (i === 0) seg.position.set(chain === 0 ? 0.13 : 0.03, chain === 0 ? 0.58 : 0.55, 0.15);
      else seg.position.set(0, 0, SCARF_SEG);
      seg.userData = { chain, i, n };
      parent.add(seg);
      scarf.push(seg);
      parent = seg;
    }
  });

  return {
    root,
    lean,
    body,
    steer,
    frontWheel,
    rearWheel,
    scarf,
    sprayPoint: new THREE.Vector3(0, 0.15, m.rearZ + 0.3),
    wheelR: m.wheelR,
    spins: m.spins,
    hip: m.seat.hip.clone(),
  };
}

export const WHEEL_RADIUS = WHEEL_R;

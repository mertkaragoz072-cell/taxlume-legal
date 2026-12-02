import * as THREE from 'three';
import { GeoBuilder, mergePair } from '../geom';
import { mats } from '../materials';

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
  glove: 0x3a3f4d,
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

function wheelGeometry(C: Pal, R = WHEEL_R, knobby = false): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  // Tyre: chunky torus around the X axis.
  b.torus(R - 0.09, 0.095, 0, 0, 0, C.tire, { ry: Math.PI / 2, ao: 0 });
  if (knobby) {
    // Off-road knobs all round the tread.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      b.box(0.17, 0.09, 0.09, 0, Math.sin(a) * (R + 0.01), Math.cos(a) * (R + 0.01), C.tire, { rx: -a, ao: 0 });
    }
  }
  // Rim + hub caps
  b.cyl(R * 0.55, R * 0.55, 0.14, 0, 0, 0, C.metal, { rz: Math.PI / 2, ao: 0, seg: 14 });
  b.cyl(0.07, 0.07, 0.2, 0, 0, 0, C.cream, { rz: Math.PI / 2, ao: 0, seg: 8 });
  // Spokes (so the spin reads)
  for (let i = 0; i < 4; i++) {
    b.box(0.06, R * 1.0, 0.045, 0, 0, 0, C.teal, { rx: (i * Math.PI) / 4, ao: 0 });
  }
  return b.build();
}

function bikeGeometry(C: Pal): { std: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.15;
  // Rear pod (engine cover)
  b.rbox(0.74, 0.62, 1.0, 0.27, 0, 0.66, 0.45, C.teal, { rseg: 3 });
  // Floor board + leg shield
  b.rbox(0.56, 0.12, 0.8, 0.05, 0, 0.36, -0.12, C.tealDark);
  b.rbox(0.62, 0.86, 0.2, 0.1, 0, 0.8, -0.52, C.teal, { rx: -0.22, rseg: 2 });
  // Front fender over the wheel
  b.rbox(0.3, 0.1, 0.66, 0.05, 0, 0.74, FRONT_Z + 0.02, C.cream, { rx: 0.08 });
  // Seat
  b.rbox(0.5, 0.17, 0.66, 0.08, 0, 1.0, 0.36, C.seat);
  // Rear fender + tail
  b.rbox(0.3, 0.1, 0.5, 0.05, 0, 0.74, REAR_Z + 0.2, C.cream, { rx: -0.1 });
  // Exhaust pipe
  b.cyl(0.05, 0.06, 0.62, 0.3, 0.46, 0.72, C.metal, { rx: Math.PI / 2, seg: 8 });
  // Rear rack + delivery crate full of presents
  b.rbox(0.56, 0.05, 0.56, 0.02, 0, 0.99, 0.98, C.metal);
  b.rbox(0.62, 0.34, 0.62, 0.04, 0, 1.18, 0.98, C.crate);
  b.rbox(0.66, 0.06, 0.66, 0.03, 0, 1.36, 0.98, C.crateRim);
  b.rbox(0.3, 0.3, 0.3, 0.05, -0.12, 1.5, 0.98, C.gift1);
  b.box(0.32, 0.06, 0.07, -0.12, 1.5, 0.98, C.ribbon, { ao: 0 });
  b.box(0.07, 0.32, 0.32, -0.12, 1.5, 0.98, C.ribbon, { ao: 0 });
  b.rbox(0.26, 0.24, 0.26, 0.05, 0.15, 1.46, 1.04, C.gift2);
  b.box(0.28, 0.05, 0.06, 0.15, 1.46, 1.04, C.cream, { ao: 0 });
  b.box(0.06, 0.26, 0.28, 0.15, 1.46, 1.04, C.cream, { ao: 0 });
  // Tail light + plate
  g.rbox(0.2, 0.1, 0.05, 0.02, 0, 0.76, 0.98 + 0.22, C.tail);
  b.rbox(0.24, 0.12, 0.03, 0.01, 0, 0.62, 0.97, C.cream);
  return { std: b.build(), glow: g.build() };
}

function steerGeometry(C: Pal): { std: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.1;
  // Pivot is at the fork top (0, 1.0, -0.62).
  const py = 1.0;
  const pz = -0.62;
  // Forks down to the wheel
  for (const sx of [-1, 1]) {
    b.limb(0.032, { x: sx * 0.14, y: 0.34 - py, z: FRONT_Z - pz }, { x: sx * 0.14, y: 0.0, z: -0.02 }, C.metal);
  }
  b.cyl(0.055, 0.055, 0.2, 0, 0.06, 0, C.metal);
  // Bar
  b.cyl(0.04, 0.04, 0.84, 0, 0.2, 0, C.metal, { rz: Math.PI / 2, seg: 8 });
  for (const sx of [-1, 1]) {
    b.cyl(0.05, 0.05, 0.16, sx * 0.4, 0.2, 0, C.glove, { rz: Math.PI / 2, seg: 8 });
    // Round mirrors on stalks (as in the reference)
    b.limb(0.014, { x: sx * 0.34, y: 0.22, z: 0 }, { x: sx * 0.4, y: 0.52, z: 0.04 }, C.metal);
    b.cyl(0.085, 0.085, 0.025, sx * 0.4, 0.55, 0.05, C.metal, { rx: Math.PI / 2, seg: 14 });
    b.cyl(0.07, 0.07, 0.03, sx * 0.4, 0.55, 0.06, 0xa9d8ff, { rx: Math.PI / 2, seg: 14, ao: 0 });
  }
  // Headlight housing + lamp
  b.sphere(0.15, 0, 0.04, -0.17, C.cream, { sz: 0.8 });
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

function riderGeometry(C: Pal, seat: Seat, hat: Hat): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  // Everything is positioned relative to the hip pivot.
  const H = seat.hip;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y - H.y, z - H.z);

  // Puffer jacket: three squishy bands + shoulders
  const bands: [number, number, number][] = [
    [0.12, 0.62, 0.5],
    [0.3, 0.64, 0.5],
    [0.48, 0.58, 0.46],
  ];
  for (const [y, w, d] of bands) {
    const p = at(0, H.y + y, H.z - 0.04);
    b.rbox(w, 0.2, d, 0.09, p.x, p.y, p.z, y === 0.3 ? C.jacket : C.jacketShade, { ao: 0.1, rseg: 2 });
  }
  // Fur collar
  const col = at(0, H.y + 0.64, H.z - 0.06);
  b.torus(0.2, 0.085, col.x, col.y, col.z, C.fur, { rx: Math.PI / 2, ao: 0 });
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
  // Helmet: dome over the top and back of the head
  const hm = at(0, H.y + 1.06, H.z + 0.04);
  b.sphere(0.36, hm.x, hm.y, hm.z, C.helmet, { sy: 0.92, seg: 18, ao: 0.1 });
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
  // Arms to the grips
  for (const sx of [-1, 1]) {
    const shoulder = at(sx * 0.34, H.y + 0.5, H.z - 0.1);
    const elbow = at(sx * 0.44, H.y + 0.34, H.z - 0.38);
    const hand = at(sx * seat.grip.x, seat.grip.y, seat.grip.z + 0.02);
    b.limb(0.105, shoulder, elbow, C.jacket, { ao: 0 });
    b.limb(0.095, elbow, hand, C.jacketShade, { ao: 0 });
    b.sphere(0.1, hand.x, hand.y, hand.z, C.glove, { seg: 8, ao: 0 });
  }
  // Legs: thigh to knee to boot on the footrest
  for (const sx of [-1, 1]) {
    const hip = at(sx * 0.2, H.y, H.z);
    const knee = at(sx * 0.27, H.y + 0.06, H.z - 0.5);
    const foot = at(sx * 0.27, seat.footY, seat.footZ);
    b.limb(0.13, hip, knee, C.jeans, { ao: 0 });
    b.limb(0.105, knee, foot, C.jeans, { ao: 0 });
    b.rbox(0.2, 0.15, 0.36, 0.06, foot.x, foot.y - 0.02, foot.z - 0.07, C.boot, { ao: 0 });
  }
  return b.build();
}

/** A shared pile of presents in a delivery crate on a rear rack. */
function crate(b: GeoBuilder, C: Pal, z: number, y: number): void {
  b.rbox(0.56, 0.05, 0.56, 0.02, 0, y, z, C.metal);
  b.rbox(0.62, 0.34, 0.62, 0.04, 0, y + 0.19, z, C.crate);
  b.rbox(0.66, 0.06, 0.66, 0.03, 0, y + 0.37, z, C.crateRim);
  b.rbox(0.3, 0.3, 0.3, 0.05, -0.12, y + 0.51, z, C.gift1);
  b.box(0.32, 0.06, 0.07, -0.12, y + 0.51, z, C.ribbon, { ao: 0 });
  b.box(0.07, 0.32, 0.32, -0.12, y + 0.51, z, C.ribbon, { ao: 0 });
  b.rbox(0.26, 0.24, 0.26, 0.05, 0.15, y + 0.47, z + 0.06, C.gift2);
  b.box(0.28, 0.05, 0.06, 0.15, y + 0.47, z + 0.06, C.cream, { ao: 0 });
  b.box(0.06, 0.26, 0.28, 0.15, y + 0.47, z + 0.06, C.cream, { ao: 0 });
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
}

function scooter(C: Pal): Machine {
  return {
    wheelR: WHEEL_R,
    frontZ: FRONT_Z,
    rearZ: REAR_Z,
    steerPivot: new THREE.Vector3(0, 1.0, -0.62),
    seat: { hip: HIP, grip: new THREE.Vector3(0.4, 1.2, -0.62), footY: 0.46, footZ: -0.28 },
    spins: true,
    body: bikeGeometry(C),
    steer: steerGeometry(C),
    front: wheelGeometry(C),
    rear: wheelGeometry(C),
  };
}

/** A knobbly off-road bike, like the one in the reference shots: taller, narrower, wider bars. */
function moto(C: Pal): Machine {
  const R = 0.43;
  const frontZ = -0.98;
  const rearZ = 0.74;
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.15;
  // Frame spar, fuel tank, seat, fenders, engine and pipe
  b.limb(0.06, { x: 0, y: 0.78, z: -0.55 }, { x: 0, y: 0.7, z: 0.6 }, C.metal);
  b.rbox(0.34, 0.3, 0.55, 0.12, 0, 1.0, -0.3, C.teal, { rseg: 2 });
  b.rbox(0.36, 0.14, 0.82, 0.07, 0, 0.99, 0.36, C.seat);
  b.rbox(0.26, 0.07, 0.62, 0.03, 0, 0.9, 0.9, C.teal, { rx: -0.22 });
  b.rbox(0.24, 0.07, 0.55, 0.03, 0, 0.9, frontZ + 0.02, C.teal, { rx: 0.18 });
  b.rbox(0.38, 0.34, 0.46, 0.08, 0, 0.5, 0.06, C.metal);
  b.cyl(0.05, 0.06, 0.95, 0.27, 0.58, 0.5, C.metal, { rx: Math.PI / 2, seg: 8 });
  b.rbox(0.3, 0.26, 0.04, 0.02, 0, 1.0, -1.02, C.cream, { ao: 0 });
  b.rbox(0.18, 0.06, 0.05, 0.02, 0, 1.05, -1.04, C.tail, { ao: 0 });
  crate(b, C, 0.98, 1.0);
  b.rbox(0.2, 0.1, 0.05, 0.02, 0, 0.8, 1.22, C.cream, { ao: 0 });
  g.rbox(0.18, 0.09, 0.05, 0.02, 0, 0.9, 1.25, C.tail);
  g.sphere(0.09, 0, 1.16, -1.0, C.light, { sz: 0.5, seg: 8 });

  const s = new GeoBuilder();
  const sg = s.g;
  s.groundAO = 0.1;
  const py = 1.12;
  const pz = -0.7;
  for (const sx of [-1, 1]) s.limb(0.035, { x: sx * 0.13, y: 0.42 - py, z: frontZ - pz }, { x: sx * 0.12, y: 0, z: -0.02 }, C.metal);
  s.cyl(0.05, 0.05, 0.2, 0, 0.08, 0, C.metal, { seg: 8 });
  s.cyl(0.035, 0.035, 0.98, 0, 0.26, 0, C.metal, { rz: Math.PI / 2, seg: 8 });
  for (const sx of [-1, 1]) {
    s.cyl(0.05, 0.05, 0.18, sx * 0.5, 0.26, 0, C.glove, { rz: Math.PI / 2, seg: 8 });
    s.limb(0.02, { x: sx * 0.42, y: 0.28, z: 0 }, { x: sx * 0.42, y: 0.38, z: 0.12 }, C.metal);
  }
  void sg;
  return {
    wheelR: R,
    frontZ,
    rearZ,
    steerPivot: new THREE.Vector3(0, py, pz),
    seat: { hip: new THREE.Vector3(0, 1.12, 0.38), grip: new THREE.Vector3(0.5, 1.38, -0.7), footY: 0.52, footZ: 0.0 },
    spins: true,
    body: { std: b.build(), glow: g.build() },
    steer: { std: s.build(), glow: new THREE.BufferGeometry() },
    front: wheelGeometry(C, R, true),
    rear: wheelGeometry(C, R, true),
  };
}

/** A snowmobile: hull, windscreen, skis in front and a chunky track behind. */
function snowmobile(C: Pal): Machine {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0.15;
  b.rbox(0.96, 0.5, 2.3, 0.22, 0, 0.62, 0.05, C.teal, { rseg: 2 });
  b.rbox(0.74, 0.42, 0.9, 0.18, 0, 0.58, -1.2, C.tealDark, { rx: -0.22, rseg: 2 });
  b.rbox(0.62, 0.5, 0.06, 0.03, 0, 1.02, -0.78, 0xbfe7ff, { rx: -0.55, ao: 0 });
  b.rbox(0.52, 0.16, 0.9, 0.08, 0, 0.98, 0.5, C.seat);
  b.rbox(0.84, 0.3, 1.2, 0.12, 0, 0.46, 0.8, 0x3a4050);
  b.rbox(0.9, 0.08, 1.2, 0.04, 0, 0.62, 0.8, C.cream, { ao: 0 });
  // racing stripe along each flank
  for (const sx of [-1, 1]) b.rbox(0.05, 0.1, 1.9, 0.02, sx * 0.49, 0.66, 0.05, C.cream, { ao: 0 });
  crate(b, C, 1.25, 0.95);
  g.rbox(0.2, 0.09, 0.05, 0.02, 0, 0.75, 1.9, C.tail);
  for (const sx of [-1, 1]) g.sphere(0.1, sx * 0.26, 0.68, -1.62, C.light, { sz: 0.5, seg: 8 });

  const s = new GeoBuilder();
  s.groundAO = 0.1;
  const py = 1.0;
  const pz = -0.6;
  s.cyl(0.05, 0.05, 0.3, 0, 0.02, 0, C.metal, { seg: 8 });
  s.cyl(0.035, 0.035, 0.84, 0, 0.2, 0, C.metal, { rz: Math.PI / 2, seg: 8 });
  for (const sx of [-1, 1]) s.cyl(0.05, 0.05, 0.16, sx * 0.42, 0.2, 0, C.glove, { rz: Math.PI / 2, seg: 8 });

  // Skis: flat runners with curled noses, joined to the hull by struts. Built around the front axle point.
  const ski = new GeoBuilder();
  ski.groundAO = 0.1;
  for (const sx of [-1, 1]) {
    ski.rbox(0.18, 0.07, 0.95, 0.03, sx * 0.55, 0, 0.0, 0xd9433a);
    ski.rbox(0.18, 0.07, 0.36, 0.03, sx * 0.55, 0.12, -0.55, 0xd9433a, { rx: 0.75 });
    ski.limb(0.04, { x: sx * 0.55, y: 0.02, z: 0.25 }, { x: sx * 0.34, y: 0.52, z: 0.6 }, C.metal);
  }
  // Track: two rubber belts with tread blocks, built around the rear axle point.
  const trk = new GeoBuilder();
  trk.groundAO = 0.1;
  for (const sx of [-1, 1]) {
    trk.rbox(0.3, 0.26, 1.35, 0.1, sx * 0.34, 0.0, 0.0, 0x262a33);
    for (let i = 0; i < 7; i++) trk.box(0.32, 0.05, 0.09, sx * 0.34, -0.14, -0.55 + i * 0.18, 0x3a4050, { ao: 0 });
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

function scarfSegment(color: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  b.rbox(0.2, 0.05, 0.3, 0.02, 0, 0, 0.15, color, { ao: 0 });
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

/** Builds the rider on their machine, facing -Z, standing on the road at the origin. */
export function createRider(look: RiderLook = {}): Rider {
  const { vehicle = 'scooter', hat = 'pompom', ...palette } = look;
  const C: Pal = { ...BASE, ...palette };
  const m = MACHINES[vehicle](C);
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);

  const mesh = (geo: THREE.BufferGeometry): THREE.Mesh => {
    const mm = new THREE.Mesh(geo, mats.std);
    mm.castShadow = true;
    return mm;
  };

  lean.add(mesh(mergePair(m.body.std, m.body.glow)));

  const frontWheel = new THREE.Group();
  frontWheel.position.set(0, m.spins ? m.wheelR : 0.1, m.frontZ);
  frontWheel.add(mesh(m.front));
  const rearWheel = new THREE.Group();
  rearWheel.position.set(0, m.spins ? m.wheelR : 0.3, m.rearZ);
  rearWheel.add(mesh(m.rear));
  lean.add(frontWheel, rearWheel);

  const steer = new THREE.Group();
  steer.position.copy(m.steerPivot);
  steer.add(mesh(mergePair(m.steer.std, m.steer.glow)));
  lean.add(steer);

  const body = new THREE.Group();
  body.position.copy(m.seat.hip);
  body.add(mesh(riderGeometry(C, m.seat, hat)));
  lean.add(body);

  // Scarf tails trail from the neck and flutter with speed.
  const scarf: THREE.Group[] = [];
  let parent: THREE.Object3D = body;
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Group();
    seg.add(mesh(scarfSegment(i % 2 === 0 ? C.scarfA : C.scarfB)));
    seg.position.set(i === 0 ? 0.13 : 0, i === 0 ? 0.6 : 0, i === 0 ? 0.2 : 0.3);
    parent.add(seg);
    scarf.push(seg);
    parent = seg;
  }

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

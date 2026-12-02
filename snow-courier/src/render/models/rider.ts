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
}

function wheelGeometry(C: Pal): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  // Tyre: chunky torus around the X axis.
  b.torus(WHEEL_R - 0.09, 0.095, 0, 0, 0, C.tire, { ry: Math.PI / 2, ao: 0 });
  // Rim + hub caps
  b.cyl(0.2, 0.2, 0.14, 0, 0, 0, C.metal, { rz: Math.PI / 2, ao: 0, seg: 14 });
  b.cyl(0.07, 0.07, 0.2, 0, 0, 0, C.cream, { rz: Math.PI / 2, ao: 0, seg: 8 });
  // Spokes (so the spin reads)
  for (let i = 0; i < 4; i++) {
    b.box(0.06, 0.36, 0.045, 0, 0, 0, C.teal, { rx: (i * Math.PI) / 4, ao: 0 });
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

function riderGeometry(C: Pal): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  // Everything is positioned relative to the hip pivot.
  const H = HIP;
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
  b.sphere(0.045, fm.x, fm.y - 0.02, fm.z - 0.235, 0xffb089, { ao: 0, seg: 8 });
  // Helmet: dome over the top and back of the head, fur-white rim, pompom
  const hm = at(0, H.y + 1.06, H.z + 0.04);
  b.sphere(0.36, hm.x, hm.y, hm.z, C.helmet, { sy: 0.92, seg: 18, ao: 0.1 });
  const rim = at(0, H.y + 0.99, H.z - 0.04);
  b.torus(0.31, 0.07, rim.x, rim.y, rim.z, C.fur, { rx: Math.PI / 2 + 0.12, ao: 0 });
  const pom = at(0, H.y + 1.4, H.z + 0.14);
  b.sphere(0.11, pom.x, pom.y, pom.z, C.fur, { ao: 0, seg: 10 });
  // Arms to the grips
  const grips = [
    new THREE.Vector3(-0.4, 1.2, -0.62),
    new THREE.Vector3(0.4, 1.2, -0.62),
  ];
  for (const [i, grip] of grips.entries()) {
    const sx = i === 0 ? -1 : 1;
    const shoulder = at(sx * 0.34, H.y + 0.5, H.z - 0.1);
    const elbow = at(sx * 0.44, H.y + 0.34, H.z - 0.38);
    const hand = at(grip.x, grip.y, grip.z + 0.02);
    b.limb(0.105, shoulder, elbow, C.jacket, { ao: 0 });
    b.limb(0.095, elbow, hand, C.jacketShade, { ao: 0 });
    b.sphere(0.1, hand.x, hand.y, hand.z, C.glove, { seg: 8, ao: 0 });
  }
  // Legs: thigh to knee to boot on the floor board
  for (const sx of [-1, 1]) {
    const hip = at(sx * 0.2, H.y, H.z);
    const knee = at(sx * 0.27, H.y + 0.06, H.z - 0.5);
    const foot = at(sx * 0.27, 0.46, -0.28);
    b.limb(0.13, hip, knee, C.jeans, { ao: 0 });
    b.limb(0.105, knee, foot, C.jeans, { ao: 0 });
    b.rbox(0.2, 0.15, 0.36, 0.06, foot.x, foot.y - 0.02, foot.z - 0.07, C.boot, { ao: 0 });
  }
  return b.build();
}

function scarfSegment(color: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  b.rbox(0.2, 0.05, 0.3, 0.02, 0, 0, 0.15, color, { ao: 0 });
  return b.build();
}

/** Builds the rider on a scooter, facing -Z, standing on the road at the origin. */
export function createRider(skin?: Partial<Pick<Pal, 'teal' | 'tealDark' | 'jacket' | 'jacketShade' | 'helmet'>>): Rider {
  const C: Pal = { ...BASE, ...skin };
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);

  const mesh = (geo: THREE.BufferGeometry): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mats.std);
    m.castShadow = true;
    return m;
  };

  const bike = bikeGeometry(C);
  lean.add(mesh(mergePair(bike.std, bike.glow)));

  const wheelGeo = wheelGeometry(C);
  const frontWheel = new THREE.Group();
  frontWheel.position.set(0, WHEEL_R, FRONT_Z);
  frontWheel.add(mesh(wheelGeo));
  const rearWheel = new THREE.Group();
  rearWheel.position.set(0, WHEEL_R, REAR_Z);
  rearWheel.add(mesh(wheelGeo));
  lean.add(frontWheel, rearWheel);

  const st = steerGeometry(C);
  const steer = new THREE.Group();
  steer.position.set(0, 1.0, -0.62);
  steer.add(mesh(mergePair(st.std, st.glow)));
  lean.add(steer);

  const body = new THREE.Group();
  body.position.copy(HIP);
  body.add(mesh(riderGeometry(C)));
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
    sprayPoint: new THREE.Vector3(0, 0.15, REAR_Z + 0.3),
  };
}

export const WHEEL_RADIUS = WHEEL_R;

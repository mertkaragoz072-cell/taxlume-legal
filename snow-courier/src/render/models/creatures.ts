import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import type { CompanionId } from '../../core/progression';

/**
 * Companions and the drone. Each creature is a handful of merged parts so it animates (legs, tail, rotors)
 * with a few transforms and costs only a few draw calls. All of them face +Z (towards the camera) unless noted.
 */
export interface CreatureParts {
  body: THREE.BufferGeometry;
  /** Two leg pairs swinging in opposite phase (pivot at the hip, y = 0 is the ground). */
  legA?: THREE.BufferGeometry;
  legB?: THREE.BufferGeometry;
  tail?: THREE.BufferGeometry;
  /** Flippers / ears that flap, as a left/right pair (pivot at the shoulder). */
  wingL?: THREE.BufferGeometry;
  wingR?: THREE.BufferGeometry;
  /** Where the hip pivots sit (y), tail root and shoulders, as offsets in the body's frame. */
  hipY: number;
  tailAt: THREE.Vector3;
  wingAt: THREE.Vector3;
}

const flat = { ao: 0, noGround: true } as const;

function scarf(b: GeoBuilder, y: number, z: number, r: number): void {
  b.torus(r, r * 0.34, 0, y, z, 0xe0443c, { rx: Math.PI / 2 - 0.35, ao: 0, noGround: true });
  b.box(r * 0.5, r * 1.5, r * 0.3, r * 0.7, y - r * 0.7, z + r * 0.9, 0xe0443c, flat);
  b.box(r * 0.5, r * 0.18, r * 0.32, r * 0.7, y - r * 1.4, z + r * 0.9, 0xffffff, flat);
}

/** Moves a leg model so that its pivot (the hip) is at the origin. */
function hang(g: THREE.BufferGeometry, hipY: number): THREE.BufferGeometry {
  g.translate(0, -hipY, 0);
  return g;
}

function dog(): CreatureParts {
  const b = new GeoBuilder();
  b.groundAO = 0;
  const g = b.g;
  const fur = 0xf2f6fb;
  const grey = 0x8d9bb0;
  // body + chest, saddle patch
  b.capsule(0.3, 0.55, 0, 0.62, 0, fur, { rx: Math.PI / 2, ao: 0.15 });
  b.sphere(0.34, 0, 0.66, 0.38, fur, { seg: 10, ao: 0.1 });
  b.sphere(0.3, 0, 0.78, -0.12, grey, { sy: 0.7, sz: 1.5, seg: 9, ao: 0.1 });
  // head faces the camera (+z): snout, nose, eyes, ears
  b.sphere(0.27, 0, 0.98, 0.6, fur, { seg: 12, ao: 0.1 });
  b.sphere(0.15, 0, 0.9, 0.85, fur, { sz: 1.2, seg: 8, ao: 0.1 });
  b.sphere(0.06, 0, 0.95, 1.0, 0x1b1f29, { seg: 6, ao: 0 });
  for (const s of [-1, 1]) {
    b.sphere(0.04, s * 0.11, 1.05, 0.83, 0x1b1f29, { seg: 6, ao: 0 });
    b.cone(0.1, 0.24, s * 0.17, 1.28, 0.58, grey, { rz: -s * 0.18, seg: 4, ao: 0 });
  }
  b.sphere(0.07, 0, 0.84, 0.97, 0xff7a8a, { sy: 0.4, seg: 6, ao: 0 });
  scarf(b, 0.8, 0.45, 0.2);
  g.sphere(0.04, 0, 0.95, 1.01, 0xffffff, { seg: 4 });
  const leg = (x: number, z: number): THREE.BufferGeometry => {
    const l = new GeoBuilder();
    l.groundAO = 0;
    l.capsule(0.09, 0.3, x, 0.28, z, fur, { ao: 0.1 });
    l.sphere(0.1, x, 0.06, z + 0.04, grey, { sy: 0.6, seg: 6, ao: 0 });
    return l.build();
  };
  const merge = (a: THREE.BufferGeometry, c: THREE.BufferGeometry): THREE.BufferGeometry => {
    const x = new GeoBuilder();
    x.addPrebuilt(a);
    x.addPrebuilt(c);
    return x.build();
  };
  const t = new GeoBuilder();
  t.groundAO = 0;
  t.capsule(0.07, 0.34, 0, 0.17, -0.12, fur, { rx: -0.6, ao: 0 });
  t.sphere(0.09, 0, 0.36, -0.26, fur, { seg: 6, ao: 0 });
  const hip = 0.5;
  return { body: b.build(), legA: hang(merge(leg(-0.17, 0.32), leg(0.17, -0.3)), hip), legB: hang(merge(leg(0.17, 0.32), leg(-0.17, -0.3)), hip), tail: t.build(), hipY: hip, tailAt: new THREE.Vector3(0, 0.78, -0.55), wingAt: new THREE.Vector3() };
}

function reindeer(): CreatureParts {
  const b = new GeoBuilder();
  b.groundAO = 0;
  const g = b.g;
  const fur = 0xa06a44;
  const light = 0xf4e4c8;
  b.capsule(0.3, 0.6, 0, 0.95, 0, fur, { rx: Math.PI / 2, ao: 0.18 });
  b.sphere(0.27, 0, 0.88, 0.2, light, { sy: 0.8, seg: 9, ao: 0.1 });
  // neck and head
  b.capsule(0.15, 0.36, 0, 1.3, 0.42, fur, { rx: 0.5, ao: 0.1 });
  b.sphere(0.24, 0, 1.58, 0.62, fur, { seg: 12, ao: 0.1 });
  b.sphere(0.14, 0, 1.5, 0.84, light, { sz: 1.1, seg: 8, ao: 0.1 });
  g.sphere(0.09, 0, 1.52, 0.98, 0xff2a2a, { seg: 8 });
  for (const s of [-1, 1]) {
    b.sphere(0.04, s * 0.12, 1.65, 0.8, 0x1b1f29, { seg: 6, ao: 0 });
    b.cone(0.07, 0.3, s * 0.25, 1.78, 0.56, fur, { rz: -s * 1.0, seg: 5, ao: 0 });
    // antlers: a main beam with three tines
    const base = { x: s * 0.14, y: 1.8, z: 0.55 };
    const top = { x: s * 0.32, y: 2.38, z: 0.5 };
    b.limb(0.035, base, top, light, { ao: 0 });
    for (const [f, dx, dy] of [[0.35, 0.22, 0.18], [0.62, 0.2, 0.2], [0.9, 0.12, 0.22]] as const) {
      const p = { x: base.x + (top.x - base.x) * f, y: base.y + (top.y - base.y) * f, z: base.z + (top.z - base.z) * f };
      b.limb(0.028, p, { x: p.x + s * dx, y: p.y + dy, z: p.z + 0.04 }, light, { ao: 0 });
    }
  }
  b.torus(0.17, 0.045, 0, 1.28, 0.38, 0xffc533, { rx: Math.PI / 2 - 0.5, ao: 0, noGround: true });
  g.sphere(0.06, 0, 1.14, 0.5, 0xffe27a, { seg: 6 });
  const leg = (x: number, z: number): THREE.BufferGeometry => {
    const l = new GeoBuilder();
    l.groundAO = 0;
    l.capsule(0.08, 0.6, x, 0.42, z, fur, { ao: 0.1 });
    l.sphere(0.09, x, 0.07, z + 0.03, 0x39414f, { sy: 0.6, seg: 6, ao: 0 });
    return l.build();
  };
  const merge = (a: THREE.BufferGeometry, c: THREE.BufferGeometry): THREE.BufferGeometry => {
    const x = new GeoBuilder();
    x.addPrebuilt(a);
    x.addPrebuilt(c);
    return x.build();
  };
  const t = new GeoBuilder();
  t.groundAO = 0;
  t.sphere(0.12, 0, 0, 0, light, { sz: 1.4, seg: 6, ao: 0 });
  const hip = 0.78;
  return { body: b.build(), legA: hang(merge(leg(-0.17, 0.4), leg(0.17, -0.38)), hip), legB: hang(merge(leg(0.17, 0.4), leg(-0.17, -0.38)), hip), tail: t.build(), hipY: hip, tailAt: new THREE.Vector3(0, 1.05, -0.62), wingAt: new THREE.Vector3() };
}

function penguin(): CreatureParts {
  const b = new GeoBuilder();
  b.groundAO = 0;
  const g = b.g;
  // a little red sled
  b.box(0.7, 0.1, 1.1, 0, 0.16, 0, 0xd9433a, { ao: 0.1, noGround: true });
  for (const s of [-1, 1]) {
    b.box(0.07, 0.07, 1.3, s * 0.34, 0.07, 0.02, 0xdfe6f2, flat);
    b.box(0.07, 0.2, 0.07, s * 0.34, 0.14, 0.4, 0xdfe6f2, flat);
    b.box(0.07, 0.2, 0.07, s * 0.34, 0.14, -0.3, 0xdfe6f2, flat);
  }
  // the penguin itself: dark back, white belly, beak, eyes, scarf and a Santa hat
  b.sphere(0.34, 0, 0.62, 0, 0x232a3a, { sy: 1.35, seg: 12, ao: 0.1, noGround: true });
  b.sphere(0.27, 0, 0.58, 0.12, 0xf6faff, { sy: 1.25, sz: 0.8, seg: 10, ao: 0.1, noGround: true });
  b.sphere(0.24, 0, 1.12, 0.04, 0x232a3a, { seg: 10, ao: 0.1, noGround: true });
  b.sphere(0.15, 0, 1.1, 0.16, 0xf6faff, { sz: 0.7, seg: 8, ao: 0, noGround: true });
  b.cone(0.07, 0.18, 0, 1.06, 0.34, 0xff9a1f, { rx: Math.PI / 2, seg: 5, ao: 0, noGround: true });
  for (const s of [-1, 1]) {
    b.sphere(0.04, s * 0.09, 1.17, 0.27, 0x1b1f29, { seg: 6, ao: 0, noGround: true });
    b.box(0.2, 0.06, 0.3, s * 0.14, 0.2, 0.34, 0xff9a1f, flat);
  }
  b.cone(0.2, 0.36, 0, 1.4, 0, 0xe0443c, { rx: -0.3, seg: 7, ao: 0, noGround: true });
  b.sphere(0.07, 0, 1.58, -0.12, 0xffffff, { seg: 5, ao: 0, noGround: true });
  b.torus(0.2, 0.06, 0, 0.98, 0.02, 0xe0443c, { rx: Math.PI / 2, ao: 0, noGround: true });
  g.sphere(0.03, 0, 1.17, 0.3, 0xffffff, { seg: 4 });
  // flippers flap
  const flipper = (s: number): THREE.BufferGeometry => {
    const f = new GeoBuilder();
    f.groundAO = 0;
    f.capsule(0.07, 0.34, s * 0.04, -0.16, 0, 0x232a3a, { rz: s * 0.5, ao: 0, noGround: true });
    return f.build();
  };
  return { body: b.build(), wingL: flipper(-1), wingR: flipper(1), hipY: 0.2, tailAt: new THREE.Vector3(), wingAt: new THREE.Vector3(0.3, 0.82, 0.02) };
}

const cache = new Map<CompanionId, CreatureParts>();
export function companionParts(id: CompanionId): CreatureParts {
  let p = cache.get(id);
  if (!p) {
    p = id === 'dog' ? dog() : id === 'reindeer' ? reindeer() : penguin();
    cache.set(id, p);
  }
  return p;
}

// ---------------------------------------------------------------------------
// The drone: a grumpy green quadcopter with a Santa hat, facing the rider
// ---------------------------------------------------------------------------

export interface DroneParts {
  body: THREE.BufferGeometry;
  rotor: THREE.BufferGeometry;
  bomb: THREE.BufferGeometry;
  /** Where each rotor sits (body frame). */
  rotorAt: THREE.Vector3[];
}

let droneCache: DroneParts | null = null;
export function droneParts(): DroneParts {
  if (droneCache) return droneCache;
  const b = new GeoBuilder();
  b.groundAO = 0;
  const g = b.g;
  const green = 0x3a9a4a;
  // belly pod and hull
  b.sphere(0.7, 0, 0, 0, green, { sy: 0.7, seg: 12, ao: 0.2, noGround: true });
  b.sphere(0.5, 0, -0.3, 0.1, 0x2a6f36, { sy: 0.6, seg: 10, ao: 0.1, noGround: true });
  // angry face: glowing red eyes, dark brows, a toothy grin
  for (const s of [-1, 1]) {
    g.sphere(0.15, s * 0.28, 0.1, 0.55, 0xff2a2a, { seg: 8 });
    b.box(0.34, 0.07, 0.07, s * 0.28, 0.32, 0.6, 0x1b1f29, { rz: s * -0.45, ao: 0, noGround: true });
  }
  b.box(0.5, 0.1, 0.1, 0, -0.12, 0.64, 0x1b1f29, flat);
  for (let i = -2; i <= 2; i++) b.box(0.06, 0.08, 0.06, i * 0.1, -0.08, 0.66, 0xffffff, flat);
  // a (stolen) Santa hat
  b.cone(0.4, 0.8, 0.05, 0.85, -0.05, 0xe0443c, { rz: 0.25, seg: 8, ao: 0.1, noGround: true });
  b.torus(0.4, 0.1, 0, 0.58, 0, 0xffffff, { rx: Math.PI / 2, ao: 0, noGround: true });
  b.sphere(0.12, 0.3, 1.2, -0.05, 0xffffff, { seg: 6, ao: 0, noGround: true });
  // four arms with motors
  const rotorAt: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 1.15;
      const z = sz * 0.8;
      b.limb(0.07, { x: sx * 0.4, y: 0.05, z: sz * 0.3 }, { x, y: 0.2, z }, 0x39414f, { ao: 0, noGround: true });
      b.cyl(0.14, 0.14, 0.2, x, 0.28, z, 0x232a3a, { seg: 8, ao: 0, noGround: true });
      g.sphere(0.04, x, 0.42, z, sz > 0 ? 0xff4d4d : 0x7dff9a, { seg: 4 });
      rotorAt.push(new THREE.Vector3(x, 0.4, z));
    }
  }
  const r = new GeoBuilder();
  r.groundAO = 0;
  r.box(0.95, 0.03, 0.12, 0, 0, 0, 0xdfe6f2, flat);
  r.box(0.12, 0.03, 0.95, 0, 0, 0, 0xdfe6f2, flat);
  const bomb = new GeoBuilder();
  bomb.groundAO = 0;
  bomb.sphere(0.34, 0, 0, 0, 0x232a3a, { seg: 10, ao: 0.15, noGround: true });
  bomb.torus(0.34, 0.05, 0, 0, 0, 0xe0443c, { rx: Math.PI / 2, ao: 0, noGround: true });
  bomb.cyl(0.07, 0.09, 0.14, 0, 0.36, 0, 0x8a8f9c, { seg: 6, ao: 0, noGround: true });
  bomb.g.sphere(0.09, 0, 0.5, 0, 0xffc533, { seg: 6 });
  droneCache = { body: b.build(), rotor: r.build(), bomb: bomb.build(), rotorAt };
  return droneCache;
}

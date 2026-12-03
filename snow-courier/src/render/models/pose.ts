import * as THREE from 'three';

/**
 * The Tripo courier comes in one fixed pose: the body is turned about 25 degrees away from the head, one boot sticks
 * out and the hands hold a bar of their own. poseCourier() untwists the body below the neck and cuts away the arms
 * and legs, which the game builds in code so the hands sit on each machine's grips and the boots on its footrests.
 */
export interface CourierGeos {
  body: THREE.BufferGeometry;
  jacket: THREE.BufferGeometry;
  helmet: THREE.BufferGeometry;
}

export interface CourierPose {
  /** Turn of everything below the shoulders about the vertical axis (radians). */
  twist: number;
  /** Sideways shift of the whole courier after the turns (puts the head on the machine's middle line). */
  shiftX: number;
  /** Turn of the whole courier, head included, about the vertical axis through `pivot` (radians): points the face straight ahead. */
  yaw?: number;
  /** The vertical axis the turns happen about: the head's x and z. Defaults to the origin. */
  pivot?: [number, number];
  /** Below this height (hip-relative) the legs are cut away. */
  cutY: number;
  /** The torso's half width and its front face: what is wider or reaches further forward is an arm. */
  halfW: number;
  frontZ: number;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function twistGeometry(src: THREE.BufferGeometry, pose: CourierPose): THREE.BufferGeometry {
  const g = src.clone();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const [px, pz] = pose.pivot ?? [0, 0];
  const yaw = pose.yaw ?? 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - px;
    const y = p.getY(i);
    const z = p.getZ(i) - pz;
    // full twist below the chest, none above the shoulders; the yaw turns everything, so the face looks ahead
    const k = 1 - smooth(0.28, 0.6, y);
    const a = pose.twist * k + yaw;
    const c = Math.cos(a);
    const s = Math.sin(a);
    p.setXYZ(i, x * c + z * s + px + pose.shiftX, y, -x * s + z * c + pz);
    if (n) {
      const nx = n.getX(i);
      const nz = n.getZ(i);
      n.setX(i, nx * c + nz * s);
      n.setZ(i, -nx * s + nz * c);
    }
  }
  return g;
}

/** Keeps only the triangles whose centre passes `keep`. */
function trim(src: THREE.BufferGeometry, keep: (x: number, y: number, z: number) => boolean): THREE.BufferGeometry {
  const g = src.clone();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const idx = g.getIndex();
  if (!idx) return g;
  const out: number[] = [];
  const a = idx.array;
  for (let t = 0; t < a.length; t += 3) {
    const i = a[t];
    const j = a[t + 1];
    const k = a[t + 2];
    const x = (p.getX(i) + p.getX(j) + p.getX(k)) / 3;
    const y = (p.getY(i) + p.getY(j) + p.getY(k)) / 3;
    const z = (p.getZ(i) + p.getZ(j) + p.getZ(k)) / 3;
    if (keep(x, y, z)) out.push(i, j, k);
  }
  g.setIndex(out);
  return g;
}

/**
 * Re-poses the courier for one machine: untwists the body below the neck and cuts away the arms and legs (the game
 * builds those in code, so the hands really sit on the grips and the boots on the footrests). What stays is the
 * torso with the jacket, the head and the helmet. Returns new geometries; the loaded ones are left alone.
 */
export function poseCourier(src: CourierGeos, pose: CourierPose): CourierGeos {
  const body = twistGeometry(src.body, pose);
  const jacket = twistGeometry(src.jacket, pose);
  const helmet = twistGeometry(src.helmet, pose);
  const torso = (x: number, y: number, z: number): boolean => {
    if (y < pose.cutY) return false; // legs and pelvis
    if (y > 0.66) return true; // neck, head
    if (y > 0.5) return Math.abs(x) < pose.halfW + 0.1; // collar and shoulders: keep it whole, the face and the fur collar sit here
    return Math.abs(x) < pose.halfW && z > pose.frontZ; // arms are wider than the torso or reach forward
  };
  return { body: trim(body, torso), jacket: trim(jacket, torso), helmet };
}

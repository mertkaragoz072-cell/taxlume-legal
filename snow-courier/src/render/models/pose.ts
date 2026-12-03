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
    const k = 1 - smooth(0.16, 0.44, y);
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

/**
 * Cuts the geometry along the surface where `f` is zero and keeps the side where it is positive. Triangles that straddle
 * the surface are split (positions, normals and UVs interpolated), so the cut is a clean line instead of a staircase of
 * whole triangles.
 */
function clip(src: THREE.BufferGeometry, f: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const p = src.getAttribute('position') as THREE.BufferAttribute;
  const n = src.getAttribute('normal') as THREE.BufferAttribute;
  const uv = src.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const idx = src.getIndex();
  const pos: number[] = [];
  const nor: number[] = [];
  const tex: number[] = [];
  const tri = idx ? idx.count / 3 : p.count / 3;
  type V = { p: number[]; n: number[]; t: number[]; f: number };
  const vert = (i: number): V => ({ p: [p.getX(i), p.getY(i), p.getZ(i)], n: [n.getX(i), n.getY(i), n.getZ(i)], t: uv ? [uv.getX(i), uv.getY(i)] : [0, 0], f: f(p.getX(i), p.getY(i), p.getZ(i)) });
  const mix = (a: V, b: V): V => {
    const k = a.f / (a.f - b.f);
    const l = (u: number[], v: number[]): number[] => u.map((x, j) => x + (v[j] - x) * k);
    const nn = l(a.n, b.n);
    const len = Math.hypot(nn[0], nn[1], nn[2]) || 1;
    return { p: l(a.p, b.p), n: [nn[0] / len, nn[1] / len, nn[2] / len], t: l(a.t, b.t), f: 0 };
  };
  const emit = (a: V, b: V, c: V): void => {
    for (const v of [a, b, c]) {
      pos.push(...v.p);
      nor.push(...v.n);
      tex.push(...v.t);
    }
  };
  for (let t = 0; t < tri; t++) {
    const v = [0, 1, 2].map((k) => vert(idx ? idx.getX(t * 3 + k) : t * 3 + k));
    const inside = v.filter((x) => x.f >= 0).length;
    if (inside === 3) emit(v[0], v[1], v[2]);
    else if (inside === 0) continue;
    else {
      // rotate so that v[0] is the odd one out (the only inside vertex, or the only outside one)
      const odd = inside === 1 ? v.findIndex((x) => x.f >= 0) : v.findIndex((x) => x.f < 0);
      const a = v[odd];
      const b = v[(odd + 1) % 3];
      const c = v[(odd + 2) % 3];
      const ab = mix(a, b);
      const ca = mix(c, a);
      if (inside === 1) emit(a, ab, ca);
      else {
        emit(ab, b, c);
        emit(ab, c, ca);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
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
  // positive where the torso is: what is wider than the torso or reaches forward is an arm, what is lower than the hip is a leg
  const torso = (x: number, y: number, z: number): number => {
    const head = y - 0.66; // neck, head: all of it
    const shoulders = Math.min(y - pose.cutY, pose.halfW + 0.1 * smooth(0.42, 0.55, y) - Math.abs(x), z - pose.frontZ + 0.6 * smooth(0.45, 0.55, y));
    return Math.max(head, shoulders);
  };
  return { body: clip(body, torso), jacket: clip(jacket, torso), helmet };
}

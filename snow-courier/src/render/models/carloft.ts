import * as THREE from 'three';

export type V3 = [number, number, number];

/** What a patch of a car body is made of: it decides the colour. */
export type FaceKind = 'paint' | 'glass' | 'trim' | 'grime' | 'snow';

export interface LoftOptions {
  /** rings[i] is the cross-section at station i (same number of points each, running over the top from left to right). */
  rings: V3[][];
  /** What face (i, e) between station i / i+1 and ring points e / e+1 is made of. */
  kind: (i: number, e: number) => FaceKind;
  /** Colour of a vertex of the given kind at height y. */
  color: (kind: FaceKind, y: number) => THREE.Color;
  /** Close the first / last station with a flat fan (a bumper face). */
  capFront?: FaceKind;
  capBack?: FaceKind;
  /** Cap normals follow the direction the stations run in (needed for a loft that does not run along z). */
  capAlong?: boolean;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Builds a smooth surface from cross-sections ("lofting"): the way a real car body is modelled. Every face gets its
 * own vertices so that a window can end exactly where its frame begins, while the normals are smoothed across
 * faces that meet at a shallow angle, so the metal looks rounded and creases (a roof edge, a belt line) stay crisp.
 * The result is an indexed geometry with position, normal, uv (unused) and RGBA colour (alpha 1 = a lit surface).
 */
export function loft(o: LoftOptions): THREE.BufferGeometry {
  const R = o.rings.length;
  const M = o.rings[0].length;
  const faceN: V3[][] = [];
  for (let i = 0; i < R - 1; i++) {
    faceN.push([]);
    for (let e = 0; e < M - 1; e++) {
      const p00 = o.rings[i][e];
      const p10 = o.rings[i + 1][e];
      const p01 = o.rings[i][e + 1];
      faceN[i].push(norm(cross(sub(p10, p00), sub(p01, p00))));
    }
  }
  const CREASE = 0.62; // cos of the largest angle between two faces that still share a smooth normal
  const smoothAt = (i: number, j: number, ref: V3): V3 => {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const fi of [i - 1, i]) {
      for (const fe of [j - 1, j]) {
        if (fi < 0 || fi >= R - 1 || fe < 0 || fe >= M - 1) continue;
        const n = faceN[fi][fe];
        if (dot(n, ref) < CREASE) continue;
        sx += n[0];
        sy += n[1];
        sz += n[2];
      }
    }
    return norm([sx, sy, sz]);
  };

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const push = (p: V3, n: V3, c: THREE.Color): number => {
    pos.push(p[0], p[1], p[2]);
    nor.push(n[0], n[1], n[2]);
    col.push(c.r, c.g, c.b, 1);
    return pos.length / 3 - 1;
  };

  for (let i = 0; i < R - 1; i++) {
    for (let e = 0; e < M - 1; e++) {
      const k = o.kind(i, e);
      const n = faceN[i][e];
      const corners: [number, number][] = [
        [i, e],
        [i + 1, e],
        [i, e + 1],
        [i + 1, e + 1],
      ];
      const v = corners.map(([ci, ce]) => {
        const p = o.rings[ci][ce];
        return push(p, smoothAt(ci, ce, n), o.color(k, p[1]));
      });
      idx.push(v[0], v[1], v[2], v[2], v[1], v[3]);
    }
  }

  const centre = (ring: V3[]): V3 => {
    const c: V3 = [0, 0, 0];
    for (const p of ring) {
      c[0] += p[0] / ring.length;
      c[1] += p[1] / ring.length;
      c[2] += p[2] / ring.length;
    }
    return c;
  };
  const cap = (ring: V3[], kind: FaceKind, front: boolean): void => {
    const c = centre(ring);
    let n: V3 = [0, 0, front ? -1 : 1];
    if (o.capAlong) {
      const other = centre(front ? o.rings[1] : o.rings[R - 2]);
      n = norm(sub(c, other));
    }
    const vc = push(c, n, o.color(kind, c[1]));
    const vs = ring.map((p) => push(p, n, o.color(kind, p[1])));
    for (let j = 0; j < ring.length - 1; j++) {
      if (front) idx.push(vc, vs[j], vs[j + 1]);
      else idx.push(vc, vs[j + 1], vs[j]);
    }
  };
  if (o.capFront) cap(o.rings[0], o.capFront, true);
  if (o.capBack) cap(o.rings[R - 1], o.capBack, false);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/** Linear interpolation along a polyline of (x, y) points sorted by x, flat beyond its ends. */
export function poly(points: readonly (readonly [number, number])[], x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (x <= points[i][0]) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const t = (x - x0) / Math.max(1e-6, x1 - x0);
      // a little ease so a profile reads as a curve instead of a folded sheet
      const s = t * t * (3 - 2 * t);
      return y0 + (y1 - y0) * (t * 0.5 + s * 0.5);
    }
  }
  return points[points.length - 1][1];
}

/** Puts a loft's rings in the order that makes its faces point out of the body (not into it). */
export function orientOutward(rings: V3[][]): V3[][] {
  const c: V3 = [0, 0, 0];
  let n = 0;
  for (const r of rings) {
    for (const p of r) {
      c[0] += p[0];
      c[1] += p[1];
      c[2] += p[2];
      n++;
    }
  }
  c[0] /= n;
  c[1] /= n;
  c[2] /= n;
  const p00 = rings[0][0];
  const p10 = rings[1][0];
  const p01 = rings[0][1];
  const u: V3 = [p10[0] - p00[0], p10[1] - p00[1], p10[2] - p00[2]];
  const v: V3 = [p01[0] - p00[0], p01[1] - p00[1], p01[2] - p00[2]];
  const nrm: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const out: V3 = [p00[0] - c[0], 0, p00[2] - c[2]];
  const d = nrm[0] * out[0] + nrm[2] * out[2];
  return d < 0 ? rings.map((r) => [...r].reverse()) : rings;
}


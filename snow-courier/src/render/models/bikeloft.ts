import * as THREE from 'three';
import { loft, poly, type FaceKind, type V3 } from './carloft';

export type Pts = readonly (readonly [number, number])[];

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How a smooth shell is coloured: the paint, a dark trim, a dark glass. Shading follows the height. */
export interface Paint {
  paint: number;
  trim?: number;
  glass?: number;
  /** Darkening of the lowest parts (0..1). */
  low?: number;
}

export function tint(p: Paint): (kind: FaceKind, y: number) => THREE.Color {
  const base = new THREE.Color(p.paint);
  const trim = new THREE.Color(p.trim ?? 0x23272f);
  const glass = new THREE.Color(p.glass ?? 0x9fc9e8);
  const low = p.low ?? 0.3;
  return (kind, y) => {
    const c = new THREE.Color();
    switch (kind) {
      case 'trim':
        return c.copy(trim);
      case 'glass':
        return c.copy(glass).multiplyScalar(0.7 + 0.3 * smooth(0.6, 1.4, y));
      default:
        // lighter on top, a little darker towards the ground
        return c.copy(base).multiplyScalar(1 - low + low * smooth(0.25, 1.15, y));
    }
  };
}

export interface Station {
  z: number;
  /** Half width at this station. */
  w: number;
  top: number;
  bot: number;
}

/** Stations along z from z0 to z1 whose half width, top and bottom follow the given profiles. */
export function stations(z0: number, z1: number, n: number, w: Pts, top: Pts, bot: Pts, extra: number[] = []): Station[] {
  const zs = new Set<number>([z0, z1]);
  for (let i = 1; i < n; i++) zs.add(z0 + ((z1 - z0) * i) / n);
  for (const z of extra) if (z > z0 && z < z1) zs.add(z);
  return [...zs].sort((a, b) => a - b).map((z) => ({ z, w: poly(w, z), top: poly(top, z), bot: Math.min(poly(bot, z), poly(top, z) - 0.02) }));
}

/** A smooth body running along z: flat-ish underside, bulging flanks and a rounded crown. */
export function shell(st: Station[], paint: Paint, o: { crown?: number; flat?: boolean; capEnds?: boolean; trimEdge?: boolean } = {}): THREE.BufferGeometry {
  const color = tint(paint);
  const crown = o.crown ?? 0.07;
  const ring = (s: Station): V3[] => {
    const h = s.top - s.bot;
    const { z, w } = s;
    const left: V3[] = [
      [-0.7 * w, s.bot, z],
      [-0.96 * w, s.bot + 0.16 * h, z],
      [-w, s.bot + 0.5 * h, z],
      [-0.95 * w, s.bot + 0.84 * h, z],
      [-0.62 * w, s.top - 0.02 * h, z],
      [-0.3 * w, s.top + crown * h * 0.6, z],
    ];
    const right: V3[] = [...left].reverse().map(([x, y, zz]): V3 => [-x, y, zz]);
    return [...left, [0, s.top + crown * h, z], ...right];
  };
  const rings = st.map(ring);
  return loft({
    rings,
    kind: (_i, e) => (o.trimEdge && (e === 0 || e === 11) ? 'trim' : 'paint'),
    color,
    capFront: o.capEnds === false ? undefined : 'paint',
    capBack: o.capEnds === false ? undefined : 'paint',
  });
}

/** A curved cover over a wheel (a mudguard): a thin arch of constant width around the wheel centre. */
export function fender(cz: number, cy: number, R: number, w: number, arc: number, paint: Paint, thick = 0.04): THREE.BufferGeometry {
  const st: Station[] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = -arc + (2 * arc * i) / n;
    const y = cy + R * Math.cos(a);
    // a little narrower at both ends, like a pressed sheet
    const e = Math.abs(a) / arc;
    st.push({ z: cz + R * Math.sin(a), w: w * (1 - 0.22 * e * e), top: y + thick, bot: y });
  }
  return shell(st, paint, { crown: 0.5 });
}

/**
 * A tyre: the profile of a real one (round shoulders, flat tread) turned around the axle. Built around the X axis at
 * the origin; the open inner side is hidden by the rim.
 */
export function tyre(R: number, halfWidth: number): THREE.LatheGeometry {
  const r0 = R - 0.1;
  const hw = halfWidth;
  const profile = [
    new THREE.Vector2(r0, -hw * 0.78),
    new THREE.Vector2(R - 0.055, -hw * 0.98),
    new THREE.Vector2(R - 0.016, -hw * 0.82),
    new THREE.Vector2(R + 0.002, -hw * 0.45),
    new THREE.Vector2(R + 0.002, hw * 0.45),
    new THREE.Vector2(R - 0.016, hw * 0.82),
    new THREE.Vector2(R - 0.055, hw * 0.98),
    new THREE.Vector2(r0, hw * 0.78),
  ];
  return new THREE.LatheGeometry(profile, 22);
}

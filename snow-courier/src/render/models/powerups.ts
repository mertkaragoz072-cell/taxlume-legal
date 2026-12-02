import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import type { PowerKind } from '../../core/types';

export const POWER_COLORS: Record<PowerKind, number> = {
  magnet: 0xff5d7a,
  shield: 0x5fb4ff,
  turbo: 0xffa31a,
};

/** Floating collectables, about 1.3 m across, facing +Z. A glowing ring makes them readable from afar. */
export function powerGeometry(kind: PowerKind): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0;
  const flat = { ao: 0, noGround: true };
  g.add(new THREE.TorusGeometry(0.8, 0.05, 6, 28), POWER_COLORS[kind], 0, 0, -0.05, flat);
  if (kind === 'magnet') {
    // Horseshoe: a half torus opening downwards, silver tips.
    b.add(new THREE.TorusGeometry(0.34, 0.15, 8, 16, Math.PI), 0xe0443c, 0, 0.08, 0, flat);
    for (const sx of [-1, 1]) {
      b.cyl(0.15, 0.15, 0.34, sx * 0.34, -0.1, 0, 0xe0443c, { seg: 10, ...flat });
      b.cyl(0.155, 0.155, 0.16, sx * 0.34, -0.36, 0, 0xe9edf5, { seg: 10, ...flat });
    }
    g.gem(0.07, 0, 0.6, 0.1, 0xfff0a0);
  } else if (kind === 'shield') {
    const s = new THREE.Shape();
    s.moveTo(0, 0.55);
    s.lineTo(0.42, 0.42);
    s.lineTo(0.42, 0.0);
    s.quadraticCurveTo(0.4, -0.38, 0, -0.62);
    s.quadraticCurveTo(-0.4, -0.38, -0.42, 0.0);
    s.lineTo(-0.42, 0.42);
    s.closePath();
    const body = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
    b.add(body, 0x3f86dc, 0, 0, -0.06, flat);
    const inner = body.clone();
    inner.scale(0.62, 0.62, 0.6);
    b.add(inner, 0xffd54d, 0, 0.02, 0.07, flat);
    g.gem(0.09, 0, 0.04, 0.2, 0xffffff);
  } else {
    // Lightning bolt.
    const s = new THREE.Shape();
    s.moveTo(0.12, 0.62);
    s.lineTo(-0.34, -0.04);
    s.lineTo(-0.04, -0.04);
    s.lineTo(-0.16, -0.62);
    s.lineTo(0.34, 0.1);
    s.lineTo(0.05, 0.1);
    s.closePath();
    const bolt = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
    b.add(bolt, 0xff7a1a, 0, 0, -0.05, flat);
    const front = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    front.scale(0.8, 0.8, 1);
    g.add(front, 0xffe27a, 0, 0, 0.1, flat);
  }
  return b.build();
}

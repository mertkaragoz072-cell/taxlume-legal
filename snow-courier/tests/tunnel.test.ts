import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildTunnel, type TunnelPiece } from '../src/render/models/scenery';

/** Every vertex of a geometry, in its own coordinates. */
function vertices(g: THREE.BufferGeometry): THREE.Vector3[] {
  const pos = g.attributes.position;
  if (!pos) return [];
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  return out;
}

describe('the mountain tunnel', () => {
  it('has nothing in the road: the way through is clear of every part of the mountain', () => {
    // The free space of the tunnel: between the walls (5.4 m from the middle), below the ceiling lights (about 5.5 m).
    // A rock face poking in here once showed up as a flat wall in front of the rider every 40 m.
    for (const piece of ['in', 'mid', 'out'] as TunnelPiece[]) {
      for (const seed of [1, 2, 3]) {
        const t = buildTunnel(piece, seed);
        for (const geo of [t.std, t.glow]) {
          const inRoad = vertices(geo).filter((v) => Math.abs(v.x) < 4.5 && v.y > 0.05 && v.y < 5.3 && v.z < -2.5 && v.z > -37.5);
          expect(inRoad.length, `${piece} #${seed}`).toBe(0);
        }
      }
    }
  });

  it('still has a mountain over it', () => {
    const t = buildTunnel('mid', 1);
    const top = Math.max(...vertices(t.std).map((v) => v.y));
    expect(top).toBeGreaterThan(8);
    const width = Math.max(...vertices(t.std).map((v) => Math.abs(v.x)));
    expect(width).toBeGreaterThan(15);
  });
});

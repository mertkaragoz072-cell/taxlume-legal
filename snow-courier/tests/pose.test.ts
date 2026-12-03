import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { poseCourier, type CourierPose } from '../src/render/models/pose';

/** One small triangle at (x, y, z), so a test can say where a piece of the courier is. */
function tri(pieces: [number, number, number][]): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  pieces.forEach(([x, y, z], n) => {
    pos.push(x, y, z, x + 0.01, y, z, x, y + 0.01, z);
    idx.push(n * 3, n * 3 + 1, n * 3 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pieces.flatMap(() => [0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setIndex(idx);
  return g;
}

const POSE: CourierPose = { twist: 0, shiftX: 0, cutY: -0.1, halfW: 0.36, frontZ: -0.4 };

describe('the Tripo courier is re-posed for each machine', () => {
  it('keeps the torso and the head, and cuts away the arms and the legs', () => {
    const body = tri([
      [0, 0.3, 0], // chest: stays
      [0, 1.0, -0.1], // head: stays
      [0.5, 0.1, -0.2], // an arm out to the side: goes
      [0, 0.1, -0.7], // a hand reaching forward: goes
      [0.2, -0.4, 0], // a leg: goes
    ]);
    const empty = tri([]);
    const posed = poseCourier({ body, jacket: empty, helmet: empty }, POSE);
    expect(posed.body.getIndex()!.count / 3).toBe(2);
    // the loaded geometry is left alone: it is shared by every rider
    expect(body.getIndex()!.count / 3).toBe(5);
  });

  it('turns the whole courier about the pivot and moves it onto the middle line', () => {
    const body = tri([[0.5, 1.0, -0.3]]); // a head point, 0.4 right of the pivot and 0.3 ahead of it
    const empty = tri([]);
    const posed = poseCourier(
      { body, jacket: empty, helmet: empty },
      { ...POSE, yaw: Math.PI / 2, pivot: [0.1, 0], shiftX: -0.1, cutY: -1, frontZ: -2 },
    );
    const p = posed.body.getAttribute('position');
    // a quarter turn about (0.1, 0): (0.4, -0.3) becomes (-0.3, -0.4); then the pivot's x goes to 0
    expect(Math.abs(p.getX(0) - -0.3)).toBeLessThan(1e-4);
    expect(Math.abs(p.getZ(0) - -0.4)).toBeLessThan(1e-4);
  });

  it('untwists the body below the shoulders but not the head', () => {
    const body = tri([
      [0, 0.0, -0.3],
      [0, 1.0, -0.3],
    ]);
    const empty = tri([]);
    const posed = poseCourier({ body, jacket: empty, helmet: empty }, { ...POSE, twist: Math.PI / 2, cutY: -1, frontZ: -2 });
    const p = posed.body.getAttribute('position');
    expect(Math.abs(p.getX(0) - -0.3)).toBeLessThan(1e-4); // the low point swung a quarter turn
    expect(Math.abs(p.getZ(0))).toBeLessThan(1e-4);
    expect(Math.abs(p.getX(3))).toBeLessThan(1e-4); // the head did not move
    expect(Math.abs(p.getZ(3) - -0.3)).toBeLessThan(1e-4);
  });
});

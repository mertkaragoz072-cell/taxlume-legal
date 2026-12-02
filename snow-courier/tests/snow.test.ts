import { describe, expect, it } from 'vitest';
import { snowRelief } from '../src/render/models/street';
import { LAYOUT } from '../src/render/layout';

describe('the snowfield terrain', () => {
  it('joins seamlessly from one 40 m chunk to the next', () => {
    for (let x = 12; x < 60; x += 1.7) {
      expect(snowRelief(x, 0)).toBeCloseTo(snowRelief(x, -LAYOUT.chunk), 9);
      expect(snowRelief(-x, 0)).toBeCloseTo(snowRelief(-x, -LAYOUT.chunk), 9);
    }
  });

  it('is flat where it meets the pavement and rolls further out, without ever becoming a wall', () => {
    let nearMax = 0;
    let farMax = 0;
    let farMin = 0;
    for (let z = 0; z >= -LAYOUT.chunk; z -= 0.5) {
      nearMax = Math.max(nearMax, Math.abs(snowRelief(LAYOUT.sidewalkOut, z)));
      for (const x of [20, 30, 45, -25, -50]) {
        farMax = Math.max(farMax, snowRelief(x, z));
        farMin = Math.min(farMin, snowRelief(x, z));
      }
    }
    expect(nearMax).toBeLessThan(0.01);
    expect(farMax).toBeGreaterThan(0.25);
    expect(farMax).toBeLessThan(1.2);
    expect(farMin).toBeGreaterThan(-0.6);
  });

  it('changes gently: no cliff within a metre', () => {
    for (let z = 0; z > -LAYOUT.chunk; z -= 0.4) {
      for (const x of [16, 24, 40, -30]) expect(Math.abs(snowRelief(x, z - 0.5) - snowRelief(x, z))).toBeLessThan(0.35);
    }
  });
});

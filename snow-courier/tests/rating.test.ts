import { describe, expect, it } from 'vitest';
import { deliveryStars, starString } from '../src/rating';

describe('delivery star rating', () => {
  it('late is one star, a big tip is five, and it never leaves 1..5', () => {
    expect(deliveryStars({ reward: 100, tip: 0, extra: 0, late: true })).toBe(1);
    expect(deliveryStars({ reward: 100, tip: 0, extra: 0, late: false })).toBe(2);
    expect(deliveryStars({ reward: 100, tip: 10, extra: 0, late: false })).toBe(3);
    expect(deliveryStars({ reward: 100, tip: 25, extra: 0, late: false })).toBe(4);
    expect(deliveryStars({ reward: 100, tip: 50, extra: 30, late: false })).toBe(5);
    expect(deliveryStars({ reward: 0, tip: 0, extra: 0, late: false })).toBe(2);
  });
  it('draws five characters', () => {
    expect(starString(3)).toBe('★★★☆☆');
  });
});

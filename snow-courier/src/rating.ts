/** The customer's star rating (1..5) for a delivery: late is one star, a good tip or a careful fragile order earns more. */
export function deliveryStars(d: { reward: number; tip: number; extra: number; late: boolean }): number {
  if (d.late) return 1;
  const ratio = d.reward > 0 ? d.tip / d.reward : 0;
  let stars = ratio >= 0.35 ? 5 : ratio >= 0.2 ? 4 : ratio > 0 ? 3 : 2;
  if (d.extra > 0) stars += 1;
  return Math.min(5, stars);
}

export const starString = (n: number): string => '★'.repeat(n) + '☆'.repeat(5 - n);

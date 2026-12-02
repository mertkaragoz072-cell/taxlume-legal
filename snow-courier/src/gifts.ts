/** Gift boxes: earned for beating drones, finishing the daily missions, a 7-day streak and daily challenge tiers. */
export interface GiftRoll {
  gold: number;
  jackpot: boolean;
}

/** `rand` returns a float in [0, 1); injected so tests are exact. */
export function rollGift(rand: () => number = Math.random): GiftRoll {
  if (rand() < 0.06) return { gold: 1000, jackpot: true };
  // Bell-shaped between 80 and 420: the middle is common, the extremes rare.
  const x = (rand() + rand() + rand()) / 3;
  return { gold: Math.round((80 + x * 340) / 10) * 10, jackpot: false };
}

export const MAX_GIFTS = 20;

import { dayKey } from './missions';

/** Coming back every day pays more every day, up to a gift box on the seventh. */
export interface Streak {
  /** Day of the last claim, and how many days in a row up to and including it. */
  last: string | null;
  count: number;
}

export const emptyStreak = (): Streak => ({ last: null, count: 0 });
export const STREAK_REWARDS: readonly number[] = [50, 80, 120, 160, 220, 300, 500];

const dayNumber = (key: string): number => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

export interface StreakStatus {
  canClaim: boolean;
  /** 1-based day (1..7) that claiming now would count as. */
  day: number;
}

export function streakStatus(s: Streak, today: string = dayKey()): StreakStatus {
  if (!s.last) return { canClaim: true, day: 1 };
  const gap = dayNumber(today) - dayNumber(s.last);
  if (gap <= 0) return { canClaim: false, day: ((s.count - 1) % STREAK_REWARDS.length) + 1 };
  if (gap === 1) return { canClaim: true, day: (s.count % STREAK_REWARDS.length) + 1 };
  return { canClaim: true, day: 1 };
}

export interface StreakClaim {
  streak: Streak;
  gold: number;
  /** The seventh day also hands out a gift box. */
  gift: boolean;
  day: number;
}

export function claimStreak(s: Streak, today: string = dayKey()): StreakClaim | null {
  const st = streakStatus(s, today);
  if (!st.canClaim) return null;
  return {
    streak: { last: today, count: st.day === 1 ? 1 : s.count + 1 },
    gold: STREAK_REWARDS[st.day - 1],
    gift: st.day === STREAK_REWARDS.length,
    day: st.day,
  };
}

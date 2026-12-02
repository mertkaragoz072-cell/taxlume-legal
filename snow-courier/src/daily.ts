import { dayKey } from './missions';

/**
 * The daily challenge: everybody gets the same road (the seed comes from the date), upgrades and companions are
 * switched off so the board is fair, and three distance tiers pay out once per day.
 */
export interface DailyTier {
  id: 'bronze' | 'silver' | 'gold';
  /** Metres to ride. */
  distance: number;
  /** Gold, paid once per day. */
  reward: number;
}

export const DAILY_TIERS: readonly DailyTier[] = [
  { id: 'bronze', distance: 600, reward: 100 },
  { id: 'silver', distance: 1500, reward: 250 },
  { id: 'gold', distance: 3000, reward: 500 },
];

export interface DailyState {
  day: string;
  /** Best score and distance today, tries so far, and how many tiers have been paid. */
  best: number;
  bestDistance: number;
  tries: number;
  tiers: number;
  /** Best score already sent to the online board today. */
  sent: number;
}

export const emptyDaily = (day: string): DailyState => ({ day, best: 0, bestDistance: 0, tries: 0, tiers: 0, sent: 0 });

export function rollDaily(s: DailyState | null | undefined, today: string = dayKey()): DailyState {
  return s && s.day === today ? s : emptyDaily(today);
}

/** The same positive integer for everyone on the same day. */
export function dailySeed(day: string): number {
  let h = 2166136261;
  for (const ch of `snow-courier:${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return (h % 2_000_000_000) + 1;
}

export interface DailyOutcome {
  state: DailyState;
  /** Tiers reached for the first time today, and the gold they pay. */
  newTiers: DailyTier[];
  gold: number;
  record: boolean;
}

export function applyDailyRun(s: DailyState, run: { score: number; distance: number }): DailyOutcome {
  const reached = DAILY_TIERS.filter((t) => run.distance >= t.distance).length;
  const newTiers = DAILY_TIERS.slice(s.tiers, Math.max(s.tiers, reached));
  const state: DailyState = {
    ...s,
    best: Math.max(s.best, run.score),
    bestDistance: Math.max(s.bestDistance, Math.floor(run.distance)),
    tries: s.tries + 1,
    tiers: Math.max(s.tiers, reached),
  };
  return { state, newTiers, gold: newTiers.reduce((n, t) => n + t.reward, 0), record: run.score > s.best };
}

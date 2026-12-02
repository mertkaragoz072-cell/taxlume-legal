/** How often a full-screen ad may interrupt: at most once in this long. The same
 * clock restarts whenever the player watches any ad, or comes back to the app, so
 * nobody meets one the moment they open the game or right after choosing to watch. */
export const INTERSTITIAL_INTERVAL_MS = 10 * 60 * 1000;

/** The interval in use. EXPO_PUBLIC_INTERSTITIAL_INTERVAL_MS shortens it for testing only. */
export function interstitialIntervalMs(): number {
  const override = Number(process.env.EXPO_PUBLIC_INTERSTITIAL_INTERVAL_MS);
  return Number.isFinite(override) && override > 0 ? override : INTERSTITIAL_INTERVAL_MS;
}

/** True when enough time has passed since the last ad of any kind. */
export function interstitialDue(
  now: number,
  lastAdAt: number,
  intervalMs = interstitialIntervalMs()
): boolean {
  return now - lastAdAt >= intervalMs;
}

/** The moments an ad may interrupt: only when the player is not in the middle of
 * anything (learning the game, answering a question, reading a result). */
export interface BreakState {
  started: boolean;
  gameOver: boolean;
  onboardingDone: boolean;
  mentorActive: boolean;
  /** a decision, request, offer, summary, reward or rank-up is waiting on the player */
  somethingWaiting: boolean;
}

export function isNaturalBreak(b: BreakState): boolean {
  return b.started && !b.gameOver && b.onboardingDone && !b.mentorActive && !b.somethingWaiting;
}

/** How long to wait before asking an ad network again after a load failed: 5 s,
 * then twice as long each time, never more than a minute. A network with nothing
 * to show right now is not hammered, and the player's next tap usually meets a
 * loaded ad anyway. */
export function retryDelayMs(failures: number): number {
  const n = Math.max(1, Math.floor(failures));
  return Math.min(60_000, 5_000 * 2 ** (n - 1));
}

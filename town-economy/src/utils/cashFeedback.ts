/** Whether a change in cash is worth a floating "+12" over the counter.
 *
 * Cash moves on every tick (wages, tax, small income), and a label on each of
 * those would be noise. A change counts when it is something the player did or
 * earned: a gain of at least two coins or half a percent of what they hold, and
 * a loss only from one percent, since small losses are the economy running and
 * larger ones are a purchase. */
export function visibleCashChange(total: number, cash: number): boolean {
  if (!Number.isFinite(total) || total === 0) return false;
  const size = Math.abs(total);
  const held = Math.max(0, Math.abs(cash));
  return total > 0 ? size >= Math.max(2, held * 0.005) : size >= Math.max(2, held * 0.01);
}

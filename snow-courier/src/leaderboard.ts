/** The player's best runs, kept on the device. A global board can sit behind the same shape later. */
export interface BoardEntry {
  score: number;
  distance: number;
  deliveries: number;
  /** Local calendar day, e.g. "2026-12-03". */
  day: string;
}

export const BOARD_SIZE = 10;

/** Adds a run and keeps the best `BOARD_SIZE`. Returns the new board and the 0-based rank (null if it did not make it). */
export function insertScore(board: readonly BoardEntry[], entry: BoardEntry): { board: BoardEntry[]; rank: number | null } {
  const all = [...board, entry].sort((a, b) => b.score - a.score || b.distance - a.distance);
  // Equal runs keep the older one first: find the position of the new entry by identity.
  const rank = all.indexOf(entry);
  const top = all.slice(0, BOARD_SIZE);
  return { board: top, rank: rank >= 0 && rank < BOARD_SIZE ? rank : null };
}

/** The seam for an online board: the shell can implement it with Game Center / Play Games / a server. */
export interface LeaderboardProvider {
  submit(entry: BoardEntry): Promise<void>;
}

import { Game, REVIVE_CODE } from './game';
import { cleanUpgrades, type CompanionId, type GameOptions, type Upgrades } from './progression';
import type { Command } from './types';

/**
 * Everything needed to play a run again, exactly: the seed, what upgrades / companion were active, how many
 * simulation steps were run and which command was given at which step. The simulation is deterministic, so
 * replaying the log gives the same run. It powers the highlight clip and lets a server re-check a score.
 */
export interface ReplayLog {
  v: 1;
  /** Version of the simulation rules that made it: a replay only means anything to the same rules. */
  sim: number;
  seed: number;
  upgrades: Upgrades;
  companion: CompanionId | null;
  /** Steps run until the end of the run (the crash and the slide after it included). */
  steps: number;
  /** [step, command code]: 0 left, 1 right, 2 jump, 3 duck, 4 revive (with a third number: the slide steps before it). */
  cmds: [number, number, number?][];
}

/** Bump whenever a change to the simulation would make an old replay play out differently. */
export const SIM_VERSION = 2;
/** The longest replay accepted (10 minutes of riding): keeps a hostile log from eating the server's CPU. */
export const MAX_STEPS = 120 * 60 * 10;
export const MAX_CMDS = 20_000;

const COMMANDS: Command[] = ['left', 'right', 'jump', 'duck'];
export const FIXED_DT = 1 / 120;

export function logOf(g: Game): ReplayLog {
  return {
    v: 1,
    sim: SIM_VERSION,
    seed: g.seed,
    upgrades: cleanUpgrades(g.opts.upgrades),
    companion: g.opts.companion ?? null,
    steps: g.steps,
    cmds: g.log.map((c) => [...c] as [number, number, number?]),
  };
}

export const optionsOf = (log: ReplayLog): GameOptions => ({ upgrades: cleanUpgrades(log.upgrades), companion: log.companion });

/** A fresh game set up to replay `log` from its first step. Drive it with `stepReplay`. */
export function startReplay(log: ReplayLog, into?: Game): Game {
  const g = into ?? new Game(log.seed, optionsOf(log));
  if (into) into.reset(log.seed, optionsOf(log));
  g.start();
  return g;
}

/**
 * Runs one simulation step of the replay (applying the commands due at this step). Returns false once the
 * replay is over: the log has run out, or the rider crashed and no revive follows.
 */
export function stepReplay(g: Game, log: ReplayLog, cursor: { i: number }): boolean {
  if (g.steps >= log.steps) return false;
  while (cursor.i < log.cmds.length && log.cmds[cursor.i][0] <= g.steps) {
    const [, code, slide] = log.cmds[cursor.i];
    cursor.i++;
    if (code === REVIVE_CODE) {
      // The slide after the crash ran in the live game too (while the second-chance offer was up).
      for (let k = 0; k < (slide ?? 0) && g.state === 'dead'; k++) g.update(FIXED_DT);
      g.revive();
    } else g.command(COMMANDS[code]);
  }
  if (g.state === 'dead') return false;
  g.update(FIXED_DT);
  return true;
}

export interface ReplayResult {
  score: number;
  distance: number;
  coins: number;
  deliveries: number;
  state: Game['state'];
}

/** Plays the whole log without drawing anything and reports how the run ended. */
export function runReplay(log: ReplayLog): ReplayResult {
  const g = startReplay(log);
  const cursor = { i: 0 };
  for (let i = 0; i < log.steps + 2 * MAX_CMDS && stepReplay(g, log, cursor); i++) g.drainEvents();
  return { score: g.score, distance: g.distance, coins: g.coins, deliveries: g.deliveries, state: g.state };
}

/**
 * Re-checks a claimed score. Engines compute exp() / sin() slightly differently, so a replay made on a phone
 * can differ in the last digits when it is re-run on a server: a small tolerance is allowed.
 */
export function verifyReplay(log: ReplayLog, claimedScore: number, tolerance = 0.03): { ok: boolean; replayed: number; distance: number } {
  if (!Number.isFinite(claimedScore) || claimedScore < 0 || log.sim !== SIM_VERSION) return { ok: false, replayed: 0, distance: 0 };
  const { score, distance } = runReplay(log);
  return { ok: Math.abs(score - claimedScore) <= Math.max(5, claimedScore * tolerance), replayed: score, distance: Math.floor(distance) };
}

/**
 * Turns whatever came over the wire into a clean log, or null if it is not one: only known fields survive, every
 * command is checked, and the sizes are capped. The server stores and replays the result, never the raw input.
 */
export function sanitizeLog(raw: unknown): ReplayLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  const seed = int(r.seed, 0, 4_294_967_295);
  const steps = int(r.steps, 1, MAX_STEPS);
  if (r.v !== 1 || r.sim !== SIM_VERSION || seed === null || steps === null) return null;
  if (!Array.isArray(r.cmds) || r.cmds.length > MAX_CMDS) return null;
  const cmds: [number, number, number?][] = [];
  let last = 0;
  for (const c of r.cmds) {
    if (!Array.isArray(c) || c.length < 2 || c.length > 3) return null;
    const step = int(c[0], 0, MAX_STEPS);
    const code = int(c[1], 0, REVIVE_CODE);
    const slide = c.length === 3 ? int(c[2], 0, MAX_STEPS) : 0;
    if (step === null || code === null || slide === null || step < last) return null;
    last = step;
    cmds.push(code === REVIVE_CODE ? [step, code, slide] : [step, code]);
  }
  const up = (r.upgrades && typeof r.upgrades === 'object' ? r.upgrades : {}) as Partial<Upgrades>;
  const companion = r.companion === 'dog' || r.companion === 'reindeer' || r.companion === 'penguin' ? r.companion : null;
  return { v: 1, sim: SIM_VERSION, seed, upgrades: cleanUpgrades(up), companion, steps, cmds };
}

import { Rng } from './core/rng';

/** Everything a run can be measured by. Filled in by the game, judged here. */
export interface RunStats {
  deliveries: number;
  coins: number;
  distance: number;
  smashes: number;
  nearMisses: number;
  /** Tricks landed, and the most landed in one flight. */
  tricks: number;
  bestFlight: number;
  powerups: number;
  maxMult: number;
  score: number;
  launches: number;
  /** Mountain-ramp launches, drones beaten, special orders (fragile / hot / bundle) delivered. */
  megas: number;
  drones: number;
  specials: number;
}

export const emptyStats = (): RunStats => ({
  deliveries: 0,
  coins: 0,
  distance: 0,
  smashes: 0,
  nearMisses: 0,
  tricks: 0,
  bestFlight: 0,
  powerups: 0,
  maxMult: 1,
  score: 0,
  launches: 0,
  megas: 0,
  drones: 0,
  specials: 0,
});

export type Metric = keyof RunStats;

export interface MissionDef {
  id: string;
  metric: Metric;
  /** `run`: reach it within one run. `day`: add it up over all of today's runs. */
  scope: 'run' | 'day';
  target: number;
  /** Gold. */
  reward: number;
}

export const MISSIONS: readonly MissionDef[] = [
  { id: 'deliv-run-3', metric: 'deliveries', scope: 'run', target: 3, reward: 120 },
  { id: 'deliv-day-6', metric: 'deliveries', scope: 'day', target: 6, reward: 160 },
  { id: 'coins-run-150', metric: 'coins', scope: 'run', target: 150, reward: 140 },
  { id: 'coins-day-400', metric: 'coins', scope: 'day', target: 400, reward: 130 },
  { id: 'dist-run-2500', metric: 'distance', scope: 'run', target: 2500, reward: 150 },
  { id: 'dist-day-8000', metric: 'distance', scope: 'day', target: 8000, reward: 150 },
  { id: 'smash-day-6', metric: 'smashes', scope: 'day', target: 6, reward: 140 },
  { id: 'near-day-8', metric: 'nearMisses', scope: 'day', target: 8, reward: 140 },
  { id: 'trick-day-5', metric: 'tricks', scope: 'day', target: 5, reward: 130 },
  { id: 'flight-run-3', metric: 'bestFlight', scope: 'run', target: 3, reward: 180 },
  { id: 'power-day-6', metric: 'powerups', scope: 'day', target: 6, reward: 120 },
  { id: 'mult-run-4', metric: 'maxMult', scope: 'run', target: 4, reward: 200 },
  { id: 'score-run-6000', metric: 'score', scope: 'run', target: 6000, reward: 180 },
  { id: 'drone-day-2', metric: 'drones', scope: 'day', target: 2, reward: 160 },
  { id: 'special-day-3', metric: 'specials', scope: 'day', target: 3, reward: 150 },
  { id: 'mega-day-3', metric: 'megas', scope: 'day', target: 3, reward: 150 },
];

/** Cumulative numbers across all runs. */
export interface Totals {
  runs: number;
  deliveries: number;
  coins: number;
  distance: number;
  smashes: number;
  nearMisses: number;
  tricks: number;
  powerups: number;
  bestScore: number;
  bestMult: number;
  bestFlight: number;
  megas: number;
  drones: number;
  specials: number;
  /** Daily challenges finished. */
  dailies: number;
}

export const emptyTotals = (): Totals => ({
  runs: 0,
  deliveries: 0,
  coins: 0,
  distance: 0,
  smashes: 0,
  nearMisses: 0,
  tricks: 0,
  powerups: 0,
  bestScore: 0,
  bestMult: 1,
  bestFlight: 0,
  megas: 0,
  drones: 0,
  specials: 0,
  dailies: 0,
});

/** Saved profiles from before a counter existed lack it: fill in zeros so nothing turns into NaN. */
export const fixTotals = (state: MissionState): MissionState => (state.totals.dailies === undefined || state.totals.megas === undefined ? { ...state, totals: { ...emptyTotals(), ...state.totals } } : state);

export interface AchievementDef {
  id: string;
  reward: number;
  /** Progress towards the goal as [current, target]. */
  progress: (t: Totals, ctx: AchievementCtx) => [number, number];
}

export interface AchievementCtx {
  ownedSkins: number;
  totalSkins: number;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first-delivery', reward: 50, progress: (t) => [t.deliveries, 1] },
  { id: 'deliveries-25', reward: 200, progress: (t) => [t.deliveries, 25] },
  { id: 'deliveries-100', reward: 500, progress: (t) => [t.deliveries, 100] },
  { id: 'coins-1000', reward: 150, progress: (t) => [t.coins, 1000] },
  { id: 'coins-10000', reward: 600, progress: (t) => [t.coins, 10000] },
  { id: 'distance-10k', reward: 150, progress: (t) => [t.distance, 10000] },
  { id: 'distance-100k', reward: 600, progress: (t) => [t.distance, 100000] },
  { id: 'smash-25', reward: 150, progress: (t) => [t.smashes, 25] },
  { id: 'near-50', reward: 150, progress: (t) => [t.nearMisses, 50] },
  { id: 'tricks-25', reward: 150, progress: (t) => [t.tricks, 25] },
  { id: 'power-25', reward: 120, progress: (t) => [t.powerups, 25] },
  { id: 'score-5k', reward: 200, progress: (t) => [t.bestScore, 5000] },
  { id: 'score-25k', reward: 500, progress: (t) => [t.bestScore, 25000] },
  { id: 'mult-5', reward: 300, progress: (t) => [t.bestMult, 5] },
  { id: 'flight-4', reward: 250, progress: (t) => [t.bestFlight, 4] },
  { id: 'wardrobe', reward: 400, progress: (_t, c) => [c.ownedSkins, c.totalSkins] },
  { id: 'drone-5', reward: 250, progress: (t) => [t.drones, 5] },
  { id: 'special-15', reward: 250, progress: (t) => [t.specials, 15] },
  { id: 'mega-10', reward: 200, progress: (t) => [t.megas, 10] },
  { id: 'daily-7', reward: 400, progress: (t) => [t.dailies, 7] },
];

export interface MissionState {
  /** Local calendar day the daily missions belong to, e.g. "2026-12-03". */
  day: string;
  ids: string[];
  /** Day-scoped progress per mission id. */
  progress: Record<string, number>;
  /** Missions already paid out today. */
  done: string[];
  /** Unlocked achievement ids. */
  ach: string[];
  totals: Totals;
}

export const emptyState = (day: string): MissionState => ({ day, ids: pickDaily(day), progress: {}, done: [], ach: [], totals: emptyTotals() });

export function dayKey(d: Date = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The same three missions for everybody on the same day: different goals, no two of the same kind. */
export function pickDaily(day: string): string[] {
  let h = 2166136261;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rng = new Rng(h);
  const pool = [...MISSIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked: MissionDef[] = [];
  for (const m of pool) {
    if (picked.length === 3) break;
    if (!picked.some((p) => p.metric === m.metric)) picked.push(m);
  }
  return picked.map((m) => m.id);
}

export const missionById = (id: string): MissionDef | undefined => MISSIONS.find((m) => m.id === id);

/** Rolls the daily list over to today if the day has changed. Returns the same object when nothing changed. */
export function rollDay(state: MissionState, today: string): MissionState {
  if (state.day === today) return state;
  return { ...state, day: today, ids: pickDaily(today), progress: {}, done: [] };
}

/** Current value of a mission: this run's, or today's accumulated plus this run's. */
export function missionValue(m: MissionDef, state: MissionState, run: RunStats): number {
  if (m.scope === 'run') return run[m.metric];
  // Day scope adds up; "best"-type metrics (max) keep the highest seen instead.
  const before = state.progress[m.id] ?? 0;
  return m.metric === 'maxMult' || m.metric === 'bestFlight' || m.metric === 'score' ? Math.max(before, run[m.metric]) : before + run[m.metric];
}

export interface RunResult {
  /** Missions completed by this run (and paid), achievements unlocked, gold earned in total. */
  missions: MissionDef[];
  achievements: AchievementDef[];
  gold: number;
}

/**
 * Folds a finished run into the state: pays out completed daily missions and newly unlocked achievements,
 * updates today's progress and the lifetime totals. Pure: returns the new state.
 */
export function applyRun(state: MissionState, run: RunStats, ctx: AchievementCtx, today: string, daily = false): { state: MissionState; result: RunResult } {
  const s = rollDay(state, today);
  const progress = { ...s.progress };
  const done = [...s.done];
  const completed: MissionDef[] = [];
  for (const id of s.ids) {
    const m = missionById(id);
    if (!m) continue;
    const value = missionValue(m, s, run);
    if (m.scope === 'day') progress[id] = value;
    if (!done.includes(id) && value >= m.target) {
      done.push(id);
      completed.push(m);
    }
  }
  const t = { ...emptyTotals(), ...s.totals };
  const totals: Totals = {
    runs: t.runs + 1,
    deliveries: t.deliveries + run.deliveries,
    coins: t.coins + run.coins,
    distance: t.distance + Math.floor(run.distance),
    smashes: t.smashes + run.smashes,
    nearMisses: t.nearMisses + run.nearMisses,
    tricks: t.tricks + run.tricks,
    powerups: t.powerups + run.powerups,
    bestScore: Math.max(t.bestScore, run.score),
    bestMult: Math.max(t.bestMult, run.maxMult),
    bestFlight: Math.max(t.bestFlight, run.bestFlight),
    megas: t.megas + run.megas,
    drones: t.drones + run.drones,
    specials: t.specials + run.specials,
    dailies: t.dailies + (daily ? 1 : 0),
  };
  const ach = [...s.ach];
  const unlocked: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (ach.includes(a.id)) continue;
    const [cur, target] = a.progress(totals, ctx);
    if (cur >= target) {
      ach.push(a.id);
      unlocked.push(a);
    }
  }
  const gold = completed.reduce((n, m) => n + m.reward, 0) + unlocked.reduce((n, a) => n + a.reward, 0);
  return { state: { ...s, progress, done, ach, totals }, result: { missions: completed, achievements: unlocked, gold } };
}

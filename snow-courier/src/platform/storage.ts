import { post } from './bridge';
import type { MissionState } from '../missions';
import type { BoardEntry } from '../leaderboard';
import { cleanSettings, type Settings } from '../settings';
import { cleanUpgrades, type CompanionId, type Upgrades } from '../core/progression';
import { emptyDaily, type DailyState } from '../daily';
import { emptyStreak, type Streak } from '../streak';
import { isLang, type Lang } from '../i18n';
import { newPlayerId } from './remote';

/**
 * localStorage wrapper that never throws (private windows / sandboxed frames / blocked storage).
 * Inside the native app the shell injects the saved profile before the page starts and keeps the
 * copy of record (AsyncStorage), because a WebView's own storage can be wiped by the OS.
 */
const mem = new Map<string, string>();

const injected = (): Record<string, unknown> | undefined =>
  (window as unknown as { __SNOW_COURIER_NATIVE_STATE__?: Record<string, unknown> }).__SNOW_COURIER_NATIVE_STATE__;

export function load<T>(key: string, fallback: T): T {
  const nat = injected()?.[key];
  if (nat !== undefined && nat !== null) return nat as T;
  try {
    const raw = window.localStorage.getItem(`snowcourier.${key}`) ?? mem.get(key) ?? null;
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    const raw = mem.get(key);
    if (raw === undefined) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
}

export function save(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  mem.set(key, raw);
  post('save', { key, value });
  try {
    window.localStorage.setItem(`snowcourier.${key}`, raw);
  } catch {
    /* kept in memory for this session */
  }
}

export interface Profile {
  best: number;
  bestDistance: number;
  totalCoins: number;
  bestDeliveries: number;
  totalDeliveries: number;
  /** Gold spent in the garage, owned outfits and the one being worn. */
  spent: number;
  owned: number[];
  skin: number;
  /** Daily missions, achievements and lifetime totals (see missions.ts). */
  missions: MissionState | null;
  /** Best runs on this device, best first. */
  board: BoardEntry[];
  /** The guided first run has been done (or skipped). */
  tutorial: boolean;
  runs: number;
  muted: boolean;
  lang: Lang | null;
  settings: Settings;
  /** Permanent upgrades, owned companions and the one that rides along (null: none). */
  upgrades: Upgrades;
  companions: CompanionId[];
  companion: CompanionId | null;
  streak: Streak;
  /** Unopened gift boxes. */
  gifts: number;
  daily: DailyState;
  /** Random id of this install (one row per player on the online boards). */
  player: string;
}

export const defaultProfile = (): Profile => ({
  best: 0,
  bestDistance: 0,
  totalCoins: 0,
  bestDeliveries: 0,
  totalDeliveries: 0,
  spent: 0,
  owned: [0],
  skin: 0,
  missions: null,
  board: [],
  tutorial: false,
  runs: 0,
  muted: false,
  lang: null,
  settings: cleanSettings(null),
  upgrades: cleanUpgrades(null),
  companions: [],
  companion: null,
  streak: emptyStreak(),
  gifts: 0,
  daily: emptyDaily(''),
  player: newPlayerId(),
});

const COMPANION_IDS: readonly string[] = ['dog', 'reindeer', 'penguin'];

const num = (v: unknown, fallback = 0, max = 1e12): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : fallback);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Old saves lack newer fields and any field may be damaged (a hand-edited or half-written file, a bug in an old
 * version): merge over the defaults and check every field before the game trusts it. Nothing here may throw.
 */
export const loadProfile = (): Profile => {
  const raw = load<unknown>('profile', {});
  const saved = (isObj(raw) ? raw : {}) as Partial<Profile> & Record<string, unknown>;
  const d = defaultProfile();
  const p: Profile = { ...d };
  p.best = num(saved.best);
  p.bestDistance = num(saved.bestDistance);
  p.totalCoins = num(saved.totalCoins);
  p.bestDeliveries = num(saved.bestDeliveries);
  p.totalDeliveries = num(saved.totalDeliveries);
  p.spent = num(saved.spent);
  p.runs = num(saved.runs);
  p.tutorial = saved.tutorial === true;
  p.muted = saved.muted === true;
  p.lang = isLang(saved.lang) ? saved.lang : null;
  const owned = Array.isArray(saved.owned) ? saved.owned.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < 64) : [];
  p.owned = [0, ...owned.filter((i) => i !== 0)];
  p.skin = typeof saved.skin === 'number' && p.owned.includes(saved.skin) ? saved.skin : 0;
  p.missions = isObj(saved.missions) && Array.isArray(saved.missions.ids) && isObj(saved.missions.totals) && typeof saved.missions.day === 'string' ? (saved.missions as unknown as Profile['missions']) : null;
  p.board = Array.isArray(saved.board) ? saved.board.filter((e) => isObj(e) && typeof e.score === 'number' && typeof e.distance === 'number') : [];
  p.settings = cleanSettings(isObj(saved.settings) ? (saved.settings as Partial<Settings>) : null);
  p.upgrades = cleanUpgrades(isObj(saved.upgrades) ? (saved.upgrades as Partial<Upgrades>) : null);
  p.companions = (Array.isArray(saved.companions) ? saved.companions : []).filter((c): c is CompanionId => typeof c === 'string' && COMPANION_IDS.includes(c));
  p.companion = typeof saved.companion === 'string' && p.companions.includes(saved.companion as CompanionId) ? (saved.companion as CompanionId) : null;
  const st = saved.streak;
  p.streak =
    isObj(st) && (st.last === null || (typeof st.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(st.last))) && typeof st.count === 'number' && Number.isInteger(st.count) && st.count >= 0 && st.count < 100000
      ? { last: st.last as string | null, count: st.count }
      : emptyStreak();
  p.gifts = Math.min(99, Math.floor(num(saved.gifts)));
  const dl = saved.daily;
  p.daily = isObj(dl) && typeof dl.day === 'string' ? { ...emptyDaily(dl.day), best: num(dl.best), bestDistance: num(dl.bestDistance), tries: num(dl.tries), tiers: Math.min(3, Math.floor(num(dl.tiers))), sent: num(dl.sent) } : emptyDaily('');
  p.player = typeof saved.player === 'string' && saved.player.length >= 8 && saved.player.length <= 64 ? saved.player : d.player;
  return p;
};
export const saveProfile = (p: Profile): void => save('profile', p);

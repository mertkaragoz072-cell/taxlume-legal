import { post } from './bridge';
import type { MissionState } from '../missions';
import type { BoardEntry } from '../leaderboard';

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
  lang: 'tr' | 'en' | null;
}

export const defaultProfile: Profile = { best: 0, bestDistance: 0, totalCoins: 0, bestDeliveries: 0, totalDeliveries: 0, spent: 0, owned: [0], skin: 0, missions: null, board: [], tutorial: false, runs: 0, muted: false, lang: null };

export const loadProfile = (): Profile => {
  const p = { ...defaultProfile, ...load<Partial<Profile>>('profile', {}) };
  return { ...p, owned: p.owned.includes(0) ? [...p.owned] : [0, ...p.owned] };
};
export const saveProfile = (p: Profile): void => save('profile', p);

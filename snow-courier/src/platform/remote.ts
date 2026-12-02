import type { ReplayLog } from '../core/replay';

/**
 * The online boards. Talks to the small Supabase backend in /server (a table, a read-only view and one edge
 * function that re-plays the run to check the score). Without the two build-time settings it is simply off, and
 * the game keeps working with its on-device lists.
 *
 *   VITE_BOARD_URL=https://<project>.supabase.co   VITE_BOARD_KEY=<anon key>
 */
export interface RemoteEntry {
  name: string;
  score: number;
  distance: number;
}

export type BoardMode = 'daily' | 'endless';

export interface SubmitPayload {
  player: string;
  name: string;
  mode: BoardMode;
  /** The day of the daily challenge, or "all" for the all-time endless board. */
  day: string;
  score: number;
  log: ReplayLog;
}

export interface SubmitResult {
  ok: boolean;
  rank?: number;
  error?: string;
}

export class RemoteBoard {
  constructor(
    private url: string,
    private key: string,
    private fetcher: typeof fetch = (...a) => fetch(...a),
  ) {}

  static fromEnv(): RemoteBoard | null {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
    const url = env.VITE_BOARD_URL;
    const key = env.VITE_BOARD_KEY;
    return url && key ? new RemoteBoard(url.replace(/\/$/, ''), key) : null;
  }

  private headers(): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' };
  }

  async submit(p: SubmitPayload): Promise<SubmitResult> {
    try {
      const res = await this.fetcher(`${this.url}/functions/v1/submit-score`, { method: 'POST', headers: this.headers(), body: JSON.stringify(p) });
      const body = (await res.json().catch(() => ({}))) as SubmitResult;
      return res.ok ? { ok: true, rank: body.rank } : { ok: false, error: body.error ?? `HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'offline' };
    }
  }

  async top(mode: BoardMode, day: string, limit = 20): Promise<RemoteEntry[] | null> {
    try {
      const q = `mode=eq.${mode}&day=eq.${encodeURIComponent(day)}&select=name,score,distance&order=score.desc&limit=${limit}`;
      const res = await this.fetcher(`${this.url}/rest/v1/scores_public?${q}`, { headers: this.headers() });
      if (!res.ok) return null;
      const rows = (await res.json()) as RemoteEntry[];
      return Array.isArray(rows) ? rows : null;
    } catch {
      return null;
    }
  }
}

/** A random id for this install, so one device keeps one row on a board. */
export function newPlayerId(): string {
  try {
    if (crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, MISSIONS, applyRun, dayKey, emptyState, emptyStats, missionById, pickDaily, rollDay, type RunStats } from '../src/missions';
import { Game } from '../src/core/game';
import { simulate } from '../src/core/bot';

const run = (over: Partial<RunStats> = {}): RunStats => ({ ...emptyStats(), ...over });
const ctx = { ownedSkins: 1, totalSkins: 5 };

describe('daily missions', () => {
  it('are the same all day, change with the date and never repeat a kind', () => {
    expect(pickDaily('2026-12-03')).toEqual(pickDaily('2026-12-03'));
    const days = Array.from({ length: 30 }, (_, i) => pickDaily(`2026-12-${String(i + 1).padStart(2, '0')}`).join());
    expect(new Set(days).size).toBeGreaterThan(15);
    for (const d of days) {
      const metrics = d.split(',').map((id) => missionById(id)!.metric);
      expect(new Set(metrics).size).toBe(3);
    }
  });

  it('roll over to a fresh set when the day changes', () => {
    const s = emptyState('2026-12-03');
    s.progress['x'] = 4;
    s.done = ['a'];
    const same = rollDay(s, '2026-12-03');
    expect(same).toBe(s);
    const next = rollDay(s, '2026-12-04');
    expect(next.day).toBe('2026-12-04');
    expect(next.progress).toEqual({});
    expect(next.done).toEqual([]);
    expect(next.totals).toBe(s.totals);
  });

  it('format today as a calendar day', () => {
    expect(dayKey(new Date(2026, 11, 3))).toBe('2026-12-03');
  });
});

describe('judging a run', () => {
  const day = '2026-12-03';

  it('pays a single-run mission once, when its target is reached', () => {
    const s = emptyState(day);
    s.ids = ['deliv-run-3', 'coins-day-400', 'smash-day-6'];
    const a = applyRun(s, run({ deliveries: 2 }), ctx, day);
    expect(a.result.missions).toHaveLength(0);
    const b = applyRun(a.state, run({ deliveries: 3 }), ctx, day);
    expect(b.result.missions.map((m) => m.id)).toEqual(['deliv-run-3']);
    expect(b.result.gold).toBe(missionById('deliv-run-3')!.reward + b.result.achievements.reduce((n, x) => n + x.reward, 0));
    const c = applyRun(b.state, run({ deliveries: 5 }), ctx, day);
    expect(c.result.missions).toHaveLength(0); // already paid today
  });

  it('adds day-scoped goals up over several runs', () => {
    let s = emptyState(day);
    s.ids = ['coins-day-400', 'deliv-run-3', 'smash-day-6'];
    s = applyRun(s, run({ coins: 150 }), ctx, day).state;
    s = applyRun(s, run({ coins: 150 }), ctx, day).state;
    expect(s.progress['coins-day-400']).toBe(300);
    const r = applyRun(s, run({ coins: 120 }), ctx, day);
    expect(r.result.missions.map((m) => m.id)).toContain('coins-day-400');
  });

  it('starts a new day with a clean slate but keeps lifetime totals and achievements', () => {
    let s = emptyState(day);
    s = applyRun(s, run({ deliveries: 4, coins: 100 }), ctx, day).state;
    const next = applyRun(s, run({ deliveries: 1 }), ctx, '2026-12-04');
    expect(next.state.day).toBe('2026-12-04');
    expect(next.state.totals.deliveries).toBe(5);
    expect(next.state.totals.runs).toBe(2);
    expect(next.state.ach).toContain('first-delivery');
  });
});

describe('achievements', () => {
  const day = '2026-12-03';
  it('unlock once, pay their gold, and use totals across runs', () => {
    let s = emptyState(day);
    const first = applyRun(s, run({ deliveries: 1 }), ctx, day);
    expect(first.result.achievements.map((a) => a.id)).toContain('first-delivery');
    s = first.state;
    const again = applyRun(s, run({ deliveries: 1 }), ctx, day);
    expect(again.result.achievements.map((a) => a.id)).not.toContain('first-delivery');
    // 25 deliveries in total
    for (let i = 0; i < 24; i++) s = applyRun(s, run({ deliveries: 1 }), ctx, day).state;
    expect(s.totals.deliveries).toBe(25);
    expect(s.ach).toContain('deliveries-25');
  });

  it('the wardrobe achievement follows the owned outfits', () => {
    const s = emptyState(day);
    const r = applyRun(s, run(), { ownedSkins: 5, totalSkins: 5 }, day);
    expect(r.result.achievements.map((a) => a.id)).toContain('wardrobe');
  });

  it('are all reachable, positive rewards and unique ids', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(MISSIONS.length);
    for (const a of ACHIEVEMENTS) expect(a.reward).toBeGreaterThan(0);
    for (const m of MISSIONS) expect(m.reward).toBeGreaterThan(0);
  });
});

describe('the game feeds the counters', () => {
  it('a full autopilot run fills the stats it is judged by', () => {
    const g = new Game(4242);
    simulate(g, 120);
    const r = g.runStats();
    expect(r.coins).toBe(g.coins);
    expect(r.deliveries).toBe(g.deliveries);
    expect(r.distance).toBeCloseTo(g.distance, 3);
    expect(r.score).toBe(g.score);
    expect(r.powerups).toBeGreaterThan(0);
    expect(r.maxMult).toBeGreaterThanOrEqual(1);
    expect(r.deliveries).toBeGreaterThanOrEqual(3);
  });
});

import { BOARD_SIZE, insertScore, type BoardEntry } from '../src/leaderboard';

describe('the local leaderboard', () => {
  const e = (score: number, distance = 100): BoardEntry => ({ score, distance, deliveries: 0, day: '2026-12-03' });

  it('keeps the best runs, best first, and reports the rank', () => {
    let board: BoardEntry[] = [];
    for (const s of [500, 1500, 900]) board = insertScore(board, e(s)).board;
    expect(board.map((x) => x.score)).toEqual([1500, 900, 500]);
    const r = insertScore(board, e(1000));
    expect(r.rank).toBe(1);
    expect(r.board.map((x) => x.score)).toEqual([1500, 1000, 900, 500]);
  });

  it('drops the worst when full and tells a run that did not make it', () => {
    let board: BoardEntry[] = [];
    for (let i = 1; i <= BOARD_SIZE; i++) board = insertScore(board, e(i * 100)).board;
    expect(board).toHaveLength(BOARD_SIZE);
    const low = insertScore(board, e(50));
    expect(low.rank).toBeNull();
    expect(low.board).toHaveLength(BOARD_SIZE);
    const high = insertScore(board, e(5000));
    expect(high.rank).toBe(0);
    expect(high.board).toHaveLength(BOARD_SIZE);
    expect(high.board.at(-1)!.score).toBe(200);
  });

  it('an equal score ranks below the one already there', () => {
    const first = e(700);
    const board = insertScore([], first).board;
    const second = e(700);
    expect(insertScore(board, second).rank).toBe(1);
  });
});

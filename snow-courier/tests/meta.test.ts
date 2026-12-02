import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanName, cleanSettings, defaultSettings } from '../src/settings';
import { applyDailyRun, dailySeed, DAILY_TIERS, emptyDaily, rollDaily } from '../src/daily';
import { claimStreak, emptyStreak, STREAK_REWARDS, streakStatus } from '../src/streak';
import { rollGift } from '../src/gifts';
import { activeEvent, daysLeft, daysToTarget, eventGoldBonus } from '../src/events';
import { SKINS } from '../src/skins';
import { ACHIEVEMENTS, MISSIONS, applyRun, emptyState, emptyStats, fixTotals } from '../src/missions';
import { RemoteBoard } from '../src/platform/remote';
import { SIM_VERSION } from '../src/core/replay';
import { LANGS, LOCALES, achName, fill, missionText, t, type StrKey } from '../src/i18n';
import { EN } from '../src/i18n/en';

describe('settings', () => {
  it('fills in defaults and repairs anything odd', () => {
    expect(cleanSettings(null)).toEqual(defaultSettings());
    const s = cleanSettings({ music: 'no' as unknown as boolean, quality: 'ultra' as never, name: '  Ayşe ❤ <b>Kurye</b>  ', leftHand: true });
    expect(s.music).toBe(true);
    expect(s.quality).toBe('auto');
    expect(s.leftHand).toBe(true);
    expect(s.name).toBe('Ayşe  bKuryeb');
  });

  it('names are short, plain and printable', () => {
    expect(cleanName('x'.repeat(40))).toHaveLength(14);
    expect(cleanName('a\nb\tc;d')).toBe('abcd');
    expect(cleanName(undefined)).toBe('');
  });
});

describe('the daily challenge', () => {
  it('the seed depends only on the day', () => {
    expect(dailySeed('2026-12-24')).toBe(dailySeed('2026-12-24'));
    expect(dailySeed('2026-12-24')).not.toBe(dailySeed('2026-12-25'));
    expect(dailySeed('2026-12-24')).toBeGreaterThan(0);
  });

  it('rolls over at midnight and pays each medal once', () => {
    let d = rollDaily(emptyDaily('2026-12-01'), '2026-12-02');
    expect(d).toEqual(emptyDaily('2026-12-02'));
    const first = applyDailyRun(d, { score: 900, distance: 700 });
    expect(first.newTiers.map((t2) => t2.id)).toEqual(['bronze']);
    expect(first.gold).toBe(DAILY_TIERS[0].reward);
    expect(first.record).toBe(true);
    d = first.state;
    const second = applyDailyRun(d, { score: 700, distance: 1700 });
    expect(second.newTiers.map((t2) => t2.id)).toEqual(['silver']);
    expect(second.record).toBe(false);
    expect(second.state.best).toBe(900);
    const third = applyDailyRun(second.state, { score: 5000, distance: 4000 });
    expect(third.newTiers.map((t2) => t2.id)).toEqual(['gold']);
    const again = applyDailyRun(third.state, { score: 9000, distance: 9000 });
    expect(again.newTiers).toHaveLength(0);
    expect(again.gold).toBe(0);
    expect(again.state.tries).toBe(4);
  });
});

describe('the daily bonus calendar', () => {
  it('starts at day 1, grows daily to a gift on day 7, and resets after a missed day', () => {
    let s = emptyStreak();
    expect(streakStatus(s, '2026-12-01')).toEqual({ canClaim: true, day: 1 });
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];
    const golds: number[] = [];
    let gifts = 0;
    for (const day of days) {
      const c = claimStreak(s, day)!;
      expect(c).not.toBeNull();
      golds.push(c.gold);
      if (c.gift) gifts++;
      s = c.streak;
      expect(claimStreak(s, day)).toBeNull(); // only once a day
    }
    expect(golds).toEqual([...STREAK_REWARDS, STREAK_REWARDS[0]]);
    expect(gifts).toBe(1);
    // miss a day: back to day 1
    expect(streakStatus(s, '2026-12-10')).toEqual({ canClaim: true, day: 1 });
    expect(claimStreak(s, '2026-12-10')!.streak.count).toBe(1);
    // it works across the New Year too
    expect(streakStatus({ last: '2026-12-31', count: 3 }, '2027-01-01')).toEqual({ canClaim: true, day: 4 });
  });
});

describe('gift boxes', () => {
  it('pay 80 to 420 gold, with a rare jackpot', () => {
    expect(rollGift(() => 0.99)).toEqual({ gold: expect.any(Number), jackpot: false });
    expect(rollGift(() => 0.0)).toEqual({ gold: 1000, jackpot: true });
    let seed = 7;
    const rand = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let jackpots = 0;
    for (let i = 0; i < 2000; i++) {
      const g = rollGift(rand);
      if (g.jackpot) jackpots++;
      else {
        expect(g.gold).toBeGreaterThanOrEqual(80);
        expect(g.gold).toBeLessThanOrEqual(420);
        expect(g.gold % 10).toBe(0);
      }
    }
    expect(jackpots).toBeGreaterThan(40);
    expect(jackpots).toBeLessThan(220);
  });
});

describe('seasonal events', () => {
  const at = (y: number, m: number, d: number): Date => new Date(y, m - 1, d, 12);
  it('Christmas runs from 1 to 25 December and counts the days down', () => {
    expect(activeEvent(at(2026, 11, 30))).toBeNull();
    expect(activeEvent(at(2026, 12, 1))?.id).toBe('christmas');
    expect(activeEvent(at(2026, 12, 25))?.id).toBe('christmas');
    expect(daysToTarget(activeEvent(at(2026, 12, 10))!, at(2026, 12, 10))).toBe(15);
    expect(daysToTarget(activeEvent(at(2026, 12, 25))!, at(2026, 12, 25))).toBe(0);
    expect(daysLeft(activeEvent(at(2026, 12, 25))!, at(2026, 12, 25))).toBe(1);
    expect(daysLeft(activeEvent(at(2026, 12, 1))!, at(2026, 12, 1))).toBe(25);
  });

  it('New Year wraps over the turn of the year', () => {
    expect(activeEvent(at(2026, 12, 26))?.id).toBe('newyear');
    expect(activeEvent(at(2027, 1, 6))?.id).toBe('newyear');
    expect(activeEvent(at(2027, 1, 7))).toBeNull();
    const ny = activeEvent(at(2026, 12, 28))!;
    expect(daysToTarget(ny, at(2026, 12, 28))).toBe(4);
    expect(daysToTarget(ny, at(2027, 1, 1))).toBe(0);
    expect(daysToTarget(ny, at(2027, 1, 3))).toBe(-2);
    expect(daysLeft(ny, at(2026, 12, 28))).toBe(10);
    expect(daysLeft(ny, at(2027, 1, 5))).toBe(2);
  });

  it('pays a gold bonus only while it is on, and every seasonal outfit belongs to an event', () => {
    expect(eventGoldBonus(at(2026, 7, 1))).toBe(0);
    expect(eventGoldBonus(at(2026, 12, 10))).toBeGreaterThan(0);
    for (const s of SKINS.filter((k) => k.event)) expect(['christmas', 'newyear']).toContain(s.event);
    expect(SKINS.filter((k) => k.event).map((k) => k.event).sort()).toEqual(['christmas', 'newyear']);
  });
});

describe('new missions and achievements', () => {
  it('count drones, special orders and mountain jumps, and daily challenges', () => {
    const run = { ...emptyStats(), drones: 3, specials: 4, megas: 2 };
    const res = applyRun(emptyState('2026-12-02'), run, { ownedSkins: 1, totalSkins: 8 }, '2026-12-02', true);
    expect(res.state.totals).toMatchObject({ drones: 3, specials: 4, megas: 2, dailies: 1 });
    for (const id of ['drone-5', 'special-15', 'mega-10', 'daily-7']) expect(ACHIEVEMENTS.map((a) => a.id)).toContain(id);
    for (const metric of ['megas', 'drones', 'specials']) expect(MISSIONS.some((m) => m.metric === metric)).toBe(true);
  });

  it('old saves without the new counters keep working', () => {
    const old = emptyState('2026-12-02');
    const legacy = { ...old, totals: { runs: 3, deliveries: 9, coins: 100, distance: 5000, smashes: 1, nearMisses: 2, tricks: 3, powerups: 4, bestScore: 900, bestMult: 2, bestFlight: 1 } } as unknown as typeof old;
    const fixed = fixTotals(legacy);
    expect(fixed.totals.megas).toBe(0);
    expect(fixed.totals.runs).toBe(3);
    const res = applyRun(legacy, { ...emptyStats(), megas: 1 }, { ownedSkins: 1, totalSkins: 8 }, '2026-12-02');
    expect(Number.isNaN(res.state.totals.megas)).toBe(false);
    expect(res.state.totals.megas).toBe(1);
  });
});

describe('the online board client', () => {
  const log = { v: 1 as const, sim: SIM_VERSION, seed: 5, upgrades: { magnet: 0, turbo: 0, shield: 0, purse: 0 }, companion: null, steps: 10, cmds: [] as [number, number][] };

  it('posts a score to the edge function and reads the public view', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.includes('submit-score')) return new Response(JSON.stringify({ ok: true, rank: 3 }), { status: 200 });
      return new Response(JSON.stringify([{ name: 'A', score: 10, distance: 5 }]), { status: 200 });
    }) as unknown as typeof fetch;
    const board = new RemoteBoard('https://x.supabase.co', 'anon', fake);
    const res = await board.submit({ player: 'p'.repeat(10), name: 'A', mode: 'daily', day: '2026-12-02', score: 10, log });
    expect(res).toEqual({ ok: true, rank: 3 });
    expect(calls[0].url).toBe('https://x.supabase.co/functions/v1/submit-score');
    expect((calls[0].init!.headers as Record<string, string>).apikey).toBe('anon');
    const top = await board.top('daily', '2026-12-02');
    expect(top).toEqual([{ name: 'A', score: 10, distance: 5 }]);
    expect(calls[1].url).toContain('/rest/v1/scores_public?mode=eq.daily&day=eq.2026-12-02');
  });

  it('fails softly when the network or the server does', async () => {
    const down = new RemoteBoard('https://x', 'k', (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch);
    expect(await down.submit({ player: 'p'.repeat(10), name: 'A', mode: 'endless', day: 'all', score: 1, log })).toEqual({ ok: false, error: 'offline' });
    expect(await down.top('endless', 'all')).toBeNull();
    const refused = new RemoteBoard('https://x', 'k', (async () => new Response(JSON.stringify({ error: 'score does not match the replay' }), { status: 422 })) as unknown as typeof fetch);
    expect(await refused.submit({ player: 'p'.repeat(10), name: 'A', mode: 'endless', day: 'all', score: 1, log })).toEqual({ ok: false, error: 'score does not match the replay' });
  });
});

describe('saved profiles', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('an old save gets every new field, and a damaged one is repaired', async () => {
    const store: Record<string, string> = {
      'snowcourier.profile': JSON.stringify({ best: 500, totalCoins: 900, owned: [3], skin: 3, upgrades: { magnet: 99, turbo: 'x' }, companions: ['dog', 'cat'], companion: 'penguin', gifts: -4, settings: { quality: 'weird', haptics: false } }),
    };
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v) } });
    const { loadProfile } = await import('../src/platform/storage');
    const p = loadProfile();
    expect(p.best).toBe(500);
    expect(p.owned).toEqual([0, 3]);
    expect(p.upgrades).toEqual({ magnet: 5, turbo: 0, shield: 0, purse: 0 });
    expect(p.companions).toEqual(['dog']);
    expect(p.companion).toBeNull(); // the penguin was never bought
    expect(p.gifts).toBe(0);
    expect(p.settings.quality).toBe('auto');
    expect(p.settings.haptics).toBe(false);
    expect(p.settings.music).toBe(true);
    expect(p.streak).toEqual({ last: null, count: 0 });
    expect(p.player.length).toBeGreaterThanOrEqual(8);
  });

  it('survives badly damaged saves without throwing or giving anything away', async () => {
    const cases: unknown[] = [
      null,
      'garbage',
      [1, 2],
      { lang: 'klingon', owned: 'nope', streak: { last: 12, count: 3 }, player: 42, totalCoins: 'lots', missions: { ids: 'x' }, board: 'x', daily: 7, settings: 5, upgrades: [], companions: 'x' },
      { streak: { last: '2026-12-01', count: -5 }, totalCoins: NaN, spent: Infinity, gifts: 1e9, skin: 77, owned: [3, 'a', 1.5, -2] },
    ];
    for (const c of cases) {
      vi.resetModules();
      const store: Record<string, string> = { 'snowcourier.profile': JSON.stringify(c) };
      vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v) } });
      const { loadProfile } = await import('../src/platform/storage');
      const p = loadProfile();
      expect(Number.isFinite(p.totalCoins)).toBe(true);
      expect(Number.isFinite(p.spent)).toBe(true);
      expect(p.lang === null || p.lang in LOCALES).toBe(true);
      expect(p.owned[0]).toBe(0);
      expect(p.owned.every((i) => Number.isInteger(i) && i >= 0)).toBe(true);
      expect(p.owned).toContain(p.skin);
      expect(p.streak.count).toBeGreaterThanOrEqual(0);
      expect(typeof p.player).toBe('string');
      expect(p.gifts).toBeLessThanOrEqual(99);
      expect(Array.isArray(p.board)).toBe(true);
      expect(Array.isArray(p.companions)).toBe(true);
      expect(p.settings.quality).toBeDefined();
    }
  });
});

describe('translations', () => {
  const keys = Object.keys(EN.s) as StrKey[];
  const placeholders = (s: string): string => (s.match(/\{\w+\}/g) ?? []).sort().join('');

  it('every language has every string, mission and achievement, with the same {placeholders}', () => {
    expect(LANGS.length).toBeGreaterThanOrEqual(2);
    for (const lang of LANGS) {
      const loc = LOCALES[lang];
      expect(loc.name.length, lang).toBeGreaterThan(1);
      for (const k of keys) {
        expect(typeof loc.s[k], `${lang}.${k}`).toBe('string');
        expect(loc.s[k].length, `${lang}.${k}`).toBeGreaterThan(0);
        expect(placeholders(loc.s[k]), `${lang}.${k}`).toBe(placeholders(EN.s[k]));
      }
      for (const m of MISSIONS) {
        const tpl = loc.mission[m.metric];
        expect(tpl, `${lang} mission ${m.metric}`).toBeDefined();
        expect(tpl.run).toContain('{n}');
        expect(tpl.day).toContain('{n}');
      }
      for (const a of ACHIEVEMENTS) expect(loc.ach[a.id], `${lang} achievement ${a.id}`).toBeTruthy();
      for (let i = 0; i < SKINS.length; i++) expect(loc.s[`skin${i}` as StrKey], `${lang} skin${i}`).toBeTruthy();
    }
  });

  it('helpers fall back to English and fill placeholders', () => {
    expect(fill('Day {n} of {m}', { n: 3, m: 7 })).toBe('Day 3 of 7');
    expect(fill('{x}', {})).toBe('{x}');
    expect(missionText('en', 'coins', 'run', 1500)).toBe('Collect 1 500 gold in one run');
    expect(achName('en', 'nope')).toBe('nope');
    expect(t('en', 'play')).toBe('PLAY');
  });
});

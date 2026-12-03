// Rewarded ads: the player may choose to watch a short ad for a small reward. Nothing ever plays by itself (no interstitials, no banners).
// Each offer has a daily limit, counted by the calendar day. Pure logic: the runtime (src/runtime/ads.ts) shows the ad and calls `grant`
// only after the ad network reported the reward as earned.
import { dateKey } from './daily.js';

/** The offers: what watching pays, how often a day, and when it makes sense to offer it. */
export const AD_OFFERS = [
  { id: 'gold', icon: '💰', name: 'Altın kesesi', perDay: 3, desc: (g) => `+${adGold(g).toLocaleString('tr-TR')} altın` },
  { id: 'gems', icon: '💎', name: 'Elmas', perDay: 2, desc: () => '+3 elmas' },
  { id: 'rush', icon: '⚡', name: 'Hızlı fırın', perDay: 4, desc: () => 'Makinelerde pişen her şey hemen hazır', when: (g) => Object.keys(g.jobs).length > 0, whyNot: 'Şu an makinelerde pişen bir şey yok' },
  { id: 'luck', icon: '🎁', name: 'Ekstra sürpriz kutusu', perDay: 1, desc: () => 'Bugün bir sürpriz kutusu daha aç', when: (g) => !!g.life && !g.life.luckReady(), whyNot: 'Önce bugünün sürpriz kutusunu aç' },
];
/** Gold for one ad: grows with the café, about a minute or two of selling. */
export const adGold = (g) => 100 + 120 * ((g.shop?.stageId ?? 1) - 1) + 15 * (g.progression?.level ?? 1);

export class Ads {
  /** @param {import('./game.js').Game} game */
  constructor(game) {
    this.game = game;
    this.date = null;          // the day `used` counts
    this.used = {};            // offer id -> times watched today
    this.total = 0;            // ads watched (lifetime, for the record)
    game.ads = this;
  }
  today() { return dateKey(this.game.clock()); }
  roll() { if (this.date !== this.today()) { this.date = this.today(); this.used = {}; } }

  /** Every offer with its state: { def, left, ok, reason }. */
  list() {
    this.roll();
    return AD_OFFERS.map((def) => {
      const left = Math.max(0, def.perDay - (this.used[def.id] ?? 0));
      const fits = !def.when || def.when(this.game);
      return { def, left, ok: left > 0 && fits, reason: left <= 0 ? 'Bugünlük bitti, yarın yine gel' : fits ? null : def.whyNot };
    });
  }
  offer(id) { return this.list().find((o) => o.def.id === id) ?? null; }
  available() { return this.list().some((o) => o.ok); }

  /** Pays an offer after its ad was watched to the end. */
  grant(id) {
    const o = this.offer(id);
    if (!o) return { ok: false, message: 'Bilinmeyen ödül.' };
    if (!o.ok) return { ok: false, message: o.reason };
    const g = this.game;
    let out = {};
    if (id === 'gold') out.gold = g.earn(adGold(g), 'ad', 'Reklam ödülü');
    else if (id === 'gems') { g.player.gems = (g.player.gems ?? 0) + 3; out.gems = 3; }
    else if (id === 'rush') { const now = g.clock(); for (const list of Object.values(g.jobs)) for (const j of list) j.startedAt = Math.min(j.startedAt, now - j.duration * 1000); g.tick(); out.rush = true; }
    else if (id === 'luck') { g.life.luckDate = null; out.luck = true; }
    this.used[id] = (this.used[id] ?? 0) + 1;
    this.total += 1;
    g.emit('change', { type: 'ad', id });
    return { ok: true, ...out };
  }

  exportState() { return { date: this.date, used: { ...this.used }, total: this.total }; }
  importState(s) { this.date = s?.date ?? null; this.used = { ...(s?.used ?? {}) }; this.total = s?.total ?? 0; }
}

/** Saved ad counters: a date and small whole numbers; never throws. */
export function validateAds(raw) {
  const ok = (n) => Number.isInteger(n) && n >= 0 && n < 1e7;
  const used = {};
  for (const d of AD_OFFERS) if (ok(raw?.used?.[d.id])) used[d.id] = Math.min(raw.used[d.id], d.perDay);
  return { date: typeof raw?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : null, used, total: ok(raw?.total) ? raw.total : 0 };
}

// Long-term play (src/game/meta.js): the gem shop, the story, recipe mastery, town projects, the 30-day calendar, staff experience,
// seasons, the "what next?" hint, the level cap of 50, saving and the new branch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { Shop } from '../src/game/shop.js';
import { Cafe } from '../src/game/customers.js';
import { Album } from '../src/game/album.js';
import { Life } from '../src/game/life.js';
import { Achievements } from '../src/game/achievements.js';
import { Branch } from '../src/game/branch.js';
import { Progression } from '../src/game/progression.js';
import { Till } from '../src/game/till.js';
import { SaveManager } from '../src/game/save.js';
import { Meta, GEM_SHOP, CHAPTERS, PROJECTS, CALENDAR, MASTERY, STAFF, SEASON_CFG, validateMeta } from '../src/game/meta.js';
import { CAFE, LIFE, LEVELS } from '../src/data/economy.js';

class FakeStorage { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
function make({ level = 10, start = at(2025, 3, 10), rng = () => 0.99 } = {}) {
  const clock = { now: start }, player = { gold: 100000, gems: 0 };
  const game = new Game(player, {}, () => clock.now);
  const prog = new Progression(game), shop = new Shop(game), till = new Till(game);
  const cafe = new Cafe(game, { rng: () => 0.99, config: { ...CAFE, firstSpawnSec: 999, spawnEverySec: [999, 999], eatSec: 0, cleanSec: 0, orderPatienceSec: 500, tables: 4, queueMax: 4 } });
  const album = new Album(game, cafe.looks), life = new Life(game, LIFE, () => 0.99), ach = new Achievements(game), branch = new Branch(game), meta = new Meta(game, rng);
  prog.level = level; prog.rewardedLevel = level;
  cafe.setActive(true); game.tick();
  return { clock, player, game, prog, shop, till, cafe, album, life, ach, branch, meta };
}
const serve = (w, product = 'bread') => { const c = w.cafe.arrive(); w.cafe.seatQueued(); const o = w.cafe.orderOf(c); o.product = product; delete o.extra; delete o.note; w.game.products[product] = Math.max(1, w.game.products[product]); return w.cafe.deliver(o.id); };

test('gem shop: a perk costs gems once and lasts; without gems nothing happens; it cannot be bought twice', () => {
  const w = make();
  assert.equal(w.meta.buy('queue').ok, false);
  w.player.gems = 100;
  const q = w.game.queueMax;
  assert.equal(w.meta.buy('queue').ok, true);
  assert.equal(w.player.gems, 100 - GEM_SHOP.find((d) => d.id === 'queue').gems);
  assert.equal(w.game.queueMax, q + 1);
  assert.equal(w.meta.buy('queue').ok, false);
  assert.equal(w.meta.buy('nope').ok, false);
});

test('gem shop perks: patience, the dish of the day twice, the bigger till', () => {
  const w = make();
  w.player.gems = 1000;
  const c = w.cafe.arrive();
  const before = w.cafe.patienceMult(c);
  w.meta.buy('patience');
  assert.ok(Math.abs(w.cafe.patienceMult(c) - before * 1.15) < 1e-9);
  const rate = w.till.rate();
  w.meta.buy('till');
  assert.equal(w.till.rate(), rate * 1.5);
  w.life.setDish('bread');
  const plain = serve(w, 'bread').bonus.pct;
  w.meta.buy('dish');
  const doubled = serve(w, 'bread').bonus.pct;
  assert.ok(doubled > plain, `${doubled} > ${plain}`);
});

test('gem shop: the extra surprise box opens the box again today, only after today\'s was opened', () => {
  const w = make();
  w.player.gems = 50;
  assert.equal(w.meta.buy('luck').ok, false);          // today's box is still waiting
  w.life.openLuck();
  assert.equal(w.life.luckReady(), false);
  assert.equal(w.meta.buy('luck').ok, true);
  assert.equal(w.life.luckReady(), true);
});

test('gem shop: the invited critic is the next guest, even on a day one already came; Hızlı Fırın finishes the machines', () => {
  const w = make();
  w.player.gems = 50;
  w.meta.buy('critic');
  assert.equal(w.life.rollCritic(), true);
  assert.equal(w.life.rollCritic(), false);
  assert.equal(w.meta.buy('rush').ok, false);           // nothing baking
  assert.equal(w.game.startProduction('bread').ok, true);
  const n = w.game.products.bread;
  assert.equal(w.meta.buy('rush').ok, true);
  assert.equal(w.game.products.bread, n + 1);
});

test('story: a chapter is claimed only when its three goals are done; it pays gold, gems and a letter, then the next one opens', () => {
  const w = make();
  const s = w.meta.story();
  assert.equal(s.chapter.id, 1);
  assert.equal(s.goals.length, 3);
  assert.equal(w.meta.claimChapter().ok, false);
  w.game.stats.soldTotal = 10; w.game.stats.shopBought = 1;
  for (const l of w.album.looks.slice(0, 5)) w.album.record(l, false);
  assert.equal(w.meta.story().complete, true);
  const gold = w.game.gold, letters = w.life.letters.length;
  const r = w.meta.claimChapter();
  assert.equal(r.ok, true);
  assert.equal(w.player.gems, CHAPTERS[0].gems);
  assert.ok(w.game.gold > gold);
  assert.equal(w.life.letters.length, letters + 1);
  assert.equal(w.meta.story().chapter.id, 2);
  assert.equal(w.meta.claimChapter().ok, false);
  w.meta.chapter = CHAPTERS.length + 1;
  assert.equal(w.meta.story().done, true);
});

test('mastery: stars come from units made, each star adds to that product\'s sale only', () => {
  const w = make();
  const plain = w.game.unitEconomics('bread').customer, coffee = w.game.unitEconomics('coffee').customer;
  w.game.stats.produced.bread = MASTERY.stars[1];
  assert.equal(w.meta.stars('bread'), 2);
  assert.deepEqual(w.meta.nextStar('bread'), { need: MASTERY.stars[2], have: MASTERY.stars[1] });
  assert.ok(w.game.unitEconomics('bread').customer >= plain);
  assert.equal(w.game.unitEconomics('bread', 1000).customer, Math.round(1000 * (1 + 2 * MASTERY.share + (w.meta.inSeason('bread') ? SEASON_CFG.share : 0))));
  assert.equal(w.game.unitEconomics('coffee').customer, coffee);
  w.game.stats.produced.bread = 1e6;
  assert.equal(w.meta.stars('bread'), MASTERY.stars.length);
  assert.equal(w.meta.nextStar('bread'), null);
  assert.equal(w.meta.bestMastery(), MASTERY.stars.length);
});

test('town projects: donations add up over time, keep a gold reserve and finish into a lasting bonus', () => {
  const w = make();
  const p = PROJECTS[0];
  w.game.player.gold = 300;
  for (const k of Object.keys(p.need)) if (k !== 'gold') w.game.products[k] = 0;
  assert.equal(w.meta.donate(p.id).ok, false);           // nothing to give
  w.game.player.gold = p.need.gold / 2 + 300;
  w.game.products.bread = 10;
  assert.equal(w.meta.donate(p.id).ok, true);
  assert.equal(w.game.gold, 300);
  assert.equal(w.game.products.bread, 0);
  const half = w.meta.project(p.id);
  assert.equal(half.done, false);
  assert.ok(half.frac > 0 && half.frac < 1);
  assert.equal(w.meta.bonus('sale'), 0);
  w.game.player.gold = 1e6;
  for (const k of Object.keys(p.need)) if (k !== 'gold') w.game.products[k] = 1000;
  const r = w.meta.donate(p.id);
  assert.equal(r.done, true);
  assert.equal(w.meta.project(p.id).done, true);
  assert.equal(w.meta.projectsDone(), 1);
  assert.equal(w.meta.bonus('sale'), p.bonus.sale);
  assert.equal(w.meta.donate(p.id).ok, false);
});

test('calendar: one mark a day, big rewards on days 7/14/21/30, then a new round', () => {
  const w = make();
  let gems = 0;
  for (let d = 1; d <= CALENDAR.days; d++) {
    const r = w.meta.claimCalendar();
    assert.equal(r.ok, true); assert.equal(r.day, d);
    assert.equal(w.meta.claimCalendar().ok, false);      // once a day
    gems += r.gems;
    if (CALENDAR.big[d]) assert.equal(r.gems, CALENDAR.big[d].gems);
    w.clock.now += 24 * 3600_000;
  }
  assert.equal(gems, Object.values(CALENDAR.big).reduce((s, b) => s + b.gems, 0));
  assert.equal(w.meta.claimCalendar().day, 1);
});

test('staff: the waiter learns from sales and walks faster, the baker from machines and sometimes makes a piece more', () => {
  const w = make({ rng: () => 0 });
  assert.equal(w.meta.staffLevel('waiter'), 1);
  assert.equal(w.meta.waiterSpeed(), 1);
  serve(w);
  assert.equal(w.meta.staff.waiter, 1);
  w.meta.staff.waiter = STAFF.xp[2];
  assert.equal(w.meta.staffLevel('waiter'), 4);
  assert.ok(w.meta.waiterSpeed() > 1);
  w.meta.staff.waiter = 1e9;
  assert.equal(w.meta.staffLevel('waiter'), STAFF.xp.length + 1);
  assert.equal(w.meta.staffNext('waiter'), null);
  const n = w.game.products.bread;
  w.game.startProduction('bread'); w.clock.now += 3600_000; w.game.tick();
  assert.equal(w.game.products.bread, n + 1);            // level 1: no extra yet
  assert.equal(w.meta.staff.chef, 1);
  w.meta.staff.chef = STAFF.xp[STAFF.xp.length - 1];
  w.game.startProduction('bread'); w.clock.now += 3600_000; w.game.tick();
  assert.equal(w.game.products.bread, n + 3);            // rng 0: the experienced baker makes one more
});

test('seasons: by month; their products are ordered more and pay more; selling enough wins the badge once', () => {
  const w = make({ start: at(2025, 12, 5) });
  assert.equal(w.meta.currentSeason().id, 'kis');
  assert.equal(w.meta.currentSeason().key, 'kis-2025');
  w.clock.now = at(2026, 1, 20);
  assert.equal(w.meta.currentSeason().key, 'kis-2025');  // the same winter
  w.clock.now = at(2026, 4, 1);
  assert.equal(w.meta.currentSeason().id, 'bahar');
  w.clock.now = at(2026, 1, 20);
  assert.equal(w.meta.inSeason('coffee'), true);
  assert.equal(w.meta.claimSeason().ok, false);
  const s0 = w.meta.seasonState();
  assert.equal(s0.progress, 0);
  w.game.stats.sold.coffee = (w.game.stats.sold.coffee ?? 0) + SEASON_CFG.target;
  assert.equal(w.meta.seasonState().complete, true);
  const gems = w.player.gems;
  assert.equal(w.meta.claimSeason().ok, true);
  assert.equal(w.player.gems, gems + SEASON_CFG.gems);
  assert.equal(w.meta.claimSeason().ok, false);
  w.clock.now = at(2026, 4, 1);
  assert.equal(w.meta.seasonState().progress, 0);       // a new season starts from zero
});

test('the hint names the most useful next step', () => {
  const w = make();
  assert.match(w.meta.hint().text, /takvim/i);
  w.meta.claimCalendar();
  assert.match(w.meta.hint().text, /sürpriz/i);
  w.life.openLuck();
  assert.ok(w.meta.hint());
});

test('level cap 50: levels past 30 are slower and every fifth one also gives gems', () => {
  const w = make();
  assert.equal(LEVELS.maxLevel, 50);
  assert.equal(w.prog.rewardFor(35).gems, 5);
  assert.equal(w.prog.rewardFor(30).gems, undefined);
  assert.equal(w.prog.rewardFor(33).gems, undefined);
  assert.ok(w.prog.xpToNext(30) > 2 * w.prog.xpToNext(29));
  w.prog.level = 34; w.prog.rewardedLevel = 34; w.prog.xp = 0;
  const gems = w.player.gems;
  w.prog.gain(w.prog.xpToNext(34));
  assert.equal(w.prog.level, 35);
  assert.equal(w.player.gems, gems + 5);
});

test('saving keeps everything; a broken save is cleaned; a new branch keeps the long-term progress', () => {
  const st = new FakeStorage();
  const a = make();
  new SaveManager(a.game, st).load();
  a.player.gems = 200; a.meta.buy('queue'); a.meta.claimCalendar(); a.meta.staff.waiter = 77; a.meta.chapter = 4; a.meta.projects.fountain = { gold: 500 }; a.meta.badges.add('kis-2024');
  a.game.emit('change', { type: 'x' });
  new SaveManager(a.game, st).save();
  const b = make();
  assert.equal(new SaveManager(b.game, st).load().status, 'loaded');
  assert.deepEqual(b.meta.exportState(), a.meta.exportState());
  const bad = validateMeta({ perks: ['queue', 'luck', 'x'], chapter: -3, projects: { fountain: { gold: -5, bread: 1e20 }, nope: {} }, calendar: { day: 99, last: 'x' }, staff: { waiter: 'a' }, badges: [1, 'kis-2024'] });
  assert.deepEqual(bad, { perks: ['queue'], chapter: 1, projects: { fountain: {} }, calendar: { day: 0, last: null }, staff: { waiter: 0, chef: 0 }, badges: ['kis-2024'], season: { key: null, base: 0 } });
  assert.equal(validateMeta(null), null);
  const next = a.branch.nextState();
  assert.deepEqual(next.meta, a.meta.exportState());
});

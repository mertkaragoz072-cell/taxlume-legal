// "Market'i Kurtar" (src/game/rescue.js): Fındık Nine's four steps open the Market; no step can become a dead end; saving keeps them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { Progression } from '../src/game/progression.js';
import { Town } from '../src/game/town.js';
import { Life } from '../src/game/life.js';
import { Rescue, RESCUE_GIFT, validateRescue } from '../src/game/rescue.js';
import { SaveManager } from '../src/game/save.js';
import { LIFE } from '../src/data/economy.js';

class FakeStorage { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
function make() {
  const player = { gold: 0, gems: 0 }, game = new Game(player, {}, () => 1_700_000_000_000);
  new Progression(game); const town = new Town(game); const life = new Life(game, LIFE, () => 0.99); const rescue = new Rescue(game);
  return { game, player, town, life, rescue };
}

test('the rescue goes step by step: letter, 5 guests, a loaf for Nine, the carpenter; then the Market opens with her gift', () => {
  const { game, player, town, life, rescue } = make();
  assert.equal(rescue.state().current.def.id, 'letter');
  assert.equal(town.open('market').reason, 'quest');
  assert.equal(rescue.giveBread().ok, false);                  // not yet
  rescue.readLetter();
  assert.equal(rescue.state().current.def.id, 'serve');
  game.stats.served = 3;
  assert.equal(rescue.state().current.have, 3);
  game.stats.served = 5;
  assert.equal(rescue.state().current.def.id, 'bread');
  game.products.bread = 0;
  assert.equal(rescue.breadStatus(), 'bake');                   // there is flour: bake one
  game.products.bread = 2;
  assert.equal(rescue.giveBread().ok, true);
  assert.equal(game.products.bread, 1);
  assert.equal(rescue.state().current.def.id, 'pay');
  assert.equal(rescue.pay().ok, false);                          // no gold yet
  player.gold = 150;
  const flour = game.ingredients.flour, letters = life.letters.length;
  let ev = null; game.on('rescue', (e) => { ev = e; });
  const r = rescue.pay();
  assert.equal(r.ok, true);
  assert.equal(town.isOpen('market'), true);
  assert.equal(player.gold, 50);
  assert.equal(game.ingredients.flour, flour + RESCUE_GIFT.ingredients.flour);
  assert.equal(player.gems, RESCUE_GIFT.gems);
  assert.equal(life.letters.length, letters + 1);
  assert.ok(ev && rescue.state().done && rescue.state().current === null);
  assert.equal(rescue.pay().ok, false);
});

test('no dead end: with no bread and nothing to bake it with, Nine sends flour', () => {
  const { game, rescue } = make();
  rescue.readLetter(); game.stats.served = 5;
  game.products.bread = 0; game.ingredients.flour = 0;
  assert.equal(rescue.breadStatus(), 'stuck');
  const r = rescue.giveBread();
  assert.equal(r.ok, false); assert.ok(r.flour > 0);
  assert.equal(rescue.breadStatus(), 'bake');
});

test('saving keeps the steps; a broken save is cleaned; an open Market means the story is done', () => {
  const st = new FakeStorage();
  const a = make(); new SaveManager(a.game, st).load();
  a.rescue.readLetter(); a.rescue.shown = true;
  new SaveManager(a.game, st).save();
  const b = make(); assert.equal(new SaveManager(b.game, st).load().status, 'loaded');
  assert.deepEqual(b.rescue.exportState(), { read: true, gave: false, shown: true, tour: a.rescue.tour });
  assert.deepEqual(validateRescue({ read: 'yes', gave: 1 }), { read: false, gave: false, shown: false });
  const c = make(); c.town.opened.add('market');
  assert.equal(c.rescue.state().done, true);
  assert.ok(c.rescue.state().steps.every((s) => s.done));
});

test("Nine's walk-through: the café waits, the first guest orders a coffee and waits; reading beats need Devam, doing beats move on; skip ends it", async () => {
  const { TOUR_DONE } = await import('../src/game/rescue.js');
  const { Cafe } = await import('../src/game/customers.js');
  const { CAFE } = await import('../src/data/economy.js');
  const clock = { now: 1_700_000_000_000 }, player = { gold: 0, gems: 0 }, game = new Game(player, {}, () => clock.now);
  new Progression(game); const town = new Town(game); new Life(game, LIFE, () => 0.99); const rescue = new Rescue(game);
  const cafe = new Cafe(game, { rng: () => 0.5 });
  cafe.setActive(true); game.tick();
  const run = (sec) => { for (let i = 0; i < sec; i++) { clock.now += 1000; game.tick(); } };
  assert.equal(rescue.beat().id, 'welcome');
  run(60);
  assert.equal(cafe.customers.length, 0, 'nobody comes before Nine is done talking');
  rescue.next();
  assert.equal(rescue.beat().id, 'guest');
  run(2);
  assert.equal(cafe.customers.length, 1);
  const guest = cafe.customers[0];
  assert.equal(guest.look, 'oldman');
  assert.equal(cafe.orderOf(guest).product, 'coffee');
  game.emit('change', { type: 'x' });
  assert.equal(rescue.beat().id, 'order');
  run(CAFE.orderPatienceSec + 60);
  assert.equal(cafe.customers.length, 1, 'the first guest waits as long as the lesson takes');
  rescue.next();
  assert.equal(rescue.beat().id, 'coffee');
  assert.equal(game.startProduction('coffee').ok, true);
  game.emit('change', { type: 'x' });
  assert.equal(rescue.beat().id, 'brew');
  run(4);                                                         // the lesson's coffee is ready in a few seconds
  assert.ok(game.products.coffee > 0 || game.stats.soldTotal > 0);
  game.emit('change', { type: 'x' });
  if (rescue.beat().id === 'serve1') cafe.deliver(cafe.orderOf(guest).id);
  game.emit('change', { type: 'x' });
  assert.equal(rescue.beat().id, 'paid');
  assert.equal(rescue.guestGate(), null, 'after the first sale the café runs normally');
  rescue.next();
  assert.equal(rescue.beat().id, 'oven');
  assert.equal(rescue.next(), false);
  game.startProduction('bread'); game.emit('change', { type: 'x' });
  assert.equal(rescue.beat().id, 'showcase');
  rescue.next(); rescue.next();                                   // showcase, counter
  assert.equal(rescue.beat().id, 'pamuk');
  rescue.next();
  assert.equal(rescue.beat().id, 'square');
  rescue.readLetter();
  game.stats.served = 5; game.products.bread = 1; game.emit('change', { type: 'x' });
  rescue.giveBread(); player.gold = 200; rescue.pay();
  assert.equal(rescue.beat().id, 'opened');
  rescue.next(); rescue.next();
  assert.equal(rescue.touring, false);
  assert.equal(rescue.tour, TOUR_DONE);
  const b = make(); b.rescue.skipTour(); assert.equal(b.rescue.touring, false); assert.equal(b.rescue.guestGate(), null);
  const c = make(); c.town.opened.add('market'); c.rescue.importState({ read: true, gave: true, shown: true }); assert.equal(c.rescue.touring, false);
});

test('replaying the walk-through: the reading beats come again, the café is not held back, a player who already did everything walks through the doing beats', () => {
  const { game, town, rescue } = make();
  town.opened.add('market'); game.stats.soldTotal = 50; game.stats.served = 50; rescue.read = true; rescue.gave = true; rescue.skipTour();
  rescue.replayTour();
  assert.equal(rescue.beat().id, 'welcome');
  rescue.next();
  assert.equal(rescue.guestGate(), null, 'guests keep coming in a replay');
  let guard = 0; while (rescue.touring && guard++ < 40) rescue.next(true);
  assert.equal(rescue.touring, false);
  assert.equal(town.isOpen('market'), true);
});

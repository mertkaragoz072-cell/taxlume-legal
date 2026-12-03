// Rewarded ads (src/game/ads.js): paid only after an ad, daily limits, offers that make no sense now are not offered, saves keep the counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { Progression } from '../src/game/progression.js';
import { Life } from '../src/game/life.js';
import { Ads, AD_OFFERS, adGold, validateAds } from '../src/game/ads.js';
import { LIFE } from '../src/data/economy.js';

function make() {
  const clock = { now: new Date(2026, 11, 3, 12).getTime() }, player = { gold: 0, gems: 0 }, game = new Game(player, {}, () => clock.now);
  new Progression(game); new Life(game, LIFE, () => 0.5); const ads = new Ads(game);
  return { clock, player, game, ads };
}

test('rewarded ads pay their reward and count against a daily limit that resets the next day', () => {
  const { clock, player, game, ads } = make();
  const per = AD_OFFERS.find((d) => d.id === 'gold').perDay;
  for (let i = 0; i < per; i++) assert.equal(ads.grant('gold').ok, true);
  assert.equal(player.gold, per * adGold(game));
  assert.equal(ads.grant('gold').ok, false);
  assert.equal(ads.grant('gems').ok, true); assert.equal(player.gems, 3);
  clock.now += 24 * 3600_000;
  assert.equal(ads.offer('gold').left, per);
  assert.equal(ads.grant('gold').ok, true);
});

test('offers that make no sense now are not offered: rush needs something baking, the extra box needs today\'s box opened', () => {
  const { game, ads } = make();
  assert.equal(ads.offer('rush').ok, false);
  game.startProduction('bread');
  assert.equal(ads.offer('rush').ok, true);
  const n = game.products.bread;
  assert.equal(ads.grant('rush').ok, true);
  assert.equal(game.products.bread, n + 1);
  assert.equal(ads.offer('luck').ok, false);
  game.life.openLuck();
  assert.equal(game.life.luckReady(), false);
  assert.equal(ads.grant('luck').ok, true);
  assert.equal(game.life.luckReady(), true);
  assert.deepEqual(validateAds({ date: 'x', used: { gold: -1, gems: 99 }, total: 'a' }), { date: null, used: { gems: 2 }, total: 0 });
});

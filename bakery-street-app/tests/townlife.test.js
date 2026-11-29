// The living town (src/game/townlife.js): vitality grows from what the player does, stages are celebrated once, the townsfolk talk
// about the town as it is, and the gazette is the same all day and changes with the day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { Progression } from '../src/game/progression.js';
import { Town } from '../src/game/town.js';
import { Life } from '../src/game/life.js';
import { Meta } from '../src/game/meta.js';
import { TownLife, VITALITY, validateTownLife } from '../src/game/townlife.js';
import { LIFE } from '../src/data/economy.js';

function make() {
  const clock = { now: new Date(2026, 3, 10, 12).getTime() }, player = { gold: 0, gems: 0 }, game = new Game(player, {}, () => clock.now);
  new Progression(game); const town = new Town(game); new Life(game, LIFE, () => 0.99); const meta = new Meta(game); const tl = new TownLife(game);
  return { clock, game, town, meta, tl };
}

test('vitality grows with the town: guests, a reopened Market, repaired corners; each new stage is celebrated once, then stars without end', () => {
  const { game, town, meta, tl } = make();
  assert.equal(tl.state().stage.name, VITALITY[0].name);
  assert.equal(tl.walkers(), VITALITY[0].walkers);
  game.emit('change', { type: 'x' });                    // the first check only remembers
  const grown = []; game.on('townGrow', (e) => grown.push(e));
  const p0 = tl.points();
  game.stats.served = 120; town.opened.add('market');
  assert.ok(tl.points() > p0);
  game.emit('change', { type: 'x' });
  assert.equal(grown.length, 1);
  assert.equal(grown[0].stage.name, VITALITY[1].name);
  game.emit('change', { type: 'x' });
  assert.equal(grown.length, 1, 'once');
  meta.projects.fountain = { done: true };
  assert.ok(tl.points() >= p0 + 60);
  game.stats.served = 1e6;
  const s = tl.state();
  assert.equal(s.next, null); assert.ok(s.stars > 10);
  assert.equal(tl.walkers(), VITALITY[VITALITY.length - 1].walkers);
});

test('the townsfolk speak about the town as it is; the gazette is fixed for a day and changes with the next', () => {
  const { clock, game, town, meta, tl } = make();
  assert.match(tl.talk('grandma', 0).text, /Kepenk/);
  town.opened.add('market');
  assert.doesNotMatch(tl.talk('grandma', 0).text, /Kepenk/);
  assert.match(tl.talk('boy_backpack', 0).text, /karanlık/);
  meta.projects.lamps = { done: true };
  assert.match(tl.talk('boy_backpack', 0).text, /Lambalar/);
  assert.equal(tl.talk('grandma', 0).name, 'Fındık Nine');
  const a = tl.news(), b = tl.news();
  assert.deepEqual(a, b);
  assert.ok(a.items.length >= 2 && a.items[0].title === tl.state().stage.name);
  clock.now += 24 * 3600_000;
  assert.notEqual(tl.news().date, a.date);
  assert.deepEqual(validateTownLife({ seenStage: -2 }), { seenStage: null });
});

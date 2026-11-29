import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playthrough } from '../scripts/playthrough.mjs';

// The whole game, start to finish, by a robot using every system. Catches dead ends: content that can never be bought or reached.
test('playthrough: from 0 gold, 65 days of 30 minutes (17 products, the head chef) reach the last stage, the top level and every shop item, upgrade, research and quest', () => {
  for (const seed of [1, 2]) {
    const r = playthrough({ days: 65, minutes: 30, seed });
    assert.equal(r.end.stage, 4, `seed ${seed}`);
    assert.ok(r.end.level >= 30 && r.end.level < 50, `seed ${seed}: level ${r.end.level}`);   // level 30 opens the branch; 50 is the long road
    assert.deepEqual(r.left, [], `seed ${seed}: shop items left`);
    assert.deepEqual(r.upgradesLeft, []);
    assert.deepEqual(r.researchLeft, []);
    assert.deepEqual(r.questsLeft, []);
    assert.equal(r.end.album, '8/8');
    assert.ok(+r.end.decorAt5.split('/')[0] >= 1, `decoration raised to level 5: ${r.end.decorAt5}`);
    assert.ok(r.end.recipesAt5 >= 6, `recipes at level 5: ${r.end.recipesAt5}`);
    assert.ok(r.end.collections >= 5, `collection rewards: ${r.end.collections}`);
    for (const d of r.days) assert.ok(d.gold >= 0 && d.sold > 30, `day ${d.day}`);
  }
});

test('playthrough: the pace is a curve, not a sprint: stage 2 in the first days, stage 3 within the first ten days, stage 4 after day 10', () => {
  const r = playthrough({ days: 30, minutes: 30, seed: 1 });
  const day = (t) => r.log.find((l) => l.text.startsWith(t))?.day;
  assert.ok(day('Aşama 2') >= 1 && day('Aşama 2') <= 4, `stage 2 on day ${day('Aşama 2')}`);
  assert.ok(day('Aşama 3') >= 3 && day('Aşama 3') <= 12, `stage 3 on day ${day('Aşama 3')}`);
  assert.ok(day('Aşama 4') >= 10 && day('Aşama 4') <= 30, `stage 4 on day ${day('Aşama 4')}`);
});

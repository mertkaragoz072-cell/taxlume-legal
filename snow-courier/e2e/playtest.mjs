// End-to-end playtest in a real (software-GL) Chromium with emulated touch.
//   node e2e/playtest.mjs [baseUrl]
// Starts the game with real taps and swipes, checks every mechanic, then exits non-zero on any failure.
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';

// Runs at quality 1 (shadows + the light camera): the mechanics do not need the full bloom pipeline, which is slow in software GL.
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/playtest';
mkdirSync(out, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(e.message));
const cdp = await context.newCDPSession(page);

await page.goto(`${base}?q=1&adms=700`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
const S = () => page.evaluate(() => {
  const a = window.app, g = a.game;
  return { phase: a.phase, state: g.state, lane: g.p.lane, x: +g.p.x.toFixed(2), y: +g.p.y.toFixed(2), grounded: g.p.grounded, duckT: +g.p.duckT.toFixed(2), speed: +g.speed.toFixed(1), dist: Math.round(g.distance), coins: g.coins, deliveries: g.deliveries, bonus: g.bonus, hasOrder: !!g.order, turbo: g.power.turbo > 0, score: g.score, calls: a.stats.drawCalls, tris: a.stats.triangles };
});
const advance = (s) => page.evaluate((s) => window.app.advance(s), s);

// --- real touch gestures through CDP ---------------------------------------------------------
async function swipe(dx, dy, startX = 195, startY = 520) {
  const pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(startX, startY) });
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(startX + (dx * i) / steps, startY + (dy * i) / steps) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const tapSelector = async (sel) => {
  const box = await page.locator(sel).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};

// 1. Menu ---------------------------------------------------------------------------------------
let s = await S();
check('loads into the menu', s.phase === 'menu', s.phase);
check('menu shows the PLAY button', await page.locator('#btnPlay').isVisible());
await page.screenshot({ path: `${out}/01-menu.png` });

await page.evaluate(() => { window.app.profile.tutorial = true; }); // the guided run has its own section below

// 2. Tap PLAY -----------------------------------------------------------------------------------
await tapSelector('#btnPlay');
await advance(0.6);
s = await S();
check('tapping PLAY starts a run', s.phase === 'playing' && s.state === 'playing', s.phase);
check('the HUD is visible', await page.locator('#hud').isVisible());
check('rider moves forward continuously', s.dist > 0 && s.speed > 5, `dist ${s.dist} speed ${s.speed}`);

// Clear the road so mechanics are tested in isolation.
await page.evaluate(() => { const g = window.app.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; });

// 3. Swipes: lanes ------------------------------------------------------------------------------
await swipe(-110, 0);
await advance(0.4);
s = await S();
check('swipe left moves to the left lane', s.lane === 0 && Math.abs(s.x + 3) < 0.15, `lane ${s.lane} x ${s.x}`);
await swipe(110, 0);
await advance(0.1);
await swipe(110, 0);
await advance(0.4);
s = await S();
check('two swipes right reach the right lane', s.lane === 2 && Math.abs(s.x - 3) < 0.15, `lane ${s.lane} x ${s.x}`);
await swipe(120, 0); // already at the edge
s = await S();
check('cannot leave the 3-lane road', s.lane === 2);
await swipe(-240, 0); // one very long drag is still ONE swipe: it must not skip a lane
await advance(0.4);
s = await S();
check('a long drag changes exactly one lane', s.lane === 1, `lane ${s.lane}`);
await swipe(-60, 0, 250, 520); // an ordinary flick
await advance(0.4);
s = await S();
check('an ordinary 60 px flick changes exactly one lane', s.lane === 0, `lane ${s.lane}`);
await swipe(110, 0);
await advance(0.4);

// 4. Jump & duck --------------------------------------------------------------------------------
await swipe(0, -110);
await advance(0.2);
s = await S();
check('swipe up jumps', s.y > 1 && !s.grounded, `y ${s.y}`);
await page.screenshot({ path: `${out}/02-jump.png` });
await advance(0.8);
s = await S();
check('the rider lands again', s.grounded && s.y === 0, `y ${s.y}`);
await swipe(0, 110);
await advance(0.05);
s = await S();
check('swipe down ducks', s.duckT > 0, `duckT ${s.duckT}`);
await page.screenshot({ path: `${out}/03-duck.png` });
await advance(1);

// 5. Hand-built obstacles through the real game rules ---------------------------------------------
/** Advances in small steps until the next obstacle's front edge is `lead` seconds of travel away. */
const advanceUntilLead = (lead) =>
  page.evaluate((lead) => {
    const a = window.app, g = a.game;
    for (let i = 0; i < 600; i++) {
      const o = g.obstacles[0];
      const gap = o.s - (o.kind === 'arch' ? 0.6 : o.kind === 'barrier' ? 0.45 : 2) - (g.p.s + 0.85);
      if (gap <= lead * g.speed) return true;
      a.advance(1 / 60, 1 / 60);
    }
    return false;
  }, lead);

const place = (list) => page.evaluate((list) => {
  const a = window.app, g = a.game;
  g.obstacles = list.map((o, i) => ({ id: 880000 + i + Math.floor(Math.random() * 1e5), variant: 0, ...o }));
  g.pickups = [];
}, list);

await page.evaluate(() => { const g = window.app.game; g.p.lane = 1; g.p.x = 0; });
let ps = (await S()).dist;
const sNow = () => page.evaluate(() => window.app.game.p.s);
let pos = await sNow();
await place([{ kind: 'barrier', lane: 1, x: 0, s: pos + 40 }]);
await advanceUntilLead(0.3);
await swipe(0, -110); // jump over it, 0.3s before contact
await advance(2.2);
s = await S();
check('jumping clears a low barrier', s.state === 'playing', s.state);

pos = await sNow();
await place([{ kind: 'arch', lane: 1, x: 0, s: pos + 40 }]);
await advanceUntilLead(0.17);
await swipe(0, 110);
await advance(2);
s = await S();
check('ducking passes under the festive arch', s.state === 'playing', s.state);

pos = await sNow();
await place([{ kind: 'ramp', lane: 1, x: 0, s: pos + 20 }, { kind: 'sedan', lane: 1, x: 0, s: pos + 20 + 3.75 + 2.2 + 2.3 }]);
let peak = 0;
for (let i = 0; i < 12; i++) {
  await advance(0.25);
  peak = Math.max(peak, (await S()).y);
}
s = await S();
check('a ramp launches the rider over a car', s.state === 'playing' && peak > 3, `peak ${peak.toFixed(1)}m`);

// 5b. The delivery loop: take an order at a shop, carry it, hand it to the customer ------------------
pos = await sNow();
await page.evaluate((s) => {
  const g = window.app.game;
  g.obstacles = [];
  g.stops = [{ id: 990001, kind: 'shop', s, lane: 2, side: 1, item: 3, done: false }];
}, pos + 70);
await swipe(110, 0); // lane 1 → 2, onto the pick-up pad
await advance(0.3);
check('the shop is announced in the goal chip', (await page.locator('#orderText').textContent()).length > 0 && !(await page.locator('#order.carrying').count()));
await advance(4.5);
s = await S();
check('riding through the pad takes the order', s.hasOrder, `order ${s.hasOrder}`);
check('the HUD shows the carried order', (await page.locator('#order.carrying').count()) === 1 && /\d/.test(await page.locator('#orderDist').textContent()), await page.locator('#order').innerText());
await page.screenshot({ path: `${out}/03b-order-taken.png` });
await advance(30);
s = await S();
check('reaching the customer delivers it for a bonus', s.deliveries === 1 && s.bonus > 0 && !s.hasOrder, `deliveries ${s.deliveries}, bonus ${s.bonus}`);
check('the bonus counts in the score', s.score >= s.dist + s.bonus, `score ${s.score}`);

// 5c. Power-up: a shield picked up on the road saves one crash ------------------------------------------
await page.evaluate(() => { const g = window.app.game; g.p.lane = 1; g.p.x = 0; g.stops = []; });
pos = await sNow();
await page.evaluate((s) => {
  const g = window.app.game;
  g.obstacles = [{ id: 880101, kind: 'sedan', lane: 1, x: 0, s: s + 60, variant: 2 }];
  g.pickups = [{ id: 880102, x: 0, y: 1.15, s: s + 22, taken: false, power: 'shield' }];
}, pos);
await advance(1.6);
check('riding into a power-up activates it (HUD pill lit)', (await S()).state === 'playing' && (await page.locator('#powers .power.on').count()) === 1);
await page.screenshot({ path: `${out}/03c-shield.png` });
await advance(3.5);
s = await S();
check('the shield absorbs one crash', s.state === 'playing' && (await page.evaluate(() => window.app.game.power.shield)) === 0, s.state);

// 5d. Ramp trick with a real swipe -------------------------------------------------------------------------
await page.evaluate(() => { const g = window.app.game; g.p.lane = 1; g.p.x = 0; g.obstacles = []; g.pickups = []; g.invuln = 0; });
pos = await sNow();
await page.evaluate((s) => { window.app.game.obstacles = [{ id: 880201, kind: 'ramp', lane: 1, x: 0, s: s + 30, variant: 0 }]; }, pos);
await page.evaluate(() => { const a = window.app; a.manual = true; for (let i = 0; i < 60 * 8 && !(a.game.p.y > 3); i++) a.tick(1 / 60, false); a.tick(1 / 60, true); });
const lane0 = (await S()).lane;
await swipe(-110, 0);
await advance(0.1);
const air = await page.evaluate(() => ({ tricks: window.app.game.tricks, lane: window.app.game.p.lane }));
check('a sideways swipe in a ramp flight is a trick, not a lane change', air.tricks === 1 && air.lane === lane0, JSON.stringify(air));
await page.screenshot({ path: `${out}/03d-trick.png` });
const pts0 = await page.evaluate(() => window.app.game.points);
await advance(1.5);
check('landing the trick pays points', (await page.evaluate(() => window.app.game.points)) >= pts0 + 60);

await page.evaluate(() => { const g = window.app.game; g.p.lane = 1; g.p.x = 0; });
pos = await sNow();
await place([{ kind: 'sedan', lane: 1, x: 0, s: pos + 18 }]);
await advance(2);
s = await S();
check('driving into a car ends the run', s.state === 'dead' && s.phase === 'dead', s.state);
await page.screenshot({ path: `${out}/04-crash.png` });

// 6. Game over panel --------------------------------------------------------------------------------
await advance(3);
await page.waitForSelector('#revive', { state: 'visible', timeout: 5000 });
check('after a crash the second-chance offer appears', await page.locator('#revive').isVisible());
await tapSelector('#btnNoRevive');
await page.waitForSelector('#over', { state: 'visible', timeout: 5000 });
check('declining it shows the game-over panel', await page.locator('#over').isVisible());
await page.waitForTimeout(450); // let the CSS pop-in finish
await page.screenshot({ path: `${out}/05-gameover.png` });
const best = await page.evaluate(() => JSON.parse(localStorage.getItem('snowcourier.profile') || '{}').best ?? 0);
check('best score is persisted', best > 0, `best ${best}`);
check('game over lists the deliveries', (await page.locator('#oDeliv').textContent()) === '1');

// 7. Retry -------------------------------------------------------------------------------------------
await tapSelector('#btnRetry');
await advance(0.5);
s = await S();
check('TRY AGAIN starts a fresh run', s.phase === 'playing' && s.coins === 0 && s.dist < 20, `dist ${s.dist}`);

// 8. Pause / resume -----------------------------------------------------------------------------------
await tapSelector('#btnPause');
await advance(0.2);
const d1 = (await S()).dist;
await advance(1);
const d2 = (await S()).dist;
check('pause freezes the game', (await S()).phase === 'paused' && d1 === d2 && (await page.locator('#pause').isVisible()), `${d1} → ${d2}`);
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/06-pause.png` });
await tapSelector('#btnResume');
await advance(0.5);
check('resume continues the run', (await S()).phase === 'playing' && (await S()).dist > d2);

// 8b. Second chance for a (test) ad, double gold, leaderboard ---------------------------------------------------------
await page.evaluate(() => { const a = window.app; a.startRun(); a.ui.hideHint(); const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.p.s += 220; });
await advance(0.5);
pos = await sNow();
await place([{ kind: 'sedan', lane: 1, x: 0, s: pos + 16 }]);
await advance(3);
await page.waitForSelector('#revive', { state: 'visible', timeout: 5000 });
await tapSelector('#btnRevive');
await page.waitForSelector('#adOverlay.show', { timeout: 5000 });
check('accepting the offer plays the (test) ad', await page.locator('#adOverlay.show').count() === 1);
await page.waitForSelector('#btnAdClaim', { state: 'visible', timeout: 6000 });
const distBefore = await page.evaluate(() => window.app.game.distance);
await tapSelector('#btnAdClaim');
await advance(0.3);
s = await S();
const inv = await page.evaluate(() => window.app.game.invuln);
check('watching the ad puts the rider back on the road, protected, without counting the slide', s.state === 'playing' && s.phase === 'playing' && inv > 1 && s.dist <= distBefore + 20, `dist ${distBefore.toFixed(0)} → ${s.dist}, invuln ${inv.toFixed(1)}`);
await page.screenshot({ path: `${out}/06b-revived.png` });
await advance(3);
await page.evaluate(() => { window.app.game.coins = 40; });
pos = await sNow();
await place([{ kind: 'sedan', lane: (await S()).lane, x: (await S()).lane === 1 ? 0 : (await S()).lane === 0 ? -3 : 3, s: pos + 16 }]);
await advance(3);
await page.waitForSelector('#over', { state: 'visible', timeout: 5000 });
check('only one second chance per run', !(await page.locator('#revive').isVisible()) && (await page.locator('#over').isVisible()));
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/06c-gameover-double.png` });
check('game over offers to double the gold', await page.locator('#btnDouble').isVisible());
const walletBefore = await page.evaluate(() => window.app.wallet);
const paid = await page.evaluate(() => window.app.payout); // the run's gold after any season bonus
await tapSelector('#btnDouble');
await page.waitForSelector('#btnAdClaim', { state: 'visible', timeout: 6000 });
await tapSelector('#btnAdClaim');
await page.waitForTimeout(200);
const walletAfter = await page.evaluate(() => window.app.wallet);
check('the ad pays the run’s gold a second time', paid >= 40 && walletAfter === walletBefore + paid && (await page.locator('#btnDouble.used').count()) === 1, `${walletBefore} → ${walletAfter}`);
await tapSelector('#btnHomeO');
await tapSelector('#btnBoard');
await page.waitForTimeout(250);
check('the leaderboard lists the runs, best first', (await page.locator('#boardList .brow').count()) >= 2 && (await page.locator('#boardList .brow.first').count()) === 1);
await page.screenshot({ path: `${out}/06d-board.png` });
await tapSelector('#btnBoardClose');

// 9. Long autopilot run: endless generation, speed ramp, coins, performance ------------------------------
// A fresh page in autoplay mode: the built-in autopilot drives (same code the unit tests use).
await page.goto(`${base}?q=1&autoplay=1`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
const speeds = [];
for (let i = 0; i < 6; i++) {
  await advance(15);
  const t = await S();
  if (!t.turbo) speeds.push(t.speed); // a turbo boost is a temporary jump, not the gradual ramp
  if (t.state !== 'playing') break;
}
s = await S();
check('autopilot survives 90 s of endless road', s.state === 'playing', `${s.dist} m, ${s.coins} coins`);
// The ramp is gradual; the one thing allowed to break it is the hangover of a turbo boost that ended just before a sample
// (the speed then settles back to the ramp), so a single small dip is tolerated and nothing may fall below where it started.
const dips = speeds.filter((v, i) => i > 0 && v < speeds[i - 1] - 0.2).length;
check('speed increases gradually', speeds[speeds.length - 1] > speeds[0] + 4 && speeds.every((v) => v >= speeds[0] - 0.2) && dips <= 1, speeds.join(' → '));
check('coins are collected', s.coins > 100, `${s.coins}`);
check('the autopilot completes several deliveries', s.deliveries >= 4, `${s.deliveries} deliveries, bonus ${s.bonus}`);
check('draw calls stay mobile-friendly', s.calls < 150, `${s.calls}`);
check('triangle count stays mobile-friendly', s.tris < 380000, `${s.tris}`);
await page.evaluate(() => { window.app.ui.hideHint(); });
await advance(0.1);
await page.screenshot({ path: `${out}/07-run-late.png` });

// 9b. The guided first run, with real swipes ------------------------------------------------------------------------
await page.evaluate(() => localStorage.clear());
await page.goto(`${base}?q=1`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
await tapSelector('#btnPlay');
await advance(0.5);
const tutText = () => page.locator('#tutText').textContent();
const tutOn = () => page.locator('#tutorial.on').count();
check('the first run is a guided one', (await tutOn()) === 1 && (await page.evaluate(() => window.app.game.assist)) === true, await tutText());
await swipe(-110, 0);
await advance(0.3);
await swipe(110, 0);
await advance(0.3);
check('lesson 1 (lane) completes after two lane changes and lesson 2 appears', (await page.evaluate(() => window.app.tutorial?.step)) === 'jump', await tutText());
await advanceUntilLead(0.3);
await swipe(0, -110);
await advance(3);
check('lesson 2 (jump) completes and the arch lesson follows', (await page.evaluate(() => window.app.tutorial?.step)) === 'duck', await tutText());
await advanceUntilLead(0.17);
await swipe(0, 110);
await advance(3);
check('lesson 3 (duck) completes and the shop lesson follows', (await page.evaluate(() => window.app.tutorial?.step)) === 'shop', await tutText());
await page.screenshot({ path: `${out}/09-tutorial-shop.png` });
// the shop stands at the kerb: its pad is in the right-hand lane, so move over to it
await swipe(110, 0);
await advance(7);
check('lesson 4 (shop) takes the order', (await page.evaluate(() => window.app.tutorial?.step)) === 'deliver' && (await page.evaluate(() => !!window.app.game.order)), await tutText());
for (let i = 0; i < 45 && (await page.evaluate(() => window.app.tutorial)) !== null; i++) await advance(1);
check('lesson 5 (deliver) finishes the tutorial and starts the real run', (await page.evaluate(() => window.app.tutorial)) === null && (await tutOn()) === 0 && (await page.evaluate(() => window.app.profile.tutorial)) === true);
check('the guided run never hurt the rider, and hands over safely', (await S()).state === 'playing' && (await page.evaluate(() => window.app.game.obstacles.filter((o) => o.s < window.app.game.p.s + 40).length)) === 0);

// 10. Garage: buy and wear an outfit with real taps -----------------------------------------------------------------
await page.goto(`${base}?q=1`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
// A returning player gets the daily-bonus calendar: day 1 pays 50 gold.
check('the daily-bonus calendar greets a returning player', await page.locator('#streakModal.show').isVisible());
const before = await page.evaluate(() => window.app.wallet);
await tapSelector('#btnStreakClaim');
await page.waitForTimeout(1900);
check('claiming the daily bonus pays gold and closes the calendar', (await page.evaluate(() => window.app.wallet)) === before + 50 && !(await page.locator('#streakModal').isVisible()));
await page.evaluate(() => { const a = window.app; a.profile.totalCoins = 800; a.profile.spent = 0; a.profile.owned = [0]; a.profile.skin = 0; a.toMenu(); });
await tapSelector('#btnGarage');
await page.waitForTimeout(300);
check('the garage opens and lists the outfits', (await page.locator('#skinGrid .skin').count()) === 16 && (await page.locator('#walletAmt').textContent()) === '800');
await page.locator('#skinGrid .skin').nth(2).tap();
await page.waitForTimeout(200);
let prof = await page.evaluate(() => ({ skin: window.app.profile.skin, owned: window.app.profile.owned, wallet: window.app.wallet }));
check('buying an outfit spends the gold and wears it', prof.skin === 2 && prof.owned.includes(2) && prof.wallet === 350, JSON.stringify(prof));
await page.locator('#skinGrid .skin').nth(4).tap();
await page.waitForTimeout(200);
prof = await page.evaluate(() => ({ skin: window.app.profile.skin, wallet: window.app.wallet }));
check('an outfit that costs too much is refused', prof.skin === 2 && prof.wallet === 350, JSON.stringify(prof));
await page.locator('#skinGrid .skin').nth(0).tap();
await page.waitForTimeout(200);
check('an owned outfit can be worn again for free', (await page.evaluate(() => window.app.profile.skin)) === 0 && (await page.evaluate(() => window.app.wallet)) === 350);
await page.evaluate(() => window.app.advance(0.4));
await page.screenshot({ path: `${out}/08-garage.png` });
await tapSelector('#btnGarageClose');
check('the garage closes', !(await page.locator('#garage').isVisible()));

check('no console errors or exceptions', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

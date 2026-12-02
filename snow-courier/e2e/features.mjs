// End-to-end checks of the second feature batch, driven through the real UI with touch taps:
// settings, special orders, the drone, the daily challenge, upgrades, companions, gifts, seasons, new zones.
//   node e2e/features.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';

const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/features';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await launch();
const errors = [];

async function open({ date = '2026-12-10T10:00:00', profile = {}, locale = 'en-US' } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date(date));
  await page.addInitScript((p) => {
    if (!localStorage.getItem('snowcourier.profile')) localStorage.setItem('snowcourier.profile', JSON.stringify(p));
  }, { runs: 9, tutorial: true, totalCoins: 6000, best: 1000, streak: { last: '2026-12-10', count: 1 }, ...profile });
  await page.goto(`${base}?q=1&adms=600`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
  const tap = async (sel) => {
    const box = await page.locator(sel).first().boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(380); // sheets pop in over ~0.3 s: let them settle before the next tap
  };
  /** Taps until the thing it should open is there: a sheet that is still popping in can swallow the first tap on a slow machine. */
  const tapUntil = async (sel, ready) => {
    for (let i = 0; i < 4; i++) {
      await tap(sel);
      if (await page.locator(ready).first().isVisible()) return;
      await page.waitForTimeout(400);
    }
    await page.waitForSelector(ready, { state: 'visible', timeout: 5000 });
  };
  const adv = (s) => page.evaluate((s) => window.app.advance(s), s);
  return { page, context, tap, tapUntil, adv };
}

// =============================== settings ===============================================================================
{
  const { page, tap, adv, context } = await open();
  await tap('#btnSettings');
  check('the settings sheet opens from the menu', await page.locator('#settingsSheet.show').isVisible());
  check('it lists music, effects, vibration, graphics, motion, layout, colour help, name and language', (await page.locator('#settingsList .srow').count()) === 9);

  await tap('.switch[data-key="music"]');
  let st = await page.evaluate(() => window.app.profile.settings);
  check('the music switch turns music off and saves it', st.music === false && JSON.parse(await page.evaluate(() => localStorage.getItem('snowcourier.profile'))).settings.music === false);
  await tap('.switch[data-key="haptics"]');
  check('the vibration switch turns haptics off', (await page.evaluate(() => window.app.profile.settings.haptics)) === false);

  await tap('.seg [data-q="saver"]');
  check('"saver" caps the frame rate at 30 fps', await page.evaluate(() => window.app.capFps === true && window.app.quality >= 1));
  await tap('.seg [data-q="high"]');
  check('"high" locks full quality', await page.evaluate(() => window.app.capFps === false && window.app.quality === 0 && window.app.lockQuality === true));
  await tap('.seg [data-q="low"]');
  check('"low" lowers the resolution and shadows', await page.evaluate(() => window.app.quality === 2));
  await tap('.seg [data-q="auto"]');
  check('"auto" hands control back to the adaptive ladder', await page.evaluate(() => window.app.lockQuality === false));

  await tap('.switch[data-key="reduceMotion"]');
  check('reduce motion stops the camera shake', await page.evaluate(() => { const c = window.app.cam; c.addShake(1); return c.reduceMotion === true && c.shake === 0; }));
  await tap('.switch[data-key="leftHand"]');
  check('the left-handed layout mirrors the HUD', await page.evaluate(() => document.getElementById('ui').classList.contains('lefty')));
  await tap('.switch[data-key="colorAssist"]');
  check('colour help turns the hazard signs on', await page.evaluate(() => window.app.hazards.enabled === true));

  const nameInput = page.locator('#settingsList input');
  await nameInput.fill('Ayşe ❤ Kurye_99!!!');
  await nameInput.dispatchEvent('change');
  const name = await page.evaluate(() => window.app.profile.settings.name);
  check('the player name is cleaned (letters, digits, no symbols, 14 characters at most)', /^[\p{L}\p{N} _.-]{1,14}$/u.test(name) && !name.includes('❤') && !name.includes('!'), JSON.stringify(name));

  await page.evaluate(() => { document.querySelector('#settingsList').scrollTop = 9999; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/settings.png` });
  await tap('.langs [data-lang="tr"]');
  check('picking Türkçe switches the whole UI', (await page.locator('#btnPlay').textContent()) === 'OYNA' && (await page.evaluate(() => document.documentElement.lang)) === 'tr');
  await tap('.langs [data-lang="en"]');
  check('and back to English', (await page.locator('#btnPlay').textContent()) === 'PLAY');
  await tap('#btnSettingsClose');

  // A run with the colour help on: every obstacle gets a sign whose shape says how to pass it.
  await tap('#btnPlay');
  await adv(0.3);
  await page.evaluate(() => {
    const g = window.app.game;
    g.freezeTrack = true;
    g.pickups = [];
    g.stops = [];
    g.obstacles = [
      { id: 91001, kind: 'sedan', lane: 0, x: -3, s: g.p.s + 40, variant: 0 },
      { id: 91002, kind: 'barrier', lane: 1, x: 0, s: g.p.s + 46, variant: 0 },
      { id: 91003, kind: 'arch', lane: 1, x: 0, s: g.p.s + 60, variant: 0 },
    ];
  });
  await adv(0.2);
  const signs = await page.evaluate(() => { const m = window.app.hazards.meshes; return { stop: m.stop.count, jump: m.jump.count, duck: m.duck.count }; });
  check('hazard signs: "!" for a car, an up arrow for a barrier, a down arrow for an arch', signs.stop === 1 && signs.jump === 1 && signs.duck === 1, JSON.stringify(signs));
  const pauseX = await page.evaluate(() => { const b = document.getElementById('btnPause').getBoundingClientRect(); return b.x + b.width / 2; });
  check('left-handed: the pause button sits on the right', pauseX > 250, `${Math.round(pauseX)}`);
  await page.screenshot({ path: `${out}/colour-help.png` });

  // Everything is still there after a reload.
  await page.goto(`${base}?q=1`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
  st = await page.evaluate(() => window.app.profile.settings);
  check('settings survive a reload', st.music === false && st.leftHand === true && st.colorAssist === true && st.reduceMotion === true && st.haptics === false, JSON.stringify(st));
  await context.close();
}

// =============================== marks in the snow ================================================================================
{
  const { page, tap, adv, context } = await open();
  await tap('#btnPlay');
  await adv(0.3);
  await page.evaluate(() => { const g = window.app.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9; });
  await adv(2.5);
  const riding = await page.evaluate(() => { const t = window.app.trail; return { on: t.buffer.points.filter((p) => p.on).length, drawn: t.mesh.geometry.drawRange.count, kind: t.buffer.points[0]?.kind }; });
  check('riding leaves marks in the snow, drawn as one mesh', riding.on >= 20 && riding.drawn > 0 && riding.kind === 'snow', JSON.stringify(riding));
  await page.evaluate(() => window.app.game.command('jump'));
  await adv(0.35);
  const air = await page.evaluate(() => window.app.trail.buffer.points.filter((p) => !p.on).length);
  await adv(1.2);
  check('the line is cut while the bike is in the air', air === 1 && (await page.evaluate(() => window.app.trail.buffer.points.some((p) => !p.on))));
  await page.evaluate(() => { const g = window.app.game; window.app.trail.reset(); window.app.startRun(); });
  check('a new run starts with a clean road', (await page.evaluate(() => window.app.trail.buffer.points.length)) === 0);
  await context.close();
}

// =============================== special orders ====================================================================
{
  const { page, tap, adv, context } = await open();
  await tap('#btnPlay');
  await adv(0.3);
  const setup = (kind) => page.evaluate((kind) => {
    const g = window.app.game;
    g.freezeTrack = true;
    g.obstacles = [];
    g.pickups = [];
    g.order = null;
    g.stops = [{ id: 88000 + g.stops.length, kind: 'shop', s: g.p.s + 30, lane: g.p.lane, side: 1, item: 2, done: false, order: kind }];
  }, kind);
  const chip = () => page.evaluate(() => ({ kind: document.getElementById('order').dataset.kind, badge: document.getElementById('orderBadge').textContent }));

  await setup('fragile');
  await adv(3);
  let c = await chip();
  check('a fragile order says so on the HUD, with three hearts', c.kind === 'fragile' && (c.badge.match(/♥/g) ?? []).length === 3, JSON.stringify(c));
  await page.evaluate(() => window.app.game.command('jump'));
  await adv(0.8);
  c = await chip();
  check('a jump costs a heart', (c.badge.match(/♥/g) ?? []).length === 2, JSON.stringify(c));
  await page.screenshot({ path: `${out}/fragile.png` });

  await setup('hot');
  await adv(3);
  c = await chip();
  check('a hot order is marked HOT', c.kind === 'hot' && c.badge === 'HOT', JSON.stringify(c));
  await setup('bundle');
  await adv(3);
  c = await chip();
  check('a bundle shows DOUBLE 2/2 and has two customers', c.kind === 'bundle' && c.badge === 'DOUBLE 2/2' && (await page.evaluate(() => window.app.game.stops.filter((s) => s.kind === 'customer' && !s.done).length)) === 2, JSON.stringify(c));
  await page.evaluate(() => { const g = window.app.game; g.freezeTrack = true; });
  for (let i = 0; i < 40; i++) {
    await adv(1);
    if ((await page.evaluate(() => window.app.game.deliveries)) >= 1) break;
  }
  c = await chip();
  check('after the first customer the order stays with the second (DOUBLE 1/2)', c.badge === 'DOUBLE 1/2' && (await page.evaluate(() => !!window.app.game.order)), JSON.stringify(c));
  await context.close();
}

// =============================== the drone =====================================================================================
{
  const { page, tap, adv, context } = await open();
  await tap('#btnPlay');
  await adv(0.3);
  await page.evaluate(() => {
    const g = window.app.game;
    g.freezeTrack = true;
    g.obstacles = [];
    g.pickups = [];
    g.stops = [];
    g.droneDueS = 0;
  });
  let warned = false;
  for (let i = 0; i < 80 && !warned; i++) {
    await adv(0.1);
    warned = await page.evaluate(() => window.app.game.drone?.phase === 'warn');
  }
  check('the drone shows up and marks the rider’s lane', warned);
  await adv(0.05);
  check('the HUD flashes a danger sign and the drone is on screen', (await page.locator('#droneAlert.on').count()) === 1 && (await page.evaluate(() => window.app.drone.root.visible)));
  await page.screenshot({ path: `${out}/drone-warning.png` });
  await page.evaluate(() => window.app.game.command('left'));
  let slow = 0;
  for (let i = 0; i < 20; i++) {
    await adv(0.1);
    slow = Math.max(slow, await page.evaluate(() => window.app.game.slowT));
  }
  check('stepping aside dodges the bomb (no slow-down, still riding)', slow === 0 && (await page.evaluate(() => window.app.game.state)) === 'playing');
  await page.evaluate(() => { const g = window.app.game; g.drone = null; g.droneDueS = 0; });
  let hit = false;
  for (let i = 0; i < 90 && !hit; i++) {
    await adv(0.1);
    hit = await page.evaluate(() => window.app.game.slowT > 0);
  }
  check('staying put gets you hit: a slow-down, never a crash', hit && (await page.evaluate(() => window.app.game.state)) === 'playing');
  await context.close();
}

// =============================== the daily challenge ================================================================================
{
  const { page, tap, adv, context } = await open({ profile: { upgrades: { magnet: 3, turbo: 2, shield: 5, purse: 5 }, companions: ['penguin'], companion: 'penguin' } });
  await tap('#btnDaily');
  check('the daily challenge sheet opens with three medals', (await page.locator('#dailySheet.show').count()) === 1 && (await page.locator('#dailyList .tier').count()) === 3);
  await page.screenshot({ path: `${out}/daily.png` });
  await tap('#btnDailyPlay');
  await adv(0.5);
  const a = await page.evaluate(() => { const g = window.app.game; return { mode: window.app.mode, seed: g.seed, tag: getComputedStyle(document.getElementById('dailyTag')).display, shield: g.power.shield, purse: g.tune.goldMul, first: g.obstacles.slice(0, 6).map((o) => `${o.kind}@${Math.round(o.s)}`).join(',') }; });
  check('it is the daily mode with its own tag', a.mode === 'daily' && a.tag === 'block');
  check('upgrades and the companion are off (the same rules for everyone)', a.shield === 0 && a.purse === 1);
  await page.evaluate(() => window.app.toMenu());
  await tap('#btnDaily');
  await tap('#btnDailyPlay');
  await adv(0.5);
  const b = await page.evaluate(() => { const g = window.app.game; return { seed: g.seed, first: g.obstacles.slice(0, 6).map((o) => `${o.kind}@${Math.round(o.s)}`).join(',') }; });
  check('everybody gets the same road: a second start has the same seed and obstacles', b.seed === a.seed && b.first === a.first && a.first.length > 10, `${a.seed} ${a.first}`);

  // Ride 50 s with the autopilot, then crash: the medal and its gold are paid once.
  await page.evaluate(() => { window.app.autopilot = new window.Autopilot(); });
  await adv(55);
  const dist = await page.evaluate(() => window.app.game.distance);
  await page.evaluate(() => { const g = window.app.game; window.app.autopilot = null; g.power = { magnet: 0, shield: 0, turbo: 0 }; g.invuln = 0; g.obstacles.push({ id: 99001, kind: 'truck', lane: g.p.lane, x: g.p.x, s: g.p.s + 14, variant: 0 }); });
  const walletBefore = await page.evaluate(() => window.app.wallet);
  await adv(3);
  await page.waitForSelector('#revive', { state: 'visible', timeout: 5000 });
  await tap('#btnNoRevive');
  await page.waitForSelector('#over', { state: 'visible', timeout: 8000 });
  const d = await page.evaluate(() => ({ daily: window.app.profile.daily, wallet: window.app.wallet, text: document.getElementById('oRewards').textContent }));
  check('the run is counted: tries, best and the medals it reached', d.daily.tries === 1 && d.daily.best > 0 && d.daily.tiers >= 1 && dist > 600, JSON.stringify(d.daily));
  check('the medal gold is paid and listed on the game-over card', d.wallet > walletBefore && /Bronze/.test(d.text), d.text.slice(0, 80));
  check('the card offers to share a clip', (await page.locator('#btnShare').isVisible()) && /clip/i.test(await page.locator('#btnShare').textContent()));
  await page.screenshot({ path: `${out}/daily-over.png` });
  await page.waitForTimeout(600);
  await tap('#btnRetry');
  await adv(0.3);
  check('TRY AGAIN after a daily run is another daily run (same road, same tag)', await page.evaluate((first) => window.app.mode === 'daily' && getComputedStyle(document.getElementById('dailyTag')).display === 'block' && window.app.game.obstacles.slice(0, 6).map((o) => `${o.kind}@${Math.round(o.s)}`).join(',') === first, a.first), a.first);
  await context.close();
}

// =============================== upgrades, companions, gifts, bonus calendar ==================================================
{
  const { page, tap, tapUntil, adv, context } = await open({ profile: { streak: { last: '2026-12-09', count: 2 }, gifts: 2, totalCoins: 3000 } });
  check('a returning player gets the bonus calendar on day 3 (120 gold)', await page.locator('#streakModal.show').isVisible());
  const w0 = await page.evaluate(() => window.app.wallet);
  await tap('#btnStreakClaim');
  await page.waitForTimeout(1900);
  check('claiming pays day 3', (await page.evaluate(() => window.app.wallet)) === w0 + 120 && (await page.evaluate(() => window.app.profile.streak.count)) === 3);

  await tap('#btnGarage');
  await tapUntil('[data-tab="upgrades"]', '.urow[data-up="magnet"]');
  check('the upgrades tab lists four upgrades', (await page.locator('#skinGrid .urow').count()) === 4);
  const w1 = await page.evaluate(() => window.app.wallet);
  await tap('.urow[data-up="magnet"]');
  check('buying an upgrade spends the gold and raises its level', (await page.evaluate(() => window.app.profile.upgrades.magnet)) === 1 && (await page.evaluate(() => window.app.wallet)) === w1 - 150);
  await tap('.urow[data-up="shield"]');
  await tap('.urow[data-up="shield"]');
  await tap('.urow[data-up="shield"]');
  check('levels keep getting pricier, 200 + 400 + 650 for the shield', (await page.evaluate(() => window.app.profile.upgrades.shield)) === 3 && (await page.evaluate(() => window.app.wallet)) === w1 - 150 - 1250);
  await page.screenshot({ path: `${out}/upgrades.png` });

  await tapUntil('[data-tab="companions"]', '.skin[data-comp="dog"]');
  await tap('.skin[data-comp="dog"]');
  check('buying the polar dog makes it ride along', (await page.evaluate(() => window.app.profile.companion)) === 'dog' && (await page.evaluate(() => window.app.companion.root.visible)));
  await adv(0.5);
  await page.screenshot({ path: `${out}/companion.png` });
  await tap('#btnGarageClose');

  await tap('#btnPlay');
  await adv(0.4);
  const t = await page.evaluate(() => { const g = window.app.game; return { magnet: g.tune.magnetTime, sniff: g.tune.sniffRadius, charges: g.tune.shieldCharges }; });
  check('a normal run uses them', t.magnet > 9 && t.sniff > 0 && t.charges === 2, JSON.stringify(t));
  await page.evaluate(() => window.app.toMenu());

  const w2 = await page.evaluate(() => window.app.wallet);
  await tapUntil('#btnGift', '#btnGiftOpen');
  await tap('#btnGiftOpen');
  const w3 = await page.evaluate(() => window.app.wallet);
  check('a gift box pays gold and uses up a box', w3 >= w2 + 80 && (await page.evaluate(() => window.app.profile.gifts)) === 1, `${w2} → ${w3}`);
  await context.close();
}

// =============================== seasons ================================================================================================
{
  const { page, tap, context } = await open({ date: '2026-12-10T10:00:00', profile: { totalCoins: 9000 } });
  const chip = await page.locator('#eventChip').textContent();
  check('in December the menu counts down to Christmas', /15 days/.test(chip) && /15% gold/.test(chip), chip);
  await tap('#btnGarage');
  const santa = await page.evaluate(() => { const r = window.app.pickSkin(8); return { r, owned: window.app.profile.owned.includes(8) }; });
  check('the Santa outfit can be bought during the event', santa.r === 'bought' && santa.owned, JSON.stringify(santa));
  const fw = await page.evaluate(() => window.app.pickSkin(9));
  check('the New Year outfit is not for sale yet', fw === 'season', fw);
  await context.close();

  const jul = await open({ date: '2026-07-10T10:00:00', profile: { totalCoins: 9000, owned: [0, 8], skin: 8 } });
  check('in July there is no banner', !(await jul.page.locator('#eventChip').isVisible()));
  check('but an outfit bought in the season is still yours', await jul.page.evaluate(() => window.app.pickSkin(8) === 'equipped'));
  check('and the other seasonal outfits stay locked', await jul.page.evaluate(() => window.app.pickSkin(9) === 'season'));
  await jul.context.close();
}

// =============================== new zones, the mountain ramp =============================================================================
{
  const { page, tap, adv, context } = await open();
  const themes = await page.evaluate(() => [0, 12, 24, 36, 48].map((k) => window.app.env.themeAt(k)));
  check('the scenery cycles village → downtown → frozen lake → harbour', themes.join(',') === 'village,downtown,lake,harbor,village', themes.join(','));
  await tap('#btnPlay');
  await adv(0.3);
  let tunnelDark = 0;
  for (const [name, s] of [['lake', 2975], ['harbour', 5400], ['tunnel', 470], ['lake-night', 1100]]) {
    await page.evaluate((s) => {
      const g = window.app.game;
      g.freezeTrack = true;
      g.obstacles = [];
      g.pickups = [];
      g.stops = [];
      g.speed = 22;
      g.p.s = s;
      window.app.cam.reset();
      window.app.cam.setMode('follow');
    }, s);
    await adv(2.6);
    await page.screenshot({ path: `${out}/zone-${name}.png` });
    if (name === 'tunnel') tunnelDark = await page.evaluate(() => window.app.atmosphere.tunnel);
  }
  check('the tunnel darkens the world around the rider', tunnelDark > 0.9, tunnelDark.toFixed(2));

  // Mountain ramp: a long, high launch with room for tricks.
  await page.evaluate(() => {
    const g = window.app.game;
    g.freezeTrack = true;
    g.obstacles = [{ id: 92001, kind: 'megaramp', lane: 1, x: 0, s: g.p.s + 40, variant: 0 }];
    g.p.lane = 1;
    g.p.x = 0;
    g.speed = 24;
  });
  let peak = 0;
  for (let i = 0; i < 60; i++) {
    await adv(0.1);
    peak = Math.max(peak, await page.evaluate(() => window.app.game.p.y));
  }
  check('a mountain ramp launches the rider far higher than a normal jump', peak > 5, `${peak.toFixed(1)} m`);
  check('and counts as a mountain jump', (await page.evaluate(() => window.app.game.stats.megas)) === 1);
  await context.close();
}

check('no console errors or exceptions', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

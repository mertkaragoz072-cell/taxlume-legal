// Renders the "fun pack": power-ups, effects, combo, popups, tricks, garage. node e2e/fun.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/fun';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };

const setup = (fn, arg) => page.evaluate(([src, arg]) => {
  const a = window.app; a.profile.runs = 9; a.startRun(); a.ui.hideHint();
  const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.speed = 20;
  new Function('a', 'g', 'arg', src)(a, g, arg);
}, [fn, arg]);

// 1. The three power-ups, floating ahead
await setup(`
  g.pickups = [
    { id: 1, x: -3, y: 1.15, s: 24, taken: false, power: 'magnet' },
    { id: 2, x: 0, y: 1.15, s: 24, taken: false, power: 'shield' },
    { id: 3, x: 3, y: 1.15, s: 24, taken: false, power: 'turbo' },
  ];
  a.advance(1.0);`);
await shot('1-powerups');

// 2. Shield bubble on, with the HUD pill
await setup(`g.power.shield = 20; a.advance(1.2);`);
await shot('2-shield');

// 3. Turbo: flame, speed, HUD, smashing a truck
await setup(`
  g.power.turbo = 5; g.obstacles = [{ id: 11, kind: 'truck', lane: 1, x: 0, s: 38, variant: 2 }, { id: 12, kind: 'sedan', lane: 0, x: -3, s: 60, variant: 1 }];
  a.advance(1.0);`);
await shot('3-turbo');
await page.evaluate(() => window.app.advance(0.55));
await shot('4-smash');

// 5. Magnet + combo: coins being pulled, combo badge
await setup(`
  g.power.magnet = 8;
  g.pickups = Array.from({ length: 30 }, (_, i) => ({ id: 100 + i, x: ((i % 3) - 1) * 3, y: 0.95, s: 14 + i * 2.2, taken: false }));
  a.advance(2.6);`);
await shot('5-magnet-combo');

// 6. A ramp trick in mid-air
await setup(`
  g.obstacles = [{ id: 21, kind: 'ramp', lane: 1, x: 0, s: 20, variant: 0 }];
  a.manual = true;
  for (let i = 0; i < 60 * 4 && !(g.p.y > 3.2); i++) a.tick(1 / 60, false);
  g.command('left');
  for (let i = 0; i < 10; i++) a.tick(1 / 60, i === 9);`);
await shot('6-trick');
await page.evaluate(() => { const a = window.app; for (let i = 0; i < 90 && !a.game.p.grounded; i++) a.tick(1 / 60, false); a.advance(0.2); });
await shot('7-trick-landed');

// 8. Close call: squeeze past a car
await setup(`
  g.obstacles = [{ id: 31, kind: 'suv', lane: 2, x: 3, s: 36, variant: 3 }];
  a.advance(0.6); g.p.lane = 1; `);
await page.evaluate(() => { const a = window.app, g = a.game; a.manual = true; for (let i = 0; i < 60 * 3 && g.state === 'playing' && g.p.s < 35.5; i++) { g.p.x = 3 - 1.5; a.tick(1 / 60, false); } a.tick(1 / 60, true); });
await shot('8-near-miss');

// 9. Garage: open it, give some gold, buy and wear an outfit
await page.evaluate(() => {
  const a = window.app;
  a.profile.totalCoins = 800; a.profile.spent = 0; a.profile.owned = [0]; a.profile.skin = 0;
  a.toMenu(); a.advance(0.5);
});
await page.touchscreen.tap(195, 740);
await page.waitForTimeout(200);
const box = await page.locator('#btnGarage').boundingBox();
await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForTimeout(400);
await shot('9-garage');
const cards = page.locator('#skinGrid .skin');
const b2 = await cards.nth(2).boundingBox(); // candy: 500
await page.touchscreen.tap(b2.x + b2.width / 2, b2.y + b2.height / 2);
await page.waitForTimeout(300);
const b4 = await cards.nth(4).boundingBox(); // gold: 1500 -> too expensive
await page.touchscreen.tap(b4.x + b4.width / 2, b4.y + b4.height / 2);
await page.waitForTimeout(250);
console.log(JSON.stringify(await page.evaluate(() => ({ skin: window.app.profile.skin, owned: window.app.profile.owned, spent: window.app.profile.spent, wallet: window.app.wallet }))));
await shot('10-garage-bought');
await page.touchscreen.tap(195, 40); // outside the sheet, should do nothing harmful
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

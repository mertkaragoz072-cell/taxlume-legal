import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
mkdirSync('e2e/out/ui2', { recursive: true });
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'tr-TR' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/?q=0&adms=60000');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const shot = async (n) => { await page.waitForTimeout(350); await page.screenshot({ path: `e2e/out/ui2/${n}.png` }); };
await page.evaluate(() => { const a = window.app; a.profile.tutorial = true; a.profile.totalCoins = 640; a.advance(0.3); });
await shot('1-menu');
await page.touchscreen.tap(195, 777); // missions? find by selector instead
const mb = await page.locator('#btnMissions').boundingBox();
await page.touchscreen.tap(mb.x + mb.width / 2, mb.y + mb.height / 2);
await shot('2-missions');
await page.locator('#btnMissionsClose').tap();
// tutorial banner
await page.evaluate(() => { window.app.profile.tutorial = false; window.app.profile.runs = 0; window.app.startRun(); window.app.advance(0.6); });
await shot('3-tutorial');
await page.evaluate(() => { window.app.tutorial?.finish(); window.app.profile.tutorial = true; window.app.profile.runs = 5; window.app.toMenu(); });
// revive offer + game over with rank, rewards and double
await page.evaluate(() => {
  const a = window.app; a.startRun(); a.ui.hideHint(); const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.p.s += 300; g.coins = 55; g.stats.coins = 55; g.stats.deliveries = 3; g.deliveries = 3; g.bonus = 360;
  a.advance(0.3);
  g.obstacles = [{ id: 1, kind: 'sedan', lane: 1, x: 0, s: g.p.s + 14, variant: 1 }];
  a.advance(3);
});
await page.waitForSelector('#revive', { state: 'visible' });
await shot('4-revive');
await page.locator('#btnNoRevive').tap();
await page.waitForSelector('#over', { state: 'visible' });
await shot('5-gameover');
await page.locator('#btnDouble').tap();
await page.waitForSelector('#adOverlay.show');
await shot('6-ad');
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'ok');

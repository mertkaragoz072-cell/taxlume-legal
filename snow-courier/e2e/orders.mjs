// Renders the delivery loop: stall + pad, carrying, customer, delivery. node e2e/orders.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/orders';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const shot = async (n) => { await page.waitForTimeout(150); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };

// 1. Approaching a shop (right side, lane 2 pad)
await page.evaluate(() => {
  const a = window.app; a.profile.runs = 9; a.startRun(); a.ui.hideHint();
  const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.speed = 20;
  g.stops = [{ id: 31, kind: 'shop', s: 70, lane: 2, side: 1, item: 0, done: false }];
  a.advance(1.6);
});
await shot('1-approach');
await page.evaluate(() => window.app.advance(1.1));
await shot('2-closer');
// 2. Take the order
await page.evaluate(() => { const a = window.app; a.game.command('right'); a.advance(1.6); });
await shot('3-pickup');
console.log(JSON.stringify(await page.evaluate(() => ({ order: window.app.game.order, cust: window.app.game.customer?.s, p: window.app.game.p.s }))));
// 3. Carry, then the customer comes into view
await page.evaluate(() => { const a = window.app; a.ui.hideHint(); a.advance(5); });
await shot('4-carrying');
await page.evaluate(() => { const a = window.app, g = a.game; const c = g.customer; a.advance(Math.max(0.1, (c.s - g.p.s - 22) / g.speed)); });
await shot('5-customer-ahead');
await page.evaluate(() => { const a = window.app, g = a.game; const c = g.customer; a.advance(Math.max(0.05, (c.s - g.p.s + 0.5) / g.speed)); });
await shot('6-delivered');
console.log(JSON.stringify(await page.evaluate(() => ({ deliveries: window.app.game.deliveries, bonus: window.app.game.bonus, score: window.app.game.score }))));
// 4. Left-side shop and a different item
await page.evaluate(() => { const a = window.app, g = a.game; g.stops = [{ id: 32, kind: 'shop', s: g.p.s + 60, lane: 0, side: -1, item: 1, done: false }]; g.command('left'); a.advance(1.7); });
await shot('7-left-shop');
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'no console errors');

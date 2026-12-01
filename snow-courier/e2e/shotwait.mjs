// node e2e/shotwait.mjs <url> <out.png> [simSeconds] [w] [h] [evalBeforeShot]
// Loads the page, waits for window.ready, advances the game deterministically, takes a screenshot.
import { launch } from './browser.mjs';
const [url, out, sim = '0.5', w = '390', h = '844', pre = ''] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver|GPU stall/.test(m.text()))) console.log('[console]', m.type(), m.text().slice(0, 300)); });
page.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', e.message); });
await page.goto(url);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
if (pre) await page.evaluate(pre);
await page.evaluate((s) => window.app.advance(s), +sim);
const stats = await page.evaluate(() => ({ ...window.app.stats, dist: Math.round(window.app.game.distance), speed: +window.app.game.speed.toFixed(1), state: window.app.game.state, phase: window.app.phase, coins: window.app.game.coins }));
console.log(JSON.stringify(stats));
await page.screenshot({ path: out });
await browser.close();
if (errors.length) process.exit(1);

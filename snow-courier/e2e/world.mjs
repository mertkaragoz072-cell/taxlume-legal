// Renders the world cycle: day, dusk, night, icy night road, blizzard. node e2e/world.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/world';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
for (const [name, s] of [['1-dusk', 840], ['2-night-ice', 1250], ['3-night-city', 1500], ['4-blizzard', 2100], ['5-dawn', 1700]]) {
  await page.evaluate((s) => {
    const a = window.app; a.profile.runs = 9; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.speed = 22;
    g.p.s = s; g.update(0.05); g.drainEvents();
    a.advance(1.2);
  }, s);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name);
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

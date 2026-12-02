// Renders the new zones: frozen lake, harbour, mountain tunnel, mountain ramp. node e2e/zones.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/zones';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const shots = [
  ['1-lake-day', 2975],
  ['2-harbor-day', 5400],
  ['3-tunnel-approach', 335],
  ['4-tunnel-in', 392],
  ['5-tunnel-mid', 470],
  ['6-tunnel-out', 548],
];
for (const [name, s] of shots) {
  await page.evaluate((s) => {
    const a = window.app; a.profile.runs = 9; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.speed = 22;
    g.droneDueS = 1e9;
    g.drone = null;
    g.p.s = s; g.update(0.05); g.drainEvents();
    a.cam.reset();
    a.cam.setMode('follow');
    a.game.droneDueS = 1e9;
    a.advance(2.6);
  }, s);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name);
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

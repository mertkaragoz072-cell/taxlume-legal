// Snow close-ups for review: ground, roadside, falling snow, night glints. node e2e/snow.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/snow';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 1 } })));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const run = (fn, ...a) => page.evaluate(fn, ...a);
async function scene(name, { s, speed = 20, lane = 1, sec = 2.4, crop }) {
  await run(({ s, speed, lane }) => {
    const a = window.app; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = s; g.speed = speed; g.p.lane = lane; g.p.x = (lane - 1) * 3;
    a.cam.reset(); a.cam.setMode('follow'); a.trail.reset();
    document.getElementById('ui').style.visibility = 'hidden';
  }, { s, speed, lane });
  await run((sec) => window.app.advance(sec), sec);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name);
}
await scene('1-village-day', { s: 60 });
await scene('2-village-left', { s: 140, lane: 0 });
await scene('3-lake-day', { s: 2975 });
await scene('4-village-night', { s: 1000, lane: 2 });
await scene('5-blizzard', { s: 2150 });
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

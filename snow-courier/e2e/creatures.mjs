// Screenshots of the mountain ramp flight, the three companions and the drone's bomb. node e2e/creatures.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/creatures';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, totalCoins: 9000, companions: ['dog', 'reindeer', 'penguin'], streak: { last: '2099-01-01', count: 1 } })));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const run = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (n) => { await page.waitForTimeout(150); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };

// the mountain ramp
await run(() => {
  const a = window.app; a.startRun(); a.ui.hideHint();
  const g = a.game; g.freezeTrack = true; g.obstacles = [{ id: 7001, kind: 'megaramp', lane: 1, x: 0, s: 60, variant: 0 }]; g.pickups = []; g.stops = [];
  g.speed = 26; g.droneDueS = 1e9;
});
await run(() => window.app.advance(1.2));
await shot('ramp-1-approach');
let k = 0;
for (let i = 0; i < 40; i++) {
  await run(() => window.app.advance(0.1));
  const y = await run(() => window.app.game.p.y);
  if (k === 0 && y > 0.5) { await shot('ramp-2-climb'); k = 1; }
  if (k === 1 && y > 6) { await shot('ramp-3-apex'); k = 2; }
  if (k === 2 && y < 2) { await shot('ramp-4-landing'); k = 3; break; }
}
// companions
for (const id of ['dog', 'reindeer', 'penguin']) {
  await run((id) => {
    const a = window.app; a.profile.companion = id; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9;
  }, id);
  await run(() => window.app.advance(2.5));
  await shot(`companion-${id}`);
}
// the drone's bomb in the air
await run(() => {
  const a = window.app; a.profile.companion = null; a.startRun(); a.ui.hideHint();
  const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 0;
});
for (let i = 0; i < 120; i++) {
  await run(() => window.app.advance(0.05));
  if (await run(() => window.app.game.drone?.phase === 'warn' && window.app.game.drone.warnT < 0.3)) break;
}
await shot('drone-bomb');
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

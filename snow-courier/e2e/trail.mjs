// The marks the vehicle leaves in the snow: lane change, village snow, plain road, ice, snowmobile. node e2e/trail.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/trail';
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
const shot = async (n) => { await page.waitForTimeout(120); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
const scene = (s, skin = 0) => run(({ s, skin }) => {
  const a = window.app; a.profile.skin = skin; a.player.setSkin(skin); a.startRun(); a.ui.hideHint();
  const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = s; g.speed = 20;
  a.cam.reset(); a.cam.setMode('follow'); a.trail.reset();
}, { s, skin });
const ride = async (steps) => { for (const [cmd, t] of steps) { if (cmd) await run((c) => window.app.game.command(c), cmd); await run((t) => window.app.advance(t), t); } };
const points = () => run(() => window.app.trail.buffer.points.filter((p) => p.on).length);

await scene(60);
await ride([[null, 2.2], ['right', 0.25], [null, 0.35], ['left', 0.25], [null, 0.2]]);
const n1 = await points();
await shot('1-village-lane-change');
await scene(60);
await ride([[null, 2], ['jump', 0.35]]);
const air = await run(() => ({ y: window.app.game.p.y, pts: window.app.trail.buffer.points.length, on: window.app.trail.buffer.points.filter((p) => !p.on).length }));
await ride([[null, 0.9]]);
await shot('2-after-jump-gap');
await scene(560 + 480 * 1 + 40); // downtown asphalt
await ride([[null, 2.2], ['left', 0.3], [null, 0.4]]);
await shot('3-downtown-road');
await scene(1300); // ice
await ride([[null, 2.2], ['right', 0.5], [null, 0.5]]);
await shot('4-ice');
await scene(60, 5); // snowmobile
await ride([[null, 2.2], ['right', 0.3], [null, 0.5]]);
await shot('5-snowmobile');
await browser.close();
console.log(JSON.stringify({ laneChangePoints: n1, air }));
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

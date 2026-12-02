// Renders the store screenshots from the real game (software WebGL, full quality) at the sizes the stores ask for.
//   npm run build && node scripts/store-screenshots.mjs [outDir] [--sizes ios69,ios65,android] [--url <page>] [--only <scene>]
// Needs Playwright's Chromium (see e2e/browser.mjs). The pictures are hand-built moments of the game with its own HUD,
// not mock-ups: look at them before you upload, and re-run after any change to the look of the game.
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../e2e/browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const out = resolve(args.find((a, i) => !a.startsWith('--') && (i === 0 || !args[i - 1].startsWith('--'))) ?? join(root, 'release/screenshots'));
const dist = join(root, 'dist/index.html');
const url = flag('--url', existsSync(dist) ? pathToFileURL(dist).href : 'http://localhost:5173/');

/** CSS pixels × scale = the pixels the store wants. */
const SIZES = {
  ios69: { w: 440, h: 956, scale: 3, label: 'iPhone 6.9" (1320 × 2868)' },
  ios65: { w: 428, h: 926, scale: 3, label: 'iPhone 6.5" (1284 × 2778)' },
  android: { w: 360, h: 800, scale: 3, label: 'Android phone (1080 × 2400)' },
};
const wanted = flag('--sizes', 'ios69,ios65,android').split(',');
const only = flag('--only', '');
const L = (lane) => (lane - 1) * 3;

/** Hand-built moments. `stop` runs the delivery loop up to a named moment. */
const SCENES = [
  { name: '01-village', s: 60, lane: 1, obstacles: [{ kind: 'sedan', lane: 0, s: 38 }, { kind: 'suv', lane: 2, s: 46, variant: 3 }, { kind: 'barrier', lane: 1, s: 62 }], coins: [1, 22, 12] },
  { name: '02-shop', s: 100, lane: 2, stop: 'shop' },
  { name: '03-delivery', s: 100, lane: 2, stop: 'customer' },
  { name: '04-downtown', s: 760, lane: 0, obstacles: [{ kind: 'truck', lane: 1, s: 44 }, { kind: 'sedan', lane: 2, s: 36 }], coins: [0, 20, 10] },
  { name: '05-night', s: 1000, lane: 2, obstacles: [{ kind: 'suv', lane: 1, s: 40, variant: 1 }], coins: [2, 20, 10] },
  { name: '06-tunnel', s: 480, lane: 1, coins: [1, 20, 10] },
  { name: '07-harbor', s: 3500, lane: 0, obstacles: [{ kind: 'sedan', lane: 1, s: 40 }], coins: [0, 18, 10] },
  { name: '08-snowplough', s: 1700, lane: 2, adv: 1.4, obstacles: [{ kind: 'plow', lane: 1, s: 46 }, { kind: 'sedan', lane: 0, s: 62 }], coins: [2, 20, 10] },
];

mkdirSync(out, { recursive: true });
const browser = await launch();
const errors = [];
for (const key of wanted) {
  const size = SIZES[key];
  if (!size) throw new Error(`unknown size ${key}`);
  const page = await browser.newPage({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.scale, hasTouch: true, isMobile: true });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
  page.on('pageerror', (e) => errors.push(e.message));
  // not the tutorial, and a profile that has played a little, so that the menu is not empty
  await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 3 } })));
  await page.goto(`${url}${url.includes('?') ? '&' : '?'}q=0`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  if (!only || only === 'menu') await page.screenshot({ path: `${out}/${key}-00-menu.png` });
  for (const sc of SCENES) {
    if (only && !sc.name.includes(only)) continue;
    await page.evaluate(({ sc }) => {
      const a = window.app; a.startRun(); a.ui.hideHint();
      const g = a.game; g.freezeTrack = true; g.droneDueS = 1e9; g.speed = 24;
      g.p.s = sc.s; g.p.lane = sc.lane; g.p.x = (sc.lane - 1) * 3; g.p.vx = 0;
      g.obstacles = (sc.obstacles ?? []).map((o, i) => ({ id: 9000 + i, variant: 0, x: (o.lane - 1) * 3, ...o, s: sc.s + o.s }));
      g.pickups = sc.coins ? Array.from({ length: sc.coins[2] }, (_, i) => ({ id: 9500 + i, taken: false, y: 0.95, lane: sc.coins[0], x: (sc.coins[0] - 1) * 3, s: sc.s + sc.coins[1] + i * 2.2 })) : [];
      g.stops = sc.stop ? [] : [{ id: 7000, kind: 'shop', s: sc.s + 150, lane: 2, side: 1, item: 0, done: false }];
      a.cam.reset(); a.cam.setMode('follow'); a.trail.reset();
      if (sc.stop) g.stops = [{ id: 7001, kind: 'shop', s: g.p.s + 45, lane: sc.lane, side: 1, item: 0, done: false }];
      a.advance(sc.adv ?? 2.4);
      g.p.lane = sc.lane; g.p.x = (sc.lane - 1) * 3; g.p.vx = 0;
      if (sc.stop) g.stops = [{ id: 7001, kind: 'shop', s: g.p.s + 45, lane: sc.lane, side: 1, item: 0, done: false }];
    }, { sc });
    if (sc.stop === 'shop') {
      // up to the moment just after the shopkeeper has handed the order over
      for (let i = 0; i < 200; i++) {
        const st = await page.evaluate(() => { const g = window.app.game; const s = g.stops.find((x) => x.kind === 'shop'); return { dz: s ? s.s - g.p.s : 99, has: !!g.order }; });
        if (st.has || st.dz < -6) break;
        await page.evaluate((fine) => window.app.advance(fine ? 1 / 30 : 1 / 10, 1 / 30), st.dz < 12);
      }
      await page.evaluate(() => window.app.advance(0.1, 1 / 30));
    } else if (sc.stop === 'customer') {
      await page.evaluate(() => { const g = window.app.game, a = window.app; g.stops = [{ id: 7002, kind: 'shop', s: g.p.s + 12, lane: g.p.lane, side: 1, item: 0, done: false }]; a.advance(1.0, 1 / 30); g.stops = [{ id: 7003, kind: 'customer', s: g.p.s + 40, lane: 1, side: 1, item: 0, done: false }]; });
      for (let i = 0; i < 200; i++) {
        const st = await page.evaluate(() => { const g = window.app.game; const s = g.stops.find((x) => x.kind === 'customer'); return { dz: s ? s.s - g.p.s : 99, done: !!s?.done }; });
        if (st.done || st.dz < -6) break;
        await page.evaluate((fine) => window.app.advance(fine ? 1 / 30 : 1 / 10, 1 / 30), st.dz < 9);
      }
      await page.evaluate(() => window.app.advance(0.1, 1 / 30)); // the parcel is in the air
    }
    await page.waitForTimeout(120);
    await page.screenshot({ path: `${out}/${key}-${sc.name}.png` });
    console.log(`${key} ${sc.name}`);
  }
  await page.close();
}
// Google Play's feature graphic (1024 × 500): a wide shot of the village with the title over it.
if (!only || only === 'feature') {
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 3 } })));
  await page.goto(`${url}${url.includes('?') ? '&' : '?'}q=0`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
  await page.evaluate(() => {
    const a = window.app; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.droneDueS = 1e9; g.speed = 24; g.p.s = 60; g.p.lane = 1; g.p.x = 0;
    g.obstacles = [{ id: 9000, kind: 'sedan', variant: 0, lane: 0, x: -3, s: 96 }, { id: 9001, kind: 'suv', variant: 3, lane: 2, x: 3, s: 104 }];
    g.pickups = []; g.stops = [];
    a.cam.reset(); a.cam.setMode('follow'); a.trail.reset(); a.advance(2.4);
    document.getElementById('ui').style.visibility = 'hidden';
    const t = document.createElement('div');
    t.innerHTML = 'SNOW<br><span style="color:#ffb938">COURIER</span>';
    t.style.cssText = `position:fixed;left:48px;top:80px;font:900 92px/0.95 ${getComputedStyle(document.body).fontFamily};color:#fff;letter-spacing:2px;-webkit-text-stroke:8px #17407f;paint-order:stroke fill;text-shadow:0 8px 0 #17407f;z-index:99`;
    document.body.appendChild(t);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/feature-graphic-1024x500.png` });
  console.log('feature graphic');
  await page.close();
}
await browser.close();
console.log(`${wanted.map((k) => SIZES[k].label).join(' · ')} → ${out}`);
if (errors.length) {
  console.log('ERRORS ' + errors.join(' | '));
  process.exit(1);
}

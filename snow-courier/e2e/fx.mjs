// The post-processing "camera": the same scenes at each rung of the quality ladder, side by side, plus sanity checks.
//   node e2e/fx.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/fx';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const errors = [];
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const SCENES = [
  ['village', { s: 60 }],
  ['downtown', { s: 760, lane: 0 }],
  ['night', { s: 1000, lane: 2 }],
  ['lake', { s: 2975 }],
  ['tunnel', { s: 480 }],
];
for (const q of [0, 1, 2]) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  // WebGL reports a bad buffer format or an incomplete framebuffer as a warning, not an error: catch those too.
  page.on('console', (m) => (m.type() === 'error' || /GL_INVALID|incomplete|WebGL: /i.test(m.text())) && errors.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 1 } })));
  await page.goto(`${base}?q=${q}`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
  const mode = await page.evaluate(() => window.app.stage.fx.mode);
  check(mode === ['full', 'lite', 'off'][q], `quality ${q} uses the ${['full', 'lite', 'off'][q]} camera (got ${mode})`);
  for (const [name, { s, lane = 1 }] of SCENES) {
    await page.evaluate(({ s, lane }) => {
      const a = window.app; a.startRun(); a.ui.hideHint();
      const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = s; g.speed = 24; g.p.lane = lane; g.p.x = (lane - 1) * 3;
      a.cam.reset(); a.cam.setMode('follow'); a.trail.reset();
      document.getElementById('ui').style.visibility = 'hidden';
    }, { s, lane });
    await page.evaluate(() => window.app.advance(2.4));
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${out}/q${q}-${name}.png` });
    const gl = await page.evaluate(() => window.app.stage.renderer.getContext().getError());
    check(gl === 0, `q${q} ${name}: no WebGL error (code ${gl})`);
    const st = await page.evaluate(() => ({ calls: window.app.stats.drawCalls, tris: window.app.stats.triangles }));
    check(st.calls > 0 && st.calls < 150 && st.tris < 380000, `q${q} ${name}: ${st.calls} draw calls, ${st.tris} triangles`);
  }
  // The picture card and the clip read the canvas right after a frame: that must give the finished picture, not black.
  const px = await page.evaluate(() => {
    const a = window.app; a.stage.render();
    const c = document.createElement('canvas'); const src = a.stage.renderer.domElement;
    c.width = 64; c.height = 64;
    const g = c.getContext('2d'); g.drawImage(src, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data; let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    return sum / (64 * 64 * 3);
  });
  check(px > 20, `q${q}: the canvas can be read back after a frame (mean ${px.toFixed(0)})`);
  await page.close();
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');
if (errors.length || fails.length) process.exit(1);

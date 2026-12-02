// The obstacles close up, from the chase camera's side: the overhead arch, the barrier, the ramp, the snowman.
//   node e2e/obstacles.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/obstacles';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 420, height: 420 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => (m.type() === 'error' || /GL_INVALID/.test(m.text())) && errors.push(m.text().slice(0, 160)));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 1 } })));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await page.addStyleTag({ content: '#ui, #vignette, #speedfx { display: none !important; }' });
// [name, kind, lane, eye, target]
const SHOTS = [
  ['arch-front', 'arch', 1, [3.5, 2.4, 12], [0, 2.0, 0]],
  ['arch-chase', 'arch', 1, [0, 3.4, 11], [0, 1.6, -4]],
  ['barrier-front', 'barrier', 1, [2.2, 1.6, 6], [0, 0.7, 0]],
  ['barrier-chase', 'barrier', 1, [0, 3.4, 10], [0, 0.8, -4]],
  ['ramp', 'ramp', 1, [3.6, 1.8, 7], [0, 0.8, 0]],
  ['snowman', 'snowman', 1, [1.6, 1.5, 5], [0, 1.0, 0]],
  ['grandma', 'grandma', 1, [1.5, 1.5, 4.2], [0, 1.0, 0]],
  ['sled', 'sled', 1, [2.4, 1.4, 4.5], [0, 0.7, 0]],
  ['dog', 'dog', 1, [1.5, 0.9, 2.6], [0, 0.4, 0]],
  ['plow', 'plow', 1, [3.8, 2.8, 11], [0, 1.5, 0]],
  ['crosscar', 'crosscar', 1, [2.5, 2.2, 9], [0, 0.8, 0]],
];
for (const [name, kind, lane, eye, target] of SHOTS) {
  await page.evaluate(({ kind, lane }) => {
    const a = window.app; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = 60; g.speed = 20;
    g.obstacles = [{ id: 9001, kind, lane, x: (lane - 1) * 3, s: 60 + 14, variant: 0, ...(kind === 'dog' || kind === 'crosscar' ? { dyn: { dx: -10, ds: 0, trig: 36 } } : {}) }];
    g.p.lane = 0; g.p.x = -3;
    a.cam.reset(); a.cam.setMode('follow');
    a.advance(0.05);
  }, { kind, lane });
  await page.evaluate(({ eye, target, kind }) => {
    const a = window.app, g = a.game;
    const o = g.obstacles[0];
    // look at the obstacle from the eye position relative to it (the world scrolls: the rider is at z = 0)
    const dz = o.s - g.p.s;
    const c = a.stage.camera;
    c.fov = 50; c.updateProjectionMatrix();
    c.position.set(o.x + eye[0], eye[1], -dz + eye[2]);
    c.lookAt(o.x + target[0], target[1], -dz + target[2]);
    a.stage.render();
  }, { eye, target, kind });
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${out}/${name}.png` });
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'ok');

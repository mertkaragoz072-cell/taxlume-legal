// Close-ups of the traffic: every car type from the front, the back and in the chase view. node e2e/cars.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/cars';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 600 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 1 } })));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const kinds = ['sedan', 'suv', 'van', 'truck'];
for (const [view, off] of [['front34', [-5.2, 2.1, -7.4]], ['rear34', [5.4, 2.4, 8.2]], ['side', [8.5, 1.6, 0]]]) {
  for (const [i, kind] of kinds.entries()) {
    await page.evaluate(({ kind, off, i }) => {
      const a = window.app; a.startRun(); a.ui.hideHint();
      document.getElementById('ui').style.visibility = 'hidden';
      const g = a.game; g.freezeTrack = true; g.pickups = []; g.stops = []; g.droneDueS = 1e9;
      g.p.s = 0; g.speed = 12;
      g.obstacles = [{ id: 7000 + i, kind, lane: 1, x: 0, s: 40, variant: [0, 4, 5, 1][i] }];
      a.advance(0.2);
      const c = a.stage.camera;
      c.fov = 40; c.updateProjectionMatrix();
      const car = { x: 0, z: -40 + g.p.s - g.p.s };
      c.position.set(off[0], off[1], -(40 - g.p.s) + off[2]);
      c.lookAt(0, kind === 'truck' || kind === 'van' ? 1.5 : 0.85, -(40 - g.p.s));
      a.stage.render();
    }, { kind, off, i });
    await page.screenshot({ path: `${out}/${kind}-${view}.png` });
  }
}
// the chase view as in the game
await page.evaluate(() => {
  const a = window.app; a.startRun(); a.ui.hideHint();
  document.getElementById('ui').style.visibility = 'hidden';
  const g = a.game; g.freezeTrack = true; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = 0; g.speed = 12;
  g.obstacles = [
    { id: 7101, kind: 'sedan', lane: 0, x: -3, s: 18, variant: 0 },
    { id: 7102, kind: 'suv', lane: 2, x: 3, s: 24, variant: 4 },
    { id: 7103, kind: 'van', lane: 0, x: -3, s: 46, variant: 5 },
    { id: 7104, kind: 'truck', lane: 2, x: 3, s: 58, variant: 1 },
    { id: 7105, kind: 'sedan', lane: 1, x: 0, s: 38, variant: 3 },
  ];
  a.cam.reset(); a.cam.setMode('follow'); a.advance(2.0);
});
await page.screenshot({ path: `${out}/chase.png` });
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

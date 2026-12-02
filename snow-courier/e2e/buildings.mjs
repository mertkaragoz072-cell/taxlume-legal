// Close-ups of the houses (village) and the buildings (downtown) from the road: a three-quarter look at the right-hand
// facades by day and at night.   node e2e/buildings.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/buildings';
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
// [name, distance s, eye, target]
const SHOTS = [
  ['village-day', 90, [1.5, 2.4, 8], [11, 3.4, -4]],
  ['village-near', 130, [6.5, 2.2, 4], [12.5, 3.6, -3]],
  ['downtown-day', 760, [1.5, 2.6, 8], [12, 5, -4]],
  ['downtown-near', 800, [6.5, 2.2, 5], [12.5, 4.5, -2]],
  ['downtown-high', 740, [3, 9, 14], [12, 8, -8]],
];
for (const [name, s, eye, target] of SHOTS) {
  await page.evaluate(({ s }) => {
    const a = window.app; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = s; g.speed = 20;
    a.advance(0.5);
  }, { s });
  for (const night of [false, true]) {
    if (night && !name.endsWith('day') ) continue;
    await page.evaluate(({ eye, target, night }) => {
      const a = window.app;
      if (night) { a.game.p.s += 0; }
      const c = a.stage.camera;
      c.fov = 55; c.updateProjectionMatrix();
      c.position.set(...eye);
      c.lookAt(...target);
      a.stage.render();
    }, { eye, target, night });
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${out}/${name}${night ? '-night' : ''}.png` });
  }
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'ok');

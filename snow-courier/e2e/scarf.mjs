// The scarf in the wind: standing still, riding fast, in a lane change and in a jump, from the side and from behind.
//   node e2e/scarf.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/scarf';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => (m.type() === 'error' || /GL_INVALID/.test(m.text())) && errors.push(m.text().slice(0, 160)));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 1 } })));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await page.addStyleTag({ content: '#ui, #vignette, #speedfx { display: none !important; }' });
const VIEWS = { side: [-3.6, 1.9, 0.6], rear: [0.8, 2.2, 3.4] };
async function shoot(name, setup) {
  for (const [vn, pos] of Object.entries(VIEWS)) {
    await page.evaluate(({ pos, setup }) => {
      const a = window.app;
      eval(setup);
      const c = a.stage.camera;
      c.fov = 42; c.updateProjectionMatrix();
      c.position.set(...pos);
      c.lookAt(0.2, 1.7, 0.4);
      a.stage.render();
    }, { pos, setup });
    await page.waitForTimeout(80);
    await page.screenshot({ path: `${out}/${name}-${vn}.png` });
  }
}
// standing still (the menu): the scarf hangs
await shoot('still', 'a.player.setSkin(0); a.advance(1.2);');
// riding fast on a clear road
await shoot('fast', `a.startRun(); a.ui.hideHint(); const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = 60; g.speed = 30; a.cam.reset(); a.advance(2.5);`);
// in the air
await shoot('jump', `a.game.command('jump'); a.advance(0.25);`);
await shoot('lane', `a.advance(1.2); a.game.command('left'); a.advance(0.12);`);
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'ok');

// Close-ups of the three machines and their riders from the front quarter, the side and behind (the chase camera's view).
//   node e2e/riders.mjs [outDir] [baseUrl]   → e2e/out/riders/<skin>-<angle>.png and a contact sheet
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/riders';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 400, height: 400 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await page.addStyleTag({ content: '#ui, #vignette, #speedfx { display: none !important; }' });
const SKINS = [0, 4, 5];
const VIEWS = { quarter: [-2.9, 1.7, -3.7], side: [-4.4, 1.4, 0.2], rear: [0.7, 1.9, 3.8] };
for (const skin of SKINS) {
  for (const [name, pos] of Object.entries(VIEWS)) {
    await page.evaluate(({ skin, pos }) => {
      const a = window.app;
      a.player.setSkin(skin);
      a.advance(0.15);
      const c = a.stage.camera;
      c.fov = 46; c.updateProjectionMatrix();
      c.position.set(...pos);
      c.lookAt(0.05, 1.05, 0.1);
      a.stage.render();
    }, { skin, pos });
    await page.screenshot({ path: `${out}/${skin}-${name}.png` });
  }
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'ok');

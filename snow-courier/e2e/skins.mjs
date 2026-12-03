import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
mkdirSync('e2e/out/skins', { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 360, height: 360 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5173/?q=0');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await page.addStyleTag({ content: '#ui, #vignette, #speedfx { display: none !important; }' });
for (let i = 0; i < 16; i++) {
  await page.evaluate((i) => {
    const a = window.app;
    a.player.setSkin(i);
    a.advance(0.15);
    const c = a.stage.camera;
    c.fov = 48; c.updateProjectionMatrix();
    c.position.set(-2.9, 1.7, -3.7);
    c.lookAt(0.1, 1.05, 0);
    a.stage.render();
  }, i);
  await page.screenshot({ path: `e2e/out/skins/${i}.png` });
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'ok');

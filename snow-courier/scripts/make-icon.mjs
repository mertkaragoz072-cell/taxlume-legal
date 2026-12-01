// Renders the app icon and splash art from the game's own 3D scene.
//   (dev server running)  node scripts/make-icon.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from '../e2e/browser.mjs';

const base = process.argv[2] ?? 'http://localhost:5173/';
mkdirSync('app/assets', { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 2 });
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await page.addStyleTag({ content: '#ui, #vignette, #speedfx { display: none !important; }' });
await page.evaluate(() => {
  const a = window.app;
  a.advance(0.2);
  const c = a.stage.camera;
  c.fov = 46;
  c.updateProjectionMatrix();
  c.position.set(-2.55, 1.55, -3.35);
  c.lookAt(0.15, 1.12, 0);
  a.stage.render();
});
await page.screenshot({ path: 'app/assets/icon.png' });
await page.screenshot({ path: 'app/assets/splash.png' });
await browser.close();
console.log('wrote app/assets/icon.png and splash.png');

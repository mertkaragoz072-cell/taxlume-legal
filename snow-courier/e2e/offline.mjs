// Proves the production build is fully self-contained: loads dist/index.html from disk and logs every network request.
import { resolve } from 'node:path';
import { launch } from './browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const reqs = [];
page.on('request', (r) => reqs.push(r.url().slice(0, 80)));
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto('file://' + resolve('dist/index.html') + '?q=3');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await page.evaluate(() => { window.app.startRun(); window.app.advance(2); });
const dist = await page.evaluate(() => window.app.game.distance);
console.log('requests:', reqs.length, reqs);
console.log('errors:', errs);
console.log('distance after 2s:', Math.round(dist));
await browser.close();
// blob: URLs are in-memory (GLTFLoader decoding the texture inside a model), not network requests.
process.exit(errs.length || reqs.some((u) => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) ? 1 : 0);

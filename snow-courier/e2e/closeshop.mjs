import { launch } from './browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 600 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://localhost:5173/?q=0');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const shots = [
  { name: 'stall', cam: [4.2, 2.4, -9.0], look: [9.2, 1.7, -17], fov: 60 },
  { name: 'customer', cam: [3.0, 2.2, 0.0], look: [8.7, 1.4, -14], fov: 55 },
];
for (const sh of shots) {
  await page.evaluate((sh) => {
    const a = window.app; a.profile.runs = 9; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = [];
    g.stops = sh.name === 'stall'
      ? [{ id: 41, kind: 'shop', s: 17, lane: 2, side: 1, item: 2, done: false }]
      : [{ id: 42, kind: 'customer', s: 17, lane: 1, side: 1, item: 3, done: false }];
    if (sh.name === 'customer') g.order = { item: 3, startS: 0, endS: 17 };
    a.advance(0.1);
    document.querySelector('#ui').style.display = 'none';
    const c = a.stage.camera; c.fov = sh.fov; c.updateProjectionMatrix();
    c.position.set(...sh.cam); c.lookAt(...sh.look);
    a.stage.render();
  }, sh);
  await page.screenshot({ path: `e2e/out/orders/close-${sh.name}.png` });
}
await browser.close();

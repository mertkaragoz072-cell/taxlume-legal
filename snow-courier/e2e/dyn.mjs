import { launch } from './browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://localhost:5173/?q=0');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const scene = async (name, obstacles, adv) => {
  await page.evaluate(([obstacles, adv]) => {
    const a = window.app; a.profile.runs = 9; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.pickups = []; g.stops = []; g.speed = 20;
    g.obstacles = obstacles;
    a.advance(adv);
  }, [obstacles, adv]);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `e2e/out/dyn-${name}.png` });
};
await scene('sleds', [
  { id: 1, kind: 'sled', lane: 0, x: -3, s: 44, variant: 0, dyn: { dx: -10, ds: 0, trig: 46 } },
  { id: 2, kind: 'sled', lane: 2, x: 3, s: 44.6, variant: 2, dyn: { dx: 10, ds: 0, trig: 46 } },
], 1.7);
await scene('ball', [
  { id: 3, kind: 'snowball', lane: 0, x: -3, s: 48, variant: 0, dyn: { dx: 0, ds: 15, trig: 50 } },
  { id: 4, kind: 'snowball', lane: 2, x: 3, s: 52, variant: 0, dyn: { dx: 0, ds: 15, trig: 50 } },
], 1.6);
await browser.close();

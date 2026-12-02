import { launch } from './browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('[console error]', m.text()));
await page.goto('http://localhost:5173/?q=0');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
console.log(JSON.stringify(await page.evaluate(() => {
  const a = window.app; a.profile.runs = 9; a.startRun();
  const g = a.game; g.freezeTrack = true; g.pickups = []; g.stops = []; g.speed = 20;
  g.obstacles = [{ id: 3, kind: 'snowball', lane: 0, x: -3, s: 60, variant: 0, dyn: { dx: 0, ds: 15, trig: 50 } }];
  a.advance(2.0);
  const out = a.traffic.group.children.map((m) => ({ n: m.geometry.attributes.position?.count, pos: m.position.toArray().map((v) => +v.toFixed(1)), vis: m.visible }));
  return { ps: g.p.s, o: g.obstacles.map((o) => ({ x: o.x, s: o.s, ns: o.ns })), out };
})));
await browser.close();

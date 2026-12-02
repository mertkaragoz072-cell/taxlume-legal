// The hand-over at a shop and at a customer, frame by frame: the shopkeeper tosses the order into the crate as the rider
// passes, the rider throws it to the customer at the kerb.   node e2e/handover.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? 'e2e/out/handover';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => (m.type() === 'error' || /GL_INVALID/.test(m.text())) && errors.push(m.text().slice(0, 160)));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 1 } })));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const only = process.env.ONLY;
for (const [name, lane, side] of [['right', 2, 1], ['left', 0, -1]]) {
  if (only && only !== name) continue;
  await page.evaluate(({ lane, side }) => {
    const a = window.app; a.startRun(); a.ui.hideHint();
    const g = a.game; g.freezeTrack = true; g.obstacles = []; g.pickups = []; g.droneDueS = 1e9; g.speed = 24;
    g.p.s = 100; g.p.lane = lane; g.p.x = (lane - 1) * 3;
    g.stops = [];
    a.cam.reset(); a.cam.setMode('follow'); a.trail.reset();
    document.getElementById('ui').style.visibility = 'hidden';
    a.advance(2.4);
    g.p.lane = lane; g.p.x = (lane - 1) * 3; g.p.vx = 0;
    g.stops = [{ id: 7001, kind: 'shop', s: g.p.s + 45, lane, side, item: 0, done: false }];
  }, { lane, side });
  // approach, then step 1/30 s at a time and shoot the moments around the pick-up
  const shots = [];
  for (let i = 0; i < 60; i++) {
    const st = await page.evaluate(() => { const a = window.app, g = a.game; const dz = g.stops.find((s) => s.kind === 'shop')?.s - g.p.s; return { dz, has: !!g.order, speed: g.speed }; });
    if (st.has && shots.length >= 6) break;
    if (st.dz < 16 && st.dz > -6) { await page.evaluate(() => window.app.advance(1 / 30, 1 / 30)); await page.waitForTimeout(60); await page.screenshot({ path: `${out}/${name}-shop-${String(shots.length).padStart(2, '0')}.png` }); shots.push(st.dz); }
    else await page.evaluate(() => window.app.advance(1 / 15, 1 / 30));
  }
  const taken = await page.evaluate(() => !!window.app.game.order);
  check(taken, `${name}: the order is taken when riding past the shop in the ${name} lane`);
  // the customer: carry the order past a customer on the far side, then on the near one
  for (const cside of process.env.NOCUSTOMERS ? [] : [side, -side]) {
    await page.evaluate(({ cside }) => {
      const a = window.app, g = a.game;
      g.stops = [{ id: 7100 + cside + 5, kind: 'customer', s: g.p.s + 70, lane: 1, side: cside, item: 0, done: false }];
      if (!g.order) a.advance(0);
    }, { cside });
    const cs = [];
    for (let i = 0; i < 80; i++) {
      const st = await page.evaluate(() => { const g = window.app.game; const c = g.stops.find((s) => s.kind === 'customer'); return { dz: c.s - g.p.s, done: c.done }; });
      if (st.done && cs.length >= 5) break;
      if (st.dz < 12 && st.dz > -4) { await page.evaluate(() => window.app.advance(1 / 30, 1 / 30)); await page.waitForTimeout(60); await page.screenshot({ path: `${out}/${name}-customer${cside > 0 ? 'R' : 'L'}-${String(cs.length).padStart(2, '0')}.png` }); cs.push(st.dz); }
      else await page.evaluate(() => window.app.advance(1 / 15, 1 / 30));
    }
    const delivered = await page.evaluate(() => window.app.game.deliveries);
    check(delivered > 0, `${name}: the customer on the ${cside > 0 ? 'right' : 'left'} gets the order`);
    if (cside === side) {
      // take another order for the second customer
      await page.evaluate(({ lane, side }) => { const g = window.app.game; g.stops = [{ id: 7300 + lane, kind: 'shop', s: g.p.s + 30, lane: g.p.lane, side: g.p.lane === 0 ? -1 : 1, item: 1, done: false }]; }, { lane, side });
      for (let i = 0; i < 40 && !(await page.evaluate(() => !!window.app.game.order)); i++) await page.evaluate(() => window.app.advance(1 / 15, 1 / 30));
    }
  }
}
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join('|') : 'no console errors');
if (errors.length || fails.length) process.exit(1);

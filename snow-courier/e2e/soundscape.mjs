// Measures the new sound layers in a real browser (RMS of the master output): the snow under the tyres, the town's hum,
// the harbour, the echo in a tunnel, the roadside voices. Everything is compared with a quiet baseline.
import { launch } from './browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, streak: { last: '2099-01-01', count: 1 } })));
await page.goto(process.argv[2] ?? 'http://localhost:5173/?q=3');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const r = await page.evaluate(async () => {
  window.app.manual = true; // the game loop must not steer the sound while we measure
  const a = window.app.audio;
  a.unlock();
  a.setMuted(false);
  a.setMusicEnabled(false);
  a.setSfxEnabled(true);
  const wait = (ms) => new Promise((x) => setTimeout(x, ms));
  const peak = async (ms) => { let m = 0; for (let t = 0; t < ms; t += 20) { m = Math.max(m, a.level()); await wait(20); } return m; };
  const scene = (o) => a.setScene({ night: 0, downtown: false, place: 'village', tunnel: 0, storm: 0, speed: 30, intensity: 0, playing: true, ...o });
  const out = {};
  await wait(400);
  // silence: nothing playing
  scene({ playing: false }); a.setEngine(0, false);
  await wait(1500);
  out.silence = await peak(500);
  // snow under the tyres on its own: engine goes through the same call, so compare grounded with airborne (the engine stays, the crunch goes)
  scene({}); a.setEngine(32, true, true, false);
  await wait(1500);
  out.ground = await peak(600);
  a.setEngine(32, true, false, false);
  await wait(1500);
  out.air = await peak(600);
  a.setEngine(0, false);
  // the town
  scene({ place: 'downtown' });
  await wait(2500);
  out.city = await peak(700);
  scene({ place: 'village' });
  await wait(3000);
  out.village = await peak(500);
  scene({ place: 'harbor' });
  await wait(2500);
  out.harbor = await peak(700);
  scene({ playing: false });
  await wait(3000);
  // the echo of a tunnel: the same crash, the tail after the dry sound is over
  const tail = async (tunnel) => {
    scene({ tunnel, playing: true, speed: 0 });
    await wait(1200);
    a.crash();
    await wait(850);
    const m = await peak(500);
    scene({ playing: false });
    await wait(2500);
    return m;
  };
  out.dryTail = await tail(0);
  out.wetTail = await tail(1);
  // the roadside voices (panned): each must be audible
  const voice = async (name) => { a[name](0.7); return peak(900); };
  out.dog = await voice('dogBark'); await wait(1200);
  out.horn = await voice('carHorn'); await wait(1200);
  out.plow = await voice('plowHorn'); await wait(2500);
  out.throw = await voice('throwWhoosh'); await wait(800);
  out.bell = await voice('pickup'); await wait(1500);
  return out;
});
// in a real run: each noisy obstacle makes its sound once as the rider comes up to it (and a plain one does not)
const heard = await page.evaluate(async () => {
  window.app.manual = false;
  const a = window.app;
  a.startRun(); a.ui.hideHint();
  const count = { dogBark: 0, carHorn: 0, plowHorn: 0 };
  for (const n of Object.keys(count)) { const orig = a.audio[n].bind(a.audio); a.audio[n] = (...x) => { count[n]++; orig(...x); }; }
  const g = a.game; g.freezeTrack = true; g.pickups = []; g.stops = []; g.droneDueS = 1e9; g.p.s = 60; g.speed = 20;
  g.obstacles = [
    { id: 9101, kind: 'dog', lane: 0, x: -3, s: 150, variant: 0, dyn: { dx: -10, ds: 0, trig: 36 } },
    { id: 9102, kind: 'crosscar', lane: 2, x: 3, s: 175, variant: 0, dyn: { dx: 15, ds: 0, trig: 34 } },
    { id: 9103, kind: 'plow', lane: 1, x: 0, s: 190, variant: 0 },
    { id: 9104, kind: 'sedan', lane: 1, x: 0, s: 120, variant: 0 },
  ];
  // far away: silent; then walk the rider up to them (nothing on the road is in the way: they are in other lanes of the walk)
  g.p.s = 60; a.advance(0.3);
  const far = { ...count };
  const sedan = g.obstacles.find((o) => o.id === 9104);
  if (sedan) sedan.s = 1e6; // out of the way, but still on the list
  g.p.s = 100; a.advance(0.3); // dog 50 m ahead, plough 90 m ahead
  g.p.s = 118; a.advance(0.3); // crossing car 57 m ahead, plough 72 m
  g.p.s = 125; a.advance(0.6); // everything again: still once each
  count.far = far.dogBark + far.carHorn + far.plowHorn;
  return { ...count, at: g.p.s };
});
r.heard = heard;
console.log(JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
const fails = [];
if (r.silence > 0.002) fails.push('not silent when idle');
if (!(r.ground > r.air * 1.05)) fails.push('no extra sound for snow under the tyres');
if (!(r.city > r.village * 1.5 && r.city > 0.004)) fails.push('city hum missing');
if (!(r.harbor > r.village * 1.5 && r.harbor > 0.004)) fails.push('harbour water missing');
if (!(r.wetTail > r.dryTail * 2)) fails.push('tunnel echo missing');
for (const k of ['dog', 'horn', 'plow', 'throw', 'bell']) if (!(r[k] > 0.01)) fails.push(k + ' inaudible');
if (heard.dogBark !== 1 || heard.carHorn !== 1 || heard.plowHorn !== 1 || heard.far !== 0) fails.push('obstacle sounds: ' + JSON.stringify(heard));
console.log(fails.length ? 'FAIL: ' + fails.join('; ') : 'soundscape ok', errors.length ? 'ERRORS ' + errors.join('|') : 'no errors');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);

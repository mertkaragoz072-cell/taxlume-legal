// Renders a set of hand-built situations to PNGs for visual review.
// node e2e/scenes.mjs [outDir] [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';

const out = process.argv[2] ?? 'e2e/out/scenes';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });

const run = (fn, ...a) => page.evaluate(fn, ...a);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

/** Starts a fresh run with a hand-placed layout. */
async function scene(name, { s = 0, obstacles = [], pickups = [], sec = 1.2, lane, extra = '' }) {
  await run(
    ({ s, obstacles, pickups, lane, extra }) => {
      const a = window.app;
      a.profile.runs = 9;
      a.startRun();
      a.ui.hideHint();
      const g = a.game;
      g.p.s = s;
      g.obstacles = obstacles.map((o, i) => ({ id: 9000 + i, lane: 1, variant: 0, ...o }));
      g.pickups = pickups.map((c, i) => ({ id: 9500 + i, taken: false, y: 0.95, ...c }));
      if (lane !== undefined) { g.p.lane = lane; g.p.x = (lane - 1) * 3; }
      g.speed = 20;
      g.freezeTrack = true;
      if (extra) eval(extra);
    },
    { s, obstacles, pickups, lane, extra },
  );
  await run((sec) => window.app.advance(sec), sec);
  await shot(name);
  console.log('shot', name);
}

const L = (lane) => (lane - 1) * 3;
await shot('00-loaded');
await scene('01-village-cars', {
  obstacles: [
    { kind: 'sedan', lane: 0, x: L(0), s: 34, variant: 0 },
    { kind: 'suv', lane: 2, x: L(2), s: 40, variant: 3 },
    { kind: 'barrier', lane: 1, x: L(1), s: 30, variant: 0 },
    { kind: 'snowman', lane: 0, x: L(0), s: 52, variant: 0 },
    { kind: 'sedan', lane: 1, x: L(1), s: 56, variant: 5 },
  ],
  pickups: [0, 1, 2, 3, 4].map((i) => ({ x: L(2), s: 14 + i * 2.4 })),
});
await scene('02-downtown', {
  s: 500,
  obstacles: [
    { kind: 'van', lane: 0, x: L(0), s: 540, variant: 4 },
    { kind: 'sedan', lane: 2, x: L(2), s: 536, variant: 1 },
    { kind: 'truck', lane: 1, x: L(1), s: 560, variant: 2 },
  ],
});
await scene('03-ramp-air', {
  obstacles: [
    { kind: 'ramp', lane: 1, x: 0, s: 22, variant: 0 },
    { kind: 'sedan', lane: 1, x: 0, s: 34, variant: 1 },
    { kind: 'suv', lane: 0, x: L(0), s: 30, variant: 6 },
  ],
  pickups: [0, 1, 2, 3, 4, 5].map((i) => ({ x: 0, s: 28 + i * 3, y: 3.8 - Math.abs(i - 2.5) * 0.5 })),
  sec: 1.05,
});
await scene('04-arch', {
  obstacles: [{ kind: 'arch', lane: 1, x: 0, s: 26, variant: 0 }],
  pickups: [0, 1, 2, 3].map((i) => ({ x: 0, s: 18 + i * 2.4, y: 0.65 })),
  sec: 0.2,
});
await scene('05-grandma', {
  s: 780,
  obstacles: [
    { kind: 'crosswalk', lane: 1, x: 0, s: 805, variant: 0 },
    { kind: 'grandma', lane: 2, x: L(2), s: 805, variant: 0 },
    { kind: 'grandma', lane: 0, x: L(0), s: 806, variant: 1 },
  ],
  sec: 0.3,
});
await scene('06-crash', {
  obstacles: [{ kind: 'sedan', lane: 1, x: 0, s: 18, variant: 2 }],
  sec: 1.0,
});
await run(() => window.app.advance(1.2));
await shot('07-gameover');
await run(() => { window.app.phase === 'dead' && window.app.toMenu(); window.app.startRun(); window.app.ui.hideHint(); window.app.advance(1); window.app.pause(); });
await shot('08-pause');
await browser.close();
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors');

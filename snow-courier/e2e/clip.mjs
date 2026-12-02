// The highlight clip: replays the end of a run from its log, records the canvas and the sound, and shares the file.
// Also the picture card. node e2e/clip.mjs [baseUrl]
import { mkdirSync, statSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/clip';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, totalCoins: 500, streak: { last: '2099-01-01', count: 1 } })));
await page.goto(`${base}?q=2&adms=600`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
const tap = async (sel) => {
  const box = await page.locator(sel).first().boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};

await page.evaluate(() => { const a = window.app; a.startRun(); a.ui.hideHint(); a.autopilot = new window.Autopilot(); a.advance(40); });
const live = await page.evaluate(() => { const g = window.app.game; return { dist: Math.round(g.distance), score: g.score, steps: g.steps, state: g.state }; });
await page.evaluate(() => { const a = window.app; const g = a.game; a.autopilot = null; g.power = { magnet: 0, shield: 0, turbo: 0 }; g.invuln = 0; g.obstacles.push({ id: 99001, kind: 'truck', lane: g.p.lane, x: g.p.x, s: g.p.s + 14, variant: 0 }); a.advance(3); });
await page.waitForSelector('#revive', { state: 'visible', timeout: 6000 });
await tap('#btnNoRevive');
await page.waitForSelector('#over', { state: 'visible', timeout: 8000 });
await page.waitForTimeout(600); // the card pops in
check('a finished run keeps its replay log', await page.evaluate(() => !!window.app.lastLog && window.app.lastLog.steps === window.app.game.steps && window.app.lastLog.cmds.length >= 0), `${live.dist} m`);
check('the card offers a clip', /clip/i.test(await page.locator('#btnShare').textContent()));
const range = await page.evaluate(() => window.app.lastClip);
check('the clip is the last ~9 seconds', range && range[1] - range[0] >= 120 * 8 && range[1] - range[0] <= 120 * 9 + 2, JSON.stringify(range));

// a real-time replay (the loop runs on requestAnimationFrame again)
await page.evaluate(() => { window.app.manual = false; });
await tap('#btnShare');
await page.waitForTimeout(500);
check('the replay starts with the REC badge and hides the card', (await page.evaluate(() => window.app.phase)) === 'replay' && (await page.locator('#replay.show').count()) === 1 && !(await page.locator('#over').isVisible()));
await page.screenshot({ path: `${out}/replay.png` });
await page.waitForSelector('#replay.done', { timeout: 120000 });
const clip = await page.evaluate(() => { const r = window.app.replay; return r && { size: r.blob?.size ?? 0, type: r.blob?.type, mime: r.mime, steps: r.game.steps, to: r.to }; });
check('the replay ran to the end of the clip', clip.steps >= clip.to, JSON.stringify(clip));
check('a video was recorded', clip.size > 5000 && /^video\//.test(clip.type ?? ''), `${clip.size} bytes ${clip.type}`);
check('the share and close buttons appear', (await page.locator('#btnClipShare').isVisible()) && (await page.locator('#btnClipClose').isVisible()));
const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), tap('#btnClipShare')]);
const file = `${out}/${download.suggestedFilename()}`;
await download.saveAs(file);
check('sharing hands over a video file (a download where there is no share sheet)', /\.(webm|mp4)$/.test(file) && statSync(file).size === clip.size, `${download.suggestedFilename()} ${statSync(file).size} bytes`);
await tap('#btnClipClose');
await page.waitForSelector('#over', { state: 'visible', timeout: 5000 });
await page.waitForTimeout(600);
check('closing the clip returns to the game-over card', (await page.evaluate(() => window.app.phase)) === 'dead' && !(await page.locator('#replay').isVisible()));

// the replay is the same run: re-simulating it gives the very same score
const same = await page.evaluate(() => ({ replayed: window.runReplay(window.app.lastLog).score, live: window.app.game.score }));
check('the replay log reproduces the score exactly', same.replayed === same.live, JSON.stringify(same));

// the picture card
await page.evaluate(() => { window.app.manual = true; });
const [cardDl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.evaluate(() => window.app.shareCard())]);
await cardDl.saveAs(`${out}/card.png`);
check('the picture card is a PNG', cardDl.suggestedFilename() === 'snow-courier.png' && statSync(`${out}/card.png`).size > 20000, `${statSync(`${out}/card.png`).size} bytes`);

check('no console errors or exceptions', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);

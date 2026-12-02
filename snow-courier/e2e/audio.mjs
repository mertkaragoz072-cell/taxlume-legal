// Runs the synthesized audio graph in a real browser: every effect, all three carols, tempo and wind. Fails on any exception.
import { launch } from './browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(process.argv[2] ?? 'http://localhost:5173/?q=3');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const out = await page.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const peak = async (ms) => { let m = 0; for (let t = 0; t < ms; t += 25) { m = Math.max(m, window.app.audio.level()); await wait(25); } return m; };
  window.app.manual = true; // stop the game loop from steering the music while we do
  const a = window.app.audio;
  a.unlock();
  a.setMuted(false);
  a.startMusic();
  const names = ['coin', 'jump', 'lane', 'duck', 'bump', 'launch', 'crash', 'click', 'record', 'power', 'powerEnd', 'shieldBreak', 'smash', 'nearMiss', 'trick', 'buy', 'pickup', 'deliver', 'mission', 'droneWarn', 'droneIn', 'jostle'];
  for (const n of names) a[n]();
  a.droneBomb(true); a.droneBomb(false); a.droneEnd(true); a.droneEnd(false); a.gift(false); a.gift(true);
  a.setMusicEnabled(false); a.setSfxEnabled(false); a.setMusicEnabled(true); a.setSfxEnabled(true);
  const stream = a.captureStream();
  a.land(true); a.land(false); a.trickLand(3); a.comboUp(3);
  const seen = new Set();
  for (const sc of [{ night: 0, downtown: false }, { night: 0, downtown: true }, { night: 1, downtown: false }]) {
    a.setScene({ ...sc, storm: 0.6, speed: 30, intensity: 0.9, playing: true });
    a.setEngine(30, true);
    await new Promise((r) => setTimeout(r, 1200));
    seen.add(a.song);
  }
  // the new voices of the road and the places
  for (const n of ['dogBark', 'carHorn', 'plowHorn']) { a[n](-0.8); a[n](0.8); a[n](); }
  for (const n of ['foghorn', 'iceSing', 'throwWhoosh']) a[n]();
  for (const place of ['village', 'downtown', 'lake', 'harbor']) a.setScene({ night: 0, downtown: place === 'downtown', place, tunnel: 0, storm: 0, speed: 30, intensity: 0, playing: true });
  a.setEngine(30, true, false, true); a.setEngine(30, true, true, false);
  const state = a.ctx.state;
  a.setPaused(true); a.setPaused(false); a.suspend(); a.wake(); a.stopMusic();
  return { state, songs: [...seen] };
});
console.log(JSON.stringify(out), errors.length ? 'ERRORS ' + errors.join('|') : 'no errors');
if (out.state !== 'running' || out.songs.length !== 3) { console.log('FAIL: audio did not run / carols did not switch'); process.exit(1); }
await browser.close();
process.exit(errors.length ? 1 : 0);

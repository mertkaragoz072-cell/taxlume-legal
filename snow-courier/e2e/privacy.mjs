// The ad "privacy options" row: hidden in a browser, shown when the native app asks for it, and a tap reaches the app.
import { launch } from './browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
// pretend to be the native shell: record what the game posts to it
await page.addInitScript(() => {
  window.__posted = [];
  window.ReactNativeWebView = { postMessage: (m) => window.__posted.push(JSON.parse(m)) };
});
await page.goto(process.argv[2] ?? 'http://localhost:5173/?q=3');
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
const has = () => page.evaluate(() => !!document.querySelector('#settingsList [data-key="privacyOptions"]'));
await page.click('#btnSettings');
await page.waitForTimeout(300);
check(!(await has()), 'no privacy row while the app has not asked for it');
await page.click('#btnSettingsClose');
await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'privacyOptions', required: true }) })));
await page.click('#btnSettings');
await page.waitForTimeout(300);
check(await has(), 'the privacy row is there once the app asks for it');
await page.click('#settingsList [data-key="privacyOptions"]');
const posted = await page.evaluate(() => window.__posted.filter((m) => m.type === 'privacyOptions').length);
check(posted === 1, `a tap tells the app to open the form (${posted})`);
await page.screenshot({ path: 'e2e/out/privacy-settings.png' });
await page.click('#btnSettingsClose');
await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'privacyOptions', required: false }) })));
await page.click('#btnSettings');
await page.waitForTimeout(300);
check(!(await has()), 'and it goes away when no longer required');
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);

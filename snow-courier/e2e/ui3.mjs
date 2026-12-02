// Screens added with the second feature batch: menu banner, settings, daily challenge, garage tabs, bonus calendar, gift box.
// node e2e/ui3.mjs [baseUrl]
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/';
const out = 'e2e/out/ui3';
mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'tr-TR' });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('snowcourier.profile', JSON.stringify({ runs: 9, tutorial: true, totalCoins: 5000, best: 4200, gifts: 2 }));
});
await page.goto(`${base}?q=0`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await page.waitForTimeout(600);
const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); };
await shot('0-streak');
await page.click('#btnStreakClaim');
await page.waitForTimeout(1800);
await shot('1-menu');
await page.click('#btnSettings'); await shot('2-settings');
await page.evaluate(() => { document.querySelector('#settingsList').scrollTop = 9999; }); await shot('2b-settings-bottom');
await page.click('#btnSettingsClose');
await page.click('#btnDaily'); await shot('3-daily'); await page.click('#btnDailyClose');
await page.click('#btnGarage'); await shot('4-garage-outfits');
await page.click('[data-tab="companions"]'); await shot('5-garage-companions');
await page.click('[data-tab="upgrades"]'); await shot('6-garage-upgrades');
await page.click('#btnGarageClose');
await page.click('#btnGift'); await page.click('#btnGiftOpen'); await shot('7-gift'); await page.click('#btnGiftClose');
await page.click('#btnBoard'); await shot('8-board'); await page.click('[data-tab="world"]'); await shot('9-board-world'); await page.click('#btnBoardClose');
await browser.close();
console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'no console errors');

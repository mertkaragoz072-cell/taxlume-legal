import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

/**
 * Launches Chromium with software WebGL (SwiftShader) so the game renders on
 * machines without a GPU, e.g. CI and this sandbox. Set CHROMIUM_PATH to use a
 * specific binary; otherwise Playwright's own download is used.
 */
export async function launch() {
  const candidates = [process.env.CHROMIUM_PATH, '/opt/pw-browsers/chromium'].filter(Boolean);
  const executablePath = candidates.find((p) => existsSync(p));
  return chromium.launch({
    executablePath,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'],
  });
}

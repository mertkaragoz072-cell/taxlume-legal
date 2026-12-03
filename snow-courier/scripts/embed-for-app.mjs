// Puts the single-file web build where the Expo shell bundles it as an asset (app/assets/game.html, generated, not committed).
//   npm run build && npm run embed
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../dist/index.html');
const target = resolve(here, '../app/assets/game.html');
mkdirSync(dirname(target), { recursive: true });
// The shell loads the game from disk (an asset), not as a string: the build is tens of megabytes.
copyFileSync(source, target);
console.log(`copied the ${(statSync(target).size / 1024 / 1024).toFixed(1)} MiB game to ${target}`);

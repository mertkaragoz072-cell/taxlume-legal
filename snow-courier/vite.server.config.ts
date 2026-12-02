import { defineConfig } from 'vite';

// Bundles the simulation into one dependency-free ES module for the online-board edge function:
//   npm run server:build  ->  server/functions/_shared/verify.js
export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'server/functions/_shared',
    emptyOutDir: false,
    minify: false,
    lib: { entry: 'server/verify-entry.ts', formats: ['es'], fileName: () => 'verify.js' },
  },
});

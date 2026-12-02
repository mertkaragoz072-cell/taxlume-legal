import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The production build is ONE self-contained HTML file: it loads instantly from a
// WebView / file:// / any static host and needs no network at all.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    // public/models holds the source .glb files; they are embedded in the bundle (?inline), so dist must stay ONE file.
    copyPublicDir: false,
  },
  server: { host: true },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

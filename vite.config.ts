import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' so the build works under any GitHub Pages sub-path
export default defineConfig({
  base: './',
  plugins: [preact()],
  // three.js (~145 kB gzip) is its own lazily loaded chunk
  build: { chunkSizeWarningLimit: 700 },
  test: { environment: 'node' },
});

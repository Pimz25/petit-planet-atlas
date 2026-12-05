import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base './' so the build works under any GitHub Pages sub-path
export default defineConfig({
  base: './',
  plugins: [preact()],
  test: { environment: 'node' },
});

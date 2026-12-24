import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// emptyOutDir: true is the fix for the stale hashed-bundle bloat
// (423 asset files / ~172 MB accumulated in the repo). Every build
// wipes dist/ first, so only the current bundle is ever deployed.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});

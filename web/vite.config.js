import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Builds the tour into ../public next to the letter tool (app.html, app.js, style.css stay as they are).
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../public',
    emptyOutDir: false,
    assetsDir: 'tour-assets',
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1500,
  },
});

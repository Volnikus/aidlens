import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Builds the scroll tour into ../public/tour-assets with fixed names, so the hand-written
// public/index.html can load it; app.html, app.js and style.css stay as they are.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../public',
    emptyOutDir: false,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: 'src/main.jsx',
      output: { entryFileNames: 'tour-assets/tour.js', assetFileNames: 'tour-assets/tour[extname]' },
    },
  },
});

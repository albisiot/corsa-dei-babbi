import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// base './' rende la build funzionante sotto qualunque sottocartella di GitHub Pages.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react()],
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // I campionati CPU da 20 giocatori durano qualche secondo, di più su computer lenti.
    testTimeout: 30000,
  },
}));

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Le pool "forks" par défaut dépasse le délai de démarrage des workers sous Windows.
    pool: 'threads',
    // Les tests Playwright (e2e/) ne doivent pas être ramassés par vitest.
    exclude: ['**/node_modules/**', 'e2e/**'],
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
});

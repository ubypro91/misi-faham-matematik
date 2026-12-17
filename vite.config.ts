import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Klien dibina oleh Vite ke dist/; Worker (API + aset statik) dijalankan oleh wrangler.
// Mod dev: Vite (5173) memproksi /api ke `wrangler dev` (8787).
export default defineConfig({
  plugins: [react()],
  build: { sourcemap: false, outDir: 'dist' },
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false } } },
});

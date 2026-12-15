import { defineConfig } from 'vite';
export default defineConfig({
  base: process.env.VITE_BASE || '/shibuya-bigsight-taxi/',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
});

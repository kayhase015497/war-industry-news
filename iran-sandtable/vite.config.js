import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { outDir: '.vite-out', emptyOutDir: true, assetsInlineLimit: 1e9, chunkSizeWarningLimit: 9000, rollupOptions: { output: { inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: 'app[extname]' } } } });

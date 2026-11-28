import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: {
    outDir: '.vite-out', emptyOutDir: true, assetsInlineLimit: 100000000, cssCodeSplit: false, chunkSizeWarningLimit: 6000,
    rollupOptions: { output: { inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: 'app[extname]' } }
  }
});

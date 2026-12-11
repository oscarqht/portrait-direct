import { defineConfig } from 'vite';

// Build index.html as a browser app, independently of the native IIFE bundle.
export default defineConfig({
  build: { target: 'safari17', outDir: 'dist-web' },
});

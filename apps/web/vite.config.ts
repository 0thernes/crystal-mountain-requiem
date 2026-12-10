import { defineConfig } from 'vite';

const api = 'http://127.0.0.1:8787';

export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': api },
  },
  preview: {
    port: 4173,
    proxy: { '/api': api },
  },
  worker: { format: 'es' },
  css: {
    preprocessorOptions: {
      // Bootstrap 5 still uses Sass @import and legacy colour functions.
      scss: { quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'] },
    },
  },
  build: {
    target: 'es2023',
    sourcemap: true,
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three/ },
            { name: 'tone', test: /node_modules[\\/](tone|standardized-audio-context|automation-events)/ },
          ],
        },
      },
    },
  },
});

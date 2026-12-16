import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    // Only the lazy-loaded Three.js WebGL library chunk exceeds 500 kB; initial entry stays ~185 kB.
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three-vendor',
              test: /node_modules[\\/]three/,
            },
          ],
        },
      },
    },
  },
});

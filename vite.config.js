import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  resolve: { dedupe: ['three'] },
  server: { fs: { allow: ['.', '../3d/engine'] } },
})

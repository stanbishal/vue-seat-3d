import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// `vite` / `vite build --mode demo` -> demo site; `vite build` -> library
export default defineConfig(({ command, mode }) => ({
  plugins: [vue()],
  base: './',
  build: command === 'build' && mode !== 'demo'
    ? {
        lib: { entry: 'src/index.js', name: 'VueSeat3D', fileName: 'vue-seat-3d' },
        rollupOptions: {
          external: ['vue', /^three/],
          output: {
            exports: 'named',
            globals: (id) => (id === 'vue' ? 'Vue' : 'THREE'),
          },
        },
      }
    : { outDir: 'dist-demo' },
}))

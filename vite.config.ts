import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative URLs, so the build works at any GitHub Pages path whatever the repo is called.
  base: './',
  plugins: [svelte()],
  worker: { format: 'es' },
  // It loads its own WebAssembly file, which pre-bundling would break.
  optimizeDeps: { exclude: ['onnxruntime-web'] },
})

import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'

const aqui = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: [
      // el WebAssembly de LibreDWG (lector de .dwg): el paquete no exporta su ruta
      { find: /^libredwg-wasm(?=\?|$)/, replacement: aqui('./node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm') },
    ],
    preserveSymlinks: true,
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})

// Carga perezosa de rhino3dm (WebAssembly), como en gfit (src/io/rhino3dm.ts):
// en el navegador desde jsDelivr la primera vez que se abre un .3dm; en Node (pruebas) el paquete de npm.
import { SHAREPOINT, embebido } from './embebido.ts'

const VERSION = '8.17.0'
const CDN_URL = `https://cdn.jsdelivr.net/npm/rhino3dm@${VERSION}/rhino3dm.module.min.js`

/* eslint-disable @typescript-eslint/no-explicit-any */
let cache: Promise<any> | null = null
const isNode = (): boolean => !!(globalThis as any).process?.versions?.node && typeof (globalThis as any).window === 'undefined'

export function loadRhino3dm(): Promise<any> {
  if (!cache) {
    cache = (async () => {
      if (SHAREPOINT) {
        // sin red: el módulo va en el bundle y el .wasm horneado en el HTML (ver io/embebido.ts)
        const [mod, wasmBinary] = await Promise.all([import('campus-rhino3dm'), embebido('campus-wasm-3dm')])
        if (!wasmBinary) throw new Error('este HTML no trae el lector de .3dm')
        return await mod.default({ wasmBinary, locateFile: (f: string) => f })
      }
      // el nombre se arma en tiempo de ejecución para que el bundler no intente empaquetar la versión de Node
      const specifier = isNode() ? ['rhino', '3dm'].join('') : CDN_URL
      const mod = await import(/* @vite-ignore */ specifier)
      const init = mod.default ?? mod
      return await init()
    })().catch((e) => {
      cache = null
      throw new Error(`No se pudo cargar el lector de .3dm; revisa la conexión a internet (${e instanceof Error ? e.message : String(e)}).`)
    })
  }
  return cache
}

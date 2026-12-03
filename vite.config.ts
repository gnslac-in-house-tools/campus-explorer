import { defineConfig, type Plugin } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { execFileSync } from 'node:child_process'
import react from '@vitejs/plugin-react'

const aqui = (p: string) => fileURLToPath(new URL(p, import.meta.url))

/** Sirve la carpeta `_entrada/` (archivos de entrada por defecto: .3dm, .dwg/.dxf, .xlsx) en /_entrada/ y la copia al build. */
const entrada = (): Plugin => {
  const dir = aqui('./_entrada')
  return {
    name: 'campus-entrada',
    configureServer(server) {
      server.middlewares.use('/_entrada', (req, res, next) => {
        const file = path.join(dir, decodeURIComponent((req.url ?? '/').split('?')[0]))
        if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return next()
        res.setHeader('Cache-Control', 'no-cache')
        fs.createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      const out = aqui('./dist/_entrada')
      if (fs.existsSync(dir)) fs.cpSync(dir, out, { recursive: true })
    },
  }
}

/** WebAssembly que el build de SharePoint mete en el HTML (gzip + base64), con el id que lee src/io/embebido.ts. */
const WASM_EMBEBIDO: Record<string, string> = {
  'campus-wasm-3dm': './node_modules/rhino3dm/rhino3dm.wasm',
  'campus-wasm-dwg': './node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm',
}

/**
 * xz (la mitad que gzip para el WebAssembly; la vista previa de SharePoint no abre HTML de más de ~5 MB), con la
 * herramienta `xz` del sistema (Git Bash en Windows, cualquier Linux). Si no está, gzip.
 */
function comprimir(bytes: Buffer): { codec: 'gzip' | 'xz'; b64: string } {
  try {
    const xz = execFileSync('xz', ['--format=xz', '--check=crc32', '--lzma2=preset=9e,dict=16MiB', '-c'], { input: bytes, maxBuffer: 256 * 1024 * 1024 })
    return { codec: 'xz', b64: xz.toString('base64') }
  } catch {
    console.warn('[campus] sin xz: el WebAssembly va en gzip y el HTML puede pasar de 5 MB')
    return { codec: 'gzip', b64: zlib.gzipSync(bytes, { level: 9 }).toString('base64') }
  }
}

/**
 * El pegamento de Emscripten de rhino3dm y LibreDWG arma la URL de su .wasm con `new URL('x.wasm', import.meta.url)`.
 * Vite lo tomaría como un asset y, en el build de SharePoint, lo metería en el HTML sin comprimir (12 MB el de
 * LibreDWG); y dentro del iframe blob: de SharePoint esa URL ni siquiera se puede construir. Ahí el binario llega por
 * `wasmBinary` (ver src/io/embebido.ts), así que la URL se reemplaza por una que nunca se pide.
 */
const sinUrlDeWasm = (): Plugin => ({
  name: 'campus-sin-url-de-wasm',
  enforce: 'pre',
  transform(code, id) {
    if (!/rhino3dm\.module|libredwg-web[\\/]wasm[\\/]libredwg-web\.js/.test(id)) return null
    return { code: code.replace(/new URL\(\s*["'][\w.-]+\.wasm["']\s*,\s*import\.meta\.url\s*\)/g, 'new URL("data:application/wasm,")'), map: null }
  },
})

/**
 * Arranca el JS de la app, que va en gzip dentro de <script id="campus-app">: lo descomprime y lo inserta como módulo.
 * La vista previa de SharePoint pone un nonce a cada <script> del archivo y su CSP rechaza los que no lo traen, así
 * que el módulo nuevo copia ese nonce.
 */
const CARGADOR = `
const el = document.getElementById('campus-app')
try {
  const gz = Uint8Array.from(atob(el.textContent.trim()), (c) => c.charCodeAt(0))
  const s = document.createElement('script')
  s.type = 'module'
  const nonce = [...document.scripts].find((x) => x.nonce)?.nonce
  if (nonce) s.nonce = nonce
  s.textContent = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
  el.remove()
  document.body.appendChild(s)
} catch (e) {
  document.getElementById('root').textContent = 'No se pudo arrancar el dashboard: ' + (e && e.message)
}`

/**
 * Build de SharePoint (`npm run build:sharepoint`): la vista previa de SharePoint corre el HTML en un iframe aislado
 * sin red (sin fetch, ni a archivos vecinos ni a CDN), así que todo va en UN archivo: JS y CSS en línea, los datos
 * horneados (scripts/hornear-datos.ts) y el WebAssembly de los lectores de .3dm y .dwg.
 */
const unArchivo = (): Plugin => ({
  name: 'campus-un-archivo',
  enforce: 'post',
  // sobre los archivos ya escritos: en generateBundle Vite todavía no reemplaza sus marcadores (__VITE_PRELOAD__)
  writeBundle(opciones) {
    const dir = opciones.dir ?? aqui('./dist-sharepoint')
    const leer = (n: string) => fs.readFileSync(path.join(dir, n), 'utf8')
    let doc = leer('index.html')
    const inlinados: string[] = []
    doc = doc.replace(/<link[^>]*href="\.\/([^"]+\.css)"[^>]*>/g, (_m, n: string) => {
      inlinados.push(n)
      return `<style>${leer(n)}</style>`
    })
    // el JS de la app va en gzip (2.2 → 0.9 MB) y lo arranca un cargador mínimo
    let app = ''
    doc = doc.replace(/<script([^>]*) src="\.\/([^"]+\.js)"([^>]*)><\/script>/g, (_m, _a, n: string) => {
      inlinados.push(n)
      app = zlib.gzipSync(fs.readFileSync(path.join(dir, n)), { level: 9 }).toString('base64')
      return `<script type="module">${CARGADOR}</script>`
    })
    for (const n of inlinados) fs.rmSync(path.join(dir, n))
    for (const sub of new Set(inlinados.map((n) => path.dirname(n)).filter((d) => d !== '.'))) {
      if (!fs.readdirSync(path.join(dir, sub)).length) fs.rmdirSync(path.join(dir, sub))
    }
    const bloques: { id: string; codec: 'gzip' | 'xz'; b64: string }[] = [
      { id: 'campus-app', codec: 'gzip', b64: app },
      { id: 'campus-datos', codec: 'gzip', b64: fs.readFileSync(aqui('./.cache/datos.b64'), 'utf8') },
    ]
    for (const [id, ruta] of Object.entries(WASM_EMBEBIDO)) bloques.push({ id, ...comprimir(fs.readFileSync(aqui(ruta))) })
    const extra = bloques.map(({ id, codec, b64 }) => `<script type="application/octet-stream" id="${id}" data-codec="${codec}">${b64}</script>`).join('\n')
    // el ÚLTIMO </body>: el JS ya en línea también contiene «</body>» (plantillas de SheetJS)
    const fin = doc.lastIndexOf('</body>')
    doc = `${doc.slice(0, fin)}${extra}\n${doc.slice(fin)}`
    fs.writeFileSync(path.join(dir, 'index.html'), doc)
  },
})

export default defineConfig(({ mode }) => {
  const sp = mode === 'sharepoint'
  const vacio = aqui('./src/io/vacio.ts')
  return {
    base: './',
    plugins: [react(), ...(sp ? [sinUrlDeWasm(), unArchivo()] : [entrada()])],
    resolve: {
      alias: sp
        ? [
            // el .wasm de LibreDWG va embebido, no como URL
            { find: /^libredwg-wasm(?=\?|$)/, replacement: vacio },
            // rhino3dm va en el bundle (en la web se baja del CDN): su versión de módulo ES para navegador
            { find: /^campus-rhino3dm$/, replacement: aqui('./node_modules/rhino3dm/rhino3dm.module.min.js') },
            // solo los pide en Node
            { find: /^ws$/, replacement: vacio },
          ]
        : [
            // el WebAssembly de LibreDWG (lector de .dwg): el paquete no exporta su ruta
            { find: /^libredwg-wasm(?=\?|$)/, replacement: aqui('./node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm') },
            { find: /^campus-rhino3dm$/, replacement: vacio },
          ],
      preserveSymlinks: true,
    },
    build: sp
      ? {
          outDir: 'dist-sharepoint',
          assetsInlineLimit: () => true,
          cssCodeSplit: false,
          modulePreload: false,
          rollupOptions: { output: { inlineDynamicImports: true } },
        }
      : undefined,
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  }
})

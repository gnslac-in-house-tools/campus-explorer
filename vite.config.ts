import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { promises as fs } from 'node:fs'
import fsSync from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

const aqui = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Solo en desarrollo y solo si CAMPUS_CARPETA apunta a un directorio: lo sirve en /_carpeta/ para probar la
// carpeta de datos sin el diálogo nativo del navegador. Solo primer nivel; solo se escriben .json (y el .xlsx de
// «Exportar User Text»).
function campusCarpetaDev(): Plugin {
  return {
    name: 'campus-carpeta-dev',
    apply: 'serve',
    configureServer(server) {
      const raiz = process.env.CAMPUS_CARPETA
      if (!raiz) return
      const dir = path.resolve(raiz)
      // los casilleros (archivos de entrada fuera de la carpeta) por su ruta completa: solo lectura, solo .3dm y .xlsx
      server.middlewares.use('/_ruta', (req, res) => {
        void (async () => {
          const u = new URL(req.url ?? '/', 'http://localhost')
          const ruta = u.searchParams.get('p') ?? ''
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          if (req.method !== 'GET' || !path.isAbsolute(ruta) || !/\.(3dm|xlsx)$/i.test(ruta)) {
            res.statusCode = 400
            return res.end('Ruta no válida')
          }
          try {
            const st = await fs.stat(ruta)
            if (u.searchParams.has('info')) {
              res.setHeader('Content-Type', 'application/json')
              return res.end(JSON.stringify({ nombre: path.basename(ruta), tamano: st.size, fecha: st.mtimeMs }))
            }
            res.setHeader('Content-Type', 'application/octet-stream')
            res.end(await fs.readFile(ruta))
          } catch (e) {
            const sinArchivo = (e as NodeJS.ErrnoException).code === 'ENOENT'
            res.statusCode = sinArchivo ? 404 : 500
            res.end(sinArchivo ? 'No existe' : String(e))
          }
        })()
      })
      server.middlewares.use('/_carpeta', (req, res) => {
        const fin = (codigo: number, cuerpo = '', tipo = 'text/plain; charset=utf-8') => {
          res.statusCode = codigo
          res.setHeader('Content-Type', tipo)
          res.end(cuerpo)
        }
        void (async () => {
          try {
            const u = new URL(req.url ?? '/', 'http://localhost')
            const metodo = req.method ?? 'GET'
            if (metodo === 'GET' && u.pathname === '/' && u.searchParams.has('listar')) {
              const lista = []
              for (const e of await fs.readdir(dir, { withFileTypes: true })) {
                if (!e.isFile()) continue
                const st = await fs.stat(path.join(dir, e.name))
                lista.push({ nombre: e.name, tamano: st.size, fecha: st.mtimeMs })
              }
              return fin(200, JSON.stringify(lista), 'application/json')
            }
            const nombre = decodeURIComponent(u.pathname.slice(1))
            if (!nombre || /\.\.|[/\\:\0]/.test(nombre)) return fin(400, 'Nombre no válido')
            const ruta = path.join(dir, nombre)
            if (metodo === 'GET') {
              res.statusCode = 200
              res.setHeader('Content-Type', 'application/octet-stream')
              return res.end(await fs.readFile(ruta))
            }
            if (metodo === 'PUT') {
              // el archivo de proyecto (y sus copias) y el Excel de «Exportar User Text»
              if (!nombre.toLowerCase().endsWith('.json') && nombre !== 'espacios-desde-3dm.xlsx') return fin(403, 'Solo se escriben archivos .json')
              const partes: Buffer[] = []
              for await (const p of req) partes.push(p as Buffer)
              // a un temporal y luego se renombra: una escritura fallida no deja el archivo a medias
              const temporal = `${ruta}.${process.pid}.tmp`
              try {
                await fs.writeFile(temporal, Buffer.concat(partes))
                await fs.rename(temporal, ruta)
              } catch (e) {
                await fs.rm(temporal, { force: true })
                throw e
              }
              return fin(204)
            }
            return fin(405, 'Método no permitido')
          } catch (e) {
            const sinArchivo = (e as NodeJS.ErrnoException).code === 'ENOENT'
            fin(sinArchivo ? 404 : 500, sinArchivo ? 'No existe' : String(e))
          }
        })()
      })
    },
  }
}

/**
 * Arranca el JS de la app, que va en gzip dentro de <script id="ce-app">: lo descomprime y lo inserta como módulo.
 * La vista previa de SharePoint pone un nonce a cada <script> del archivo y su CSP rechaza los que no lo traen, así
 * que el módulo nuevo copia ese nonce.
 */
const CARGADOR = `
const el = document.getElementById('ce-app')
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
  document.getElementById('root').textContent = 'No se pudo arrancar la app: ' + (e && e.message)
}`

/**
 * Build de un solo archivo (`npm run build:sharepoint`): la vista previa de SharePoint corre el HTML en un iframe
 * aislado sin red (ni archivos vecinos ni CDN), así que todo va en UN archivo: JS y CSS en línea y la carpeta de datos
 * que preparó scripts/hornear-carpeta.ts (.cache/carpeta.b64). Sin lector de .dwg (12 MB de WebAssembly).
 */
const unArchivo = (): Plugin => ({
  name: 'campus-un-archivo',
  enforce: 'post',
  // sobre los archivos ya escritos: en generateBundle Vite todavía no reemplaza sus marcadores (__VITE_PRELOAD__)
  writeBundle(opciones) {
    const dir = opciones.dir ?? aqui('./dist-sharepoint')
    const leer = (n: string) => fsSync.readFileSync(path.join(dir, n), 'utf8')
    let doc = leer('index.html')
    const inlinados: string[] = []
    doc = doc.replace(/<link[^>]*href="\.\/([^"]+\.css)"[^>]*>/g, (_m, n: string) => {
      inlinados.push(n)
      return `<style>${leer(n)}</style>`
    })
    let app = ''
    doc = doc.replace(/<script([^>]*) src="\.\/([^"]+\.js)"([^>]*)><\/script>/g, (_m, _a, n: string) => {
      inlinados.push(n)
      app = zlib.gzipSync(fsSync.readFileSync(path.join(dir, n)), { level: 9 }).toString('base64')
      return `<script type="module">${CARGADOR}</script>`
    })
    for (const n of inlinados) fsSync.rmSync(path.join(dir, n))
    for (const sub of new Set(inlinados.map((n) => path.dirname(n)).filter((d) => d !== '.'))) {
      if (!fsSync.readdirSync(path.join(dir, sub)).length) fsSync.rmdirSync(path.join(dir, sub))
    }
    const [codec, carpeta] = fsSync.readFileSync(aqui('./.cache/carpeta.b64'), 'utf8').split('\n')
    const extra = [
      `<script type="application/octet-stream" id="ce-app">${app}</script>`,
      `<script type="application/octet-stream" id="ce-carpeta" data-codec="${codec}">${carpeta}</script>`,
    ].join('\n')
    // el ÚLTIMO </body>: el JS ya en línea también contiene «</body>» (plantillas de SheetJS)
    const fin = doc.lastIndexOf('</body>')
    doc = `${doc.slice(0, fin)}${extra}\n${doc.slice(fin)}`
    fsSync.writeFileSync(path.join(dir, 'index.html'), doc)
  },
})

export default defineConfig(({ mode }) => {
  const sp = mode === 'sharepoint'
  const vacio = aqui('./src/io/vacio.ts')
  return {
    base: './',
    plugins: [react(), ...(sp ? [unArchivo()] : [campusCarpetaDev()])],
    resolve: {
      alias: sp
        ? [
            // sin lector de .dwg: su WebAssembly (12 MB) no cabe en la vista previa
            { find: /^libredwg-wasm(?=\?|$)/, replacement: vacio },
            { find: /^@mlightcad\/libredwg-web$/, replacement: vacio },
          ]
        : [
            // el WebAssembly de LibreDWG (lector de .dwg): el paquete no exporta su ruta
            { find: /^libredwg-wasm(?=\?|$)/, replacement: aqui('./node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm') },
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

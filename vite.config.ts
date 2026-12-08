import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { promises as fs } from 'node:fs'
import path from 'node:path'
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

export default defineConfig({
  base: './',
  plugins: [react(), campusCarpetaDev()],
  resolve: {
    alias: [
      // el WebAssembly de LibreDWG (lector de .dwg): el paquete no exporta su ruta
      { find: /^libredwg-wasm(?=\?|$)/, replacement: aqui('./node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm') },
    ],
    preserveSymlinks: true,
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})

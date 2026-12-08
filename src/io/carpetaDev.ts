// Carpeta de desarrollo: habla con el plugin de Vite `campus-carpeta-dev` (vite.config.ts), que sirve el
// directorio de la variable de entorno CAMPUS_CARPETA en /_carpeta/. Así se verifica en el navegador sin el
// diálogo nativo. Solo se importa con `import.meta.env.DEV`.
import type { ArchivoCarpeta, Carpeta } from './carpeta.ts'

const BASE = '/_carpeta/'
const url = (nombre: string) => BASE + encodeURIComponent(nombre)

export function carpetaDev(): Carpeta {
  const listar = async (): Promise<ArchivoCarpeta[]> => {
    const r = await fetch(`${BASE}?listar`)
    if (!r.ok) throw new Error('No hay carpeta de desarrollo: arranca Vite con CAMPUS_CARPETA=<ruta>')
    return (await r.json()) as ArchivoCarpeta[]
  }
  return {
    nombre: 'desarrollo',
    escribible: true,
    listar,
    async leer(nombre) {
      const r = await fetch(url(nombre))
      if (!r.ok) throw new Error(`No existe el archivo ${nombre}`)
      return r.arrayBuffer()
    },
    async fecha(nombre) {
      return (await listar()).find((a) => a.nombre === nombre)?.fecha ?? null
    },
    async escribir(nombre, datos) {
      const r = await fetch(url(nombre), { method: 'PUT', body: datos })
      if (!r.ok) throw new Error(`No se pudo escribir ${nombre} (${r.status})`)
    },
    async abrirRuta(ruta) {
      const q = `/_ruta?p=${encodeURIComponent(ruta)}`
      const r = await fetch(`${q}&info`)
      if (r.status === 404) return null
      if (!r.ok) throw new Error(`${ruta}: ${await r.text()}`)
      const info = (await r.json()) as ArchivoCarpeta
      return {
        ...info,
        async leer() {
          const b = await fetch(q)
          if (!b.ok) throw new Error(`No se pudo leer ${ruta} (${b.status})`)
          return b.arrayBuffer()
        },
      }
    },
  }
}

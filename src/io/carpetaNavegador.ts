// Carpeta real del usuario en el navegador: File System Access (Chrome y Edge, con escritura) o, donde no
// existe, un <input webkitdirectory> de solo lectura.
import type { ArchivoCarpeta, Carpeta } from './carpeta.ts'
import { guardarHandleCarpeta, handleCarpetaGuardado } from '../state/guardado.ts'

/** ¿Este navegador deja elegir una carpeta con escritura? (Chrome y Edge.) */
export const hayAccesoCarpeta: boolean = typeof window !== 'undefined' && 'showDirectoryPicker' in window

const SOLO_LECTURA = 'La carpeta es de solo lectura'

function carpetaDeHandle(dir: FileSystemDirectoryHandle, escribible: boolean): Carpeta {
  const archivo = async (nombre: string): Promise<File | null> => {
    try {
      return await (await dir.getFileHandle(nombre)).getFile()
    } catch (e) {
      if (e instanceof DOMException && (e.name === 'NotFoundError' || e.name === 'TypeMismatchError')) return null
      throw e
    }
  }
  return {
    nombre: dir.name,
    escribible,
    async listar(): Promise<ArchivoCarpeta[]> {
      const out: ArchivoCarpeta[] = []
      for await (const h of dir.values()) {
        if (h.kind !== 'file') continue
        const f = await (h as FileSystemFileHandle).getFile()
        out.push({ nombre: h.name, tamano: f.size, fecha: f.lastModified })
      }
      return out
    },
    async leer(nombre) {
      const f = await archivo(nombre)
      if (!f) throw new Error(`No existe el archivo ${nombre}`)
      return f.arrayBuffer()
    },
    async fecha(nombre) {
      return (await archivo(nombre))?.lastModified ?? null
    },
    async escribir(nombre, datos) {
      if (!escribible) throw new Error(SOLO_LECTURA)
      const w = await (await dir.getFileHandle(nombre, { create: true })).createWritable()
      try {
        await w.write(datos)
      } finally {
        await w.close()
      }
    },
  }
}

/** Abre el selector nativo de carpetas (con escritura) y guarda el handle para la próxima visita. Requiere un gesto del usuario. */
export async function abrirCarpeta(): Promise<Carpeta> {
  if (!hayAccesoCarpeta) throw new Error('Este navegador no permite elegir una carpeta con escritura')
  const dir = await window.showDirectoryPicker({ mode: 'readwrite' })
  await guardarHandleCarpeta(dir)
  return carpetaDeHandle(dir, true)
}

/**
 * Reabre la carpeta guardada. DEBE llamarse desde un gesto del usuario (clic): `requestPermission` lo exige.
 * Con permiso de escritura → escribible; si lo niega pero deja leer → solo lectura; si no → null.
 */
export async function reabrirCarpeta(): Promise<Carpeta | null> {
  const dir = await handleCarpetaGuardado()
  if (!dir) return null
  try {
    if ((await dir.queryPermission({ mode: 'readwrite' })) === 'granted') return carpetaDeHandle(dir, true)
    if ((await dir.requestPermission({ mode: 'readwrite' })) === 'granted') return carpetaDeHandle(dir, true)
    if ((await dir.requestPermission({ mode: 'read' })) === 'granted') return carpetaDeHandle(dir, false)
  } catch {
    /* handle caducado o carpeta que ya no existe */
  }
  return null
}

/** Nombre de la carpeta guardada, para ofrecer «Reabrir …» sin pedir permisos todavía. */
export async function nombreCarpetaGuardada(): Promise<string | null> {
  return (await handleCarpetaGuardado())?.name ?? null
}

/** Carpeta de solo lectura a partir de un `<input webkitdirectory>`: solo el primer nivel. */
export function carpetaDeArchivos(files: FileList): Carpeta {
  const lista = [...files]
  const ruta = (f: File) => f.webkitRelativePath || f.name
  const nombre = lista.map(ruta).find((r) => r.includes('/'))?.split('/')[0] ?? ''
  const primerNivel = new Map<string, File>()
  for (const f of lista) {
    const partes = ruta(f).split('/')
    if (partes.length <= 2) primerNivel.set(f.name, f)
  }
  return {
    nombre,
    escribible: false,
    async listar() {
      return [...primerNivel.values()].map((f) => ({ nombre: f.name, tamano: f.size, fecha: f.lastModified }))
    },
    async leer(n) {
      const f = primerNivel.get(n)
      if (!f) throw new Error(`No existe el archivo ${n}`)
      return f.arrayBuffer()
    },
    async fecha(n) {
      return primerNivel.get(n)?.lastModified ?? null
    },
    async escribir() {
      throw new Error(SOLO_LECTURA)
    },
  }
}

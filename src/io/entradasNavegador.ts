// Los casilleros en el navegador: el navegador no abre una ruta escrita, así que la app copia la ruta, abre el
// diálogo de archivos (donde se pega con Ctrl+V) y recuerda el archivo elegido. La próxima vez basta un clic para
// devolverle el permiso.
import type { ArchivoExterno, DefEntrada } from './entradas.ts'
import { limpiarRuta, nombreDeRuta, type RolEntrada } from '../engine/datos/proyecto.ts'
import { guardarHandleEntrada, handleEntradaGuardado } from '../state/guardado.ts'

export type EstadoEntrada =
  /** El casillero no tiene ruta. */
  | { estado: 'sin-ruta' }
  /** Hay ruta pero ningún archivo recordado para ella: hay que elegirlo. */
  | { estado: 'elegir' }
  /** Hay un archivo recordado: falta el clic que devuelve el permiso. */
  | { estado: 'permiso'; handle: FileSystemFileHandle }
  | { estado: 'ok'; archivo: ArchivoExterno; aviso?: string }
  | { estado: 'error'; mensaje: string }

/** ¿Este navegador deja elegir archivos y recordarlos? (Chrome y Edge.) */
export const hayAccesoArchivos: boolean = typeof window !== 'undefined' && 'showOpenFilePicker' in window

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function archivoDeHandle(h: FileSystemFileHandle): Promise<ArchivoExterno> {
  const f = await h.getFile()
  return {
    nombre: f.name,
    tamano: f.size,
    fecha: f.lastModified,
    // cada lectura toma la versión de hoy del archivo
    leer: async () => (await h.getFile()).arrayBuffer(),
  }
}

/** Aviso cuando el archivo elegido no se llama como dice la ruta. */
function avisoNombre(ruta: string, nombre: string): string | undefined {
  const esperado = nombreDeRuta(ruta)
  return esperado && esperado.toLowerCase() !== nombre.toLowerCase() ? `Elegiste «${nombre}»; la ruta dice «${esperado}».` : undefined
}

/** El estado de un casillero sin pedir nada al usuario (se puede llamar sin clic). */
export async function resolverEntrada(rol: RolEntrada, ruta: string): Promise<EstadoEntrada> {
  if (!limpiarRuta(ruta)) return { estado: 'sin-ruta' }
  const g = await handleEntradaGuardado(rol)
  if (!g || limpiarRuta(g.ruta) !== limpiarRuta(ruta)) return { estado: 'elegir' }
  try {
    const p = await g.handle.queryPermission({ mode: 'read' })
    if (p === 'granted') {
      const archivo = await archivoDeHandle(g.handle)
      return { estado: 'ok', archivo, aviso: avisoNombre(ruta, archivo.nombre) }
    }
    if (p === 'prompt') return { estado: 'permiso', handle: g.handle }
    return { estado: 'elegir' }
  } catch {
    // el archivo ya no existe o se movió
    return { estado: 'elegir' }
  }
}

/** Devuelve el permiso a un archivo recordado. DEBE llamarse desde un clic. */
export async function reconectarEntrada(ruta: string, handle: FileSystemFileHandle): Promise<EstadoEntrada> {
  try {
    if ((await handle.requestPermission({ mode: 'read' })) !== 'granted') return { estado: 'permiso', handle }
    const archivo = await archivoDeHandle(handle)
    return { estado: 'ok', archivo, aviso: avisoNombre(ruta, archivo.nombre) }
  } catch (e) {
    return { estado: 'error', mensaje: `No se pudo abrir el archivo recordado (${mensaje(e)}). Elígelo otra vez.` }
  }
}

/**
 * Copia la ruta (para pegarla en el diálogo con Ctrl+V) y abre el diálogo de archivos. DEBE llamarse desde un clic.
 * null si el usuario cancela.
 */
export async function elegirEntrada(def: DefEntrada, ruta: string): Promise<EstadoEntrada | null> {
  const r = limpiarRuta(ruta)
  if (r) await navigator.clipboard?.writeText(r).catch(() => undefined)
  let handle: FileSystemFileHandle
  try {
    ;[handle] = await window.showOpenFilePicker({
      id: `campus-${def.rol}`,
      types: [{ description: def.titulo, accept: { 'application/octet-stream': [def.extension] } }],
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null
    return { estado: 'error', mensaje: mensaje(e) }
  }
  await guardarHandleEntrada(def.rol, { ruta: r, handle })
  const archivo = await archivoDeHandle(handle)
  return { estado: 'ok', archivo, aviso: avisoNombre(r, archivo.nombre) }
}

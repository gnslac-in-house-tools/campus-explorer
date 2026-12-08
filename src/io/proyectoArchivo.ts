// Leer y guardar el archivo de proyecto en la carpeta, sin pisar lo que otra persona haya guardado.
import { ARCHIVO_PROYECTO, ErrorSoloLectura, type Carpeta } from './carpeta.ts'
import { escribirProyecto, leerProyecto, type Proyecto } from '../engine/datos/proyecto.ts'

/** null si la carpeta todavía no tiene archivo de proyecto. */
export async function cargarProyecto(c: Carpeta): Promise<{ proyecto: Proyecto; fecha: number } | null> {
  const fecha = await c.fecha(ARCHIVO_PROYECTO)
  if (fecha === null) return null
  const texto = new TextDecoder().decode(await c.leer(ARCHIVO_PROYECTO))
  return { proyecto: leerProyecto(texto), fecha }
}

export type Guardado = { ok: true; fecha: number } | { ok: false; motivo: 'cambio-externo' | 'solo-lectura'; mensaje?: string }

/**
 * Guarda el proyecto subiendo la revisión. `fechaLeida` es la fecha del archivo cuando se cargó
 * (null si no existía). Si cambió desde entonces, no escribe. Si el sistema no deja escribir (aunque la carpeta se
 * haya abierto con permiso del navegador), `motivo: 'solo-lectura'`.
 */
export async function guardarProyecto(c: Carpeta, p: Proyecto, fechaLeida: number | null): Promise<Guardado> {
  if (!c.escribible) return { ok: false, motivo: 'solo-lectura' }
  if ((await c.fecha(ARCHIVO_PROYECTO)) !== fechaLeida) return { ok: false, motivo: 'cambio-externo' }
  const nuevo: Proyecto = { ...p, revision: { ...p.revision, n: p.revision.n + 1, fecha: new Date().toISOString() } }
  try {
    await c.escribir(ARCHIVO_PROYECTO, escribirProyecto(nuevo))
  } catch (e) {
    if (e instanceof ErrorSoloLectura) return { ok: false, motivo: 'solo-lectura', mensaje: e.message }
    throw e
  }
  const fecha = await c.fecha(ARCHIVO_PROYECTO)
  return { ok: true, fecha: fecha ?? 0 }
}

const dos = (n: number) => String(n).padStart(2, '0')

/** Guarda «mi versión» al lado, sin tocar el archivo del equipo. Devuelve el nombre del archivo. */
export async function guardarCopia(c: Carpeta, p: Proyecto, ahora: Date): Promise<string> {
  const sello = `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())} ${dos(ahora.getHours())}${dos(ahora.getMinutes())}`
  const nombre = `campus-explorer.proyecto (copia ${sello}).json`
  await c.escribir(nombre, escribirProyecto(p))
  return nombre
}

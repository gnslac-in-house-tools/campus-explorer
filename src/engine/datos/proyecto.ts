// El archivo de proyecto: las recetas (madres, ramas, sub-ramas, ligas) y las decisiones de quien lo armó.
// Nunca guarda copias de filas de los Excel: solo llaves de fila.
import type { Params } from '../params.ts'
import type { ResultadoId } from './ligaId.ts'

export type { ResultadoId }

export type Rol =
  | 'id' | 'nombre' | 'categoria' | 'asientos' | 'vicerrectoria' | 'direccion' | 'cdDirectivo'
  | 'reservable' | 'validacion' | 'edificio' | 'nivel' | 'numEspacio' | 'tipoUso' | 'perfil'

export interface Madre { id: string; archivo: string; hoja: string; filaEncabezados: number; llaveFila: string | null; huella: string }
export interface Rama { id: string; madre: string; nombre: string; columnas: string[] }
export interface FiltroColumna { valores: string[]; vacias: boolean }
export interface Subrama { id: string; rama: string; nombre: string; filtros: Record<string, FiltroColumna>; filasOcultas: string[] }
export interface Capa { id: string; nombre: string; clase: 'caracteristicas' | 'conteo' }
export interface Llave { columna: string; propiedad: string; normalizacion: Record<string, string> }
/** id de espacio, campo, valor elegido */
export interface Decision { id: string; campo: string; valor: string }

// Marcador: la Tarea 11 lo reemplaza por el tipo del motor.
export interface ResultadoConteo { niveles?: unknown }

export interface Aprobacion<R> { fecha: string; autor: string; huellaDatos: string; llavesFilas: string[]; resultado: R }

export interface Liga {
  id: string; subrama: string; capa: string; tipo: 'id' | 'propiedades'
  llaves: Llave[]; llaveGranular: Llave | null; roles: Partial<Record<Rol, string>>; valorFlotante: string | null
  decisiones: Decision[]
  /** llaveFila → guids */
  multiEspacio: Record<string, string[]>
  aprobada: Aprobacion<ResultadoId> | Aprobacion<ResultadoConteo> | null
}

export interface Proyecto {
  version: 1
  modelo: { archivo: string; huella: string } | null
  madres: Madre[]; ramas: Rama[]; subramas: Subrama[]; capas: Capa[]; ligas: Liga[]
  parametros: Params | null
  revision: { n: number; fecha: string; autor: string }
}

export function proyectoVacio(): Proyecto {
  return {
    version: 1,
    modelo: null,
    madres: [],
    ramas: [],
    subramas: [],
    capas: [
      { id: 'espacios', nombre: 'Espacios', clase: 'caracteristicas' },
      { id: 'empleados', nombre: 'Empleados', clase: 'conteo' },
    ],
    ligas: [],
    parametros: null,
    revision: { n: 0, fecha: '', autor: '' },
  }
}

const NO_VALIDO = 'El archivo de proyecto no es válido:'

/** Lee y valida el texto de un archivo de proyecto. Lanza Error('El archivo de proyecto no es válido: …'). */
export function leerProyecto(texto: string): Proyecto {
  let crudo: unknown
  try {
    crudo = JSON.parse(texto)
  } catch {
    throw new Error(`${NO_VALIDO} no es JSON.`)
  }
  if (typeof crudo !== 'object' || crudo === null || Array.isArray(crudo)) throw new Error(`${NO_VALIDO} no es un objeto.`)
  const o = crudo as Record<string, unknown>
  if (o.version !== 1) throw new Error(`${NO_VALIDO} versión ${String(o.version)} no soportada (se esperaba 1).`)
  for (const campo of ['madres', 'ramas', 'subramas', 'capas', 'ligas']) {
    if (!Array.isArray(o[campo])) throw new Error(`${NO_VALIDO} falta la lista «${campo}».`)
  }
  if (typeof o.revision !== 'object' || o.revision === null || Array.isArray(o.revision)) {
    throw new Error(`${NO_VALIDO} falta la «revision».`)
  }
  return crudo as Proyecto
}

export function escribirProyecto(p: Proyecto): string {
  return JSON.stringify(p, null, 2)
}

export function nuevoId(prefijo: string): string {
  return `${prefijo}-${crypto.randomUUID().slice(0, 8)}`
}

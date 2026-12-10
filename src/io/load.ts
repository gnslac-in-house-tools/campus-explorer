// Arma el Dataset a partir de los archivos de la carpeta: modelo (.3dm), bases de edificios (.dwg/.dxf) y, si
// están, plantas.json y contexto.json. Las tablas de Excel no pasan por aquí: van por las madres del proyecto.
import type { Dataset, Outline, RawSpace } from '../engine/types.ts'
import type { FilaAreaUtil } from '../engine/areaUtil.ts'
import { fnv1a } from '../engine/datos/tabla.ts'
import { aOrigenLocal, read3dm } from './read3dm.ts'
import { contornosLocales, readBases } from './readDrawing.ts'
import { plantasLocales, type ArchivoPlantas } from './plantas.ts'
import { contextoLocal, type ArchivoContexto } from './contexto.ts'
import { recorridosLocales } from './recorridos.ts'
import type { ArchivoRecorridos } from '../engine/recorridos.ts'

export type Fuente = 'modelo' | 'bases'

export interface Partes {
  modelo?: { nombre: string; spaces: RawSpace[]; avisos: string[]; areaUtil?: FilaAreaUtil[] }
  bases?: { nombre: string; outlines: Outline[] }
  /** Plantas arquitectónicas alineadas (scripts/plantas/armar.ts), de plantas.json en la carpeta. */
  plantas?: ArchivoPlantas
  /** Plano de conjunto simplificado (scripts/plantas/contexto.ts), de contexto.json en la carpeta. */
  contexto?: ArchivoContexto
  /** Puntos y red peatonal (recorridos.json, o en desarrollo el modelo de distancias), en coordenadas de mundo. */
  recorridos?: ArchivoRecorridos
  /** Área útil por edificio y nivel: de la capa «Área útil» del modelo (engine/areaUtil.ts). */
  areaUtil?: { nombre: string; filas: FilaAreaUtil[] }
}

export async function leerParte(f: Fuente, nombre: string, bytes: ArrayBuffer): Promise<Partes> {
  if (f === 'modelo') {
    const m = await read3dm(bytes)
    return { modelo: { nombre, spaces: m.spaces, avisos: m.avisos, areaUtil: m.areaUtil } }
  }
  return { bases: { nombre, outlines: await readBases(nombre, bytes) } }
}

/**
 * Huella del modelo: FNV-1a sobre la lista ordenada `guid:ID` de sus espacios (ID = User Text «ID», o vacío).
 * No depende del orden de los objetos ni de la geometría: cambia si cambian los objetos o sus ID.
 */
export function huellaModelo(spaces: RawSpace[]): string {
  return fnv1a(spaces.map((s) => `${s.guid}:${s.attrs['ID'] ?? ''}`).sort().join('\n'))
}

/** Qué .3dm usar: el que guarda el proyecto si sigue en la carpeta; si no, el único. null = hay que preguntar. */
export function modeloAUsar(modelos: string[], guardado: string | null): string | null {
  if (guardado !== null && modelos.includes(guardado)) return guardado
  return modelos.length === 1 ? modelos[0] : null
}

/** Une las partes en un Dataset (coordenadas locales). Las huellas del modelo fijan el origen. */
export function dataset(p: Partes): Dataset | null {
  if (!p.modelo) return null
  // copia de las huellas: aOrigenLocal las traslada en su lugar
  const spaces = p.modelo.spaces.map((s) => ({ ...s, tris: [...s.tris] }))
  const origin = aOrigenLocal(spaces)
  const avisos = [...p.modelo.avisos]
  const outlines = p.bases ? contornosLocales(p.bases.outlines, origin) : []
  if (p.bases && !p.bases.outlines.length) avisos.push('El archivo de bases no tiene polilíneas cerradas')
  return {
    spaces,
    // las personas llegan con la capa «Empleados» (state/store.ts: conCapas)
    people: [],
    outlines,
    plantas: plantasLocales(p.plantas, origin),
    contexto: contextoLocal(p.contexto, origin),
    recorridos: p.recorridos ? recorridosLocales(p.recorridos, origin) : null,
    origin,
    fuentes: { modelo: p.modelo.nombre, bases: p.bases?.nombre },
    avisos,
    areaUtil: p.areaUtil ? { fuente: p.areaUtil.nombre, filas: p.areaUtil.filas } : null,
  }
}

/** Archivo de plantas del proyecto (opcional: sin él, el visor dibuja solo las huellas). */
export const ARCHIVO_PLANTAS = 'plantas.json'

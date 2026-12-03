// Arma el Dataset a partir de los tres archivos de entrada: modelo (.3dm), bases de edificios (.dwg/.dxf) y
// colaboradores (.xlsx). Por defecto los toma de la carpeta _entrada/ del proyecto.
import type { Dataset, Outline, RawPerson, RawSpace } from '../engine/types.ts'
import { aOrigenLocal, read3dm } from './read3dm.ts'
import { contornosLocales, readBases } from './readDrawing.ts'
import { readPeople } from './readPeople.ts'
import { embebido } from './embebido.ts'
import { plantasLocales, type ArchivoPlantas } from './plantas.ts'
import { contextoLocal, type ArchivoContexto } from './contexto.ts'

export type Fuente = 'modelo' | 'bases' | 'colaboradores'

export const ENTRADA: Record<Fuente, string> = {
  modelo: 'campus.3dm',
  bases: 'edificios_base.dxf',
  colaboradores: 'colaboradores.xlsx',
}

export const ACEPTA: Record<Fuente, string> = {
  modelo: '.3dm',
  bases: '.dwg,.dxf',
  colaboradores: '.xlsx,.xls',
}

/** A qué entrada corresponde un archivo, por su extensión. */
export function fuenteDe(nombre: string): Fuente | null {
  if (/\.3dm$/i.test(nombre)) return 'modelo'
  if (/\.(dwg|dxf)$/i.test(nombre)) return 'bases'
  if (/\.xlsx?$/i.test(nombre)) return 'colaboradores'
  return null
}

export interface Partes {
  modelo?: { nombre: string; spaces: RawSpace[]; avisos: string[] }
  bases?: { nombre: string; outlines: Outline[] }
  colaboradores?: { nombre: string; people: RawPerson[] }
  /** Plantas arquitectónicas alineadas (scripts/plantas/armar.ts). No se cargan a mano: vienen con el proyecto. */
  plantas?: ArchivoPlantas
  /** Plano de conjunto simplificado (scripts/plantas/contexto.ts). También viene con el proyecto. */
  contexto?: ArchivoContexto
}

export async function leerParte(f: Fuente, nombre: string, bytes: ArrayBuffer): Promise<Partes> {
  if (f === 'modelo') {
    const m = await read3dm(bytes)
    return { modelo: { nombre, spaces: m.spaces, avisos: m.avisos } }
  }
  if (f === 'bases') return { bases: { nombre, outlines: await readBases(nombre, bytes) } }
  return { colaboradores: { nombre, people: await readPeople(bytes) } }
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
    people: p.colaboradores?.people ?? [],
    outlines,
    plantas: plantasLocales(p.plantas, origin),
    contexto: contextoLocal(p.contexto, origin),
    origin,
    fuentes: { modelo: p.modelo.nombre, bases: p.bases?.nombre, colaboradores: p.colaboradores?.nombre },
    avisos,
  }
}

/** Archivo de plantas del proyecto (opcional: sin él, el visor dibuja solo las huellas). */
export const ARCHIVO_PLANTAS = 'plantas.json'

export async function bajar(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  return r.arrayBuffer()
}

/** Las partes horneadas en el HTML (build de SharePoint), o null fuera de él. */
export async function partesHorneadas(): Promise<Partes | null> {
  const bytes = await embebido('campus-datos')
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Partes) : null
}

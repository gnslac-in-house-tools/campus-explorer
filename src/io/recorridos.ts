// Modelo de distancias (.3dm) → recorridos.json: solo lo que usa la pestaña «Recorridos».
// - Capa «…_POINTS_WORKPLACE»: puntos de las bases de trabajo (y edificios que son destino), con su User Text.
// - Capa «…_POINTS_DESTINATION»: puntos exteriores (estacionamientos, salud, accesos), con su User Text.
// - Capa «…_WALK_NETWORK»: polilíneas de la red peatonal (los puntos sueltos de esa capa se ignoran).
// Cada punto se identifica por su User Text «RHINO_ID». El .3dm pesa decenas de MB; recorridos.json, unos KB: es lo
// que va a la carpeta del proyecto y dentro del HTML de SharePoint.
import type { ArchivoRecorridos, PuntoRecorrido } from '../engine/recorridos.ts'
import { loadRhino3dm } from './rhino.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */

export const ARCHIVO_RECORRIDOS = 'recorridos.json'

const CAPA_BASES = /POINTS_WORKPLACE$/i
const CAPA_DESTINOS = /POINTS_DESTINATION$/i
const CAPA_RED = /WALK_NETWORK$/i

/** Vértices de una curva: la polilínea si lo es; si no, la curva muestreada. */
function verticesDe(g: any): number[] | null {
  const pl = typeof g.tryGetPolyline === 'function' ? g.tryGetPolyline() : null
  const out: number[] = []
  if (pl && pl.count >= 2) {
    for (let i = 0; i < pl.count; i++) {
      const p = pl.get(i)
      out.push(p[0], p[1])
    }
    return out
  }
  if (typeof g.pointAt !== 'function' || !g.domain) return null
  const [t0, t1] = g.domain
  const n = 32
  for (let i = 0; i <= n; i++) {
    const p = g.pointAt(t0 + ((t1 - t0) * i) / n)
    out.push(p[0], p[1])
  }
  return out
}

/** Metros por unidad del modelo. */
function escalaDe(rh: any, doc: any): number {
  const u = doc.settings().modelUnitSystem
  const U = rh.UnitSystem
  if (u === U.Millimeters) return 0.001
  if (u === U.Centimeters) return 0.01
  if (u === U.Feet) return 0.3048
  if (u === U.Inches) return 0.0254
  return 1
}

export async function leerRecorridos3dm(bytes: ArrayBuffer, nombre: string): Promise<{ archivo: ArchivoRecorridos; avisos: string[] }> {
  const rh = await loadRhino3dm()
  const doc = rh.File3dm.fromByteArray(new Uint8Array(bytes))
  if (!doc) throw new Error(`${nombre}: no es un .3dm válido`)
  const k = escalaDe(rh, doc)
  const layers = doc.layers()
  const capas: string[] = []
  for (let i = 0; i < layers.count; i++) capas.push(String(layers.get(i).fullPath ?? layers.get(i).name ?? ''))
  const bases: PuntoRecorrido[] = []
  const destinos: PuntoRecorrido[] = []
  const red: number[][] = []
  const avisos: string[] = []
  let sinId = 0
  const objs = doc.objects()
  for (let i = 0; i < objs.count; i++) {
    const o = objs.get(i)
    const a = o.attributes()
    const capa = capas[a.layerIndex] ?? ''
    const g = o.geometry()
    const tipo = g?.constructor?.name
    if (CAPA_RED.test(capa)) {
      if (tipo === 'Point') continue
      const v = verticesDe(g)
      if (v) red.push(v.map((x) => x * k))
      continue
    }
    const destino = CAPA_DESTINOS.test(capa)
    if (!destino && !CAPA_BASES.test(capa)) continue
    if (tipo !== 'Point') continue
    const attrs: Record<string, string> = {}
    for (const [c, v] of a.getUserStrings() as [string, string][]) attrs[c] = String(v ?? '').trim()
    const id = attrs.RHINO_ID
    if (!id) {
      sinId++
      continue
    }
    const p = g.location
    ;(destino ? destinos : bases).push({ id, x: p[0] * k, y: p[1] * k, attrs })
  }
  if (!bases.length) avisos.push(`${nombre}: no hay puntos en una capa «…POINTS_WORKPLACE»`)
  if (!red.length) avisos.push(`${nombre}: no hay polilíneas en una capa «…WALK_NETWORK»`)
  if (sinId) avisos.push(`${nombre}: ${sinId} puntos sin «RHINO_ID» se ignoraron`)
  for (const l of [bases, destinos]) {
    const vistos = new Set<string>()
    for (const p of l) {
      if (vistos.has(p.id)) avisos.push(`${nombre}: «${p.id}» está repetido`)
      vistos.add(p.id)
    }
  }
  return { archivo: { formato: 'campus-recorridos/1', archivo: nombre, generado: new Date().toISOString(), bases, destinos, red }, avisos }
}

/** El archivo en coordenadas locales (las del Dataset: el origen es el centro de las huellas del modelo). */
export function recorridosLocales(a: ArchivoRecorridos, origin: [number, number]): ArchivoRecorridos {
  const [ox, oy] = origin
  const pt = (p: PuntoRecorrido) => ({ ...p, x: p.x - ox, y: p.y - oy })
  return { ...a, bases: a.bases.map(pt), destinos: a.destinos.map(pt), red: a.red.map((l) => l.map((v, i) => (i % 2 ? v - oy : v - ox))) }
}

/** El mismo contenido (sin la fecha de generación): para no reescribir recorridos.json si nada cambió. */
export const mismoRecorrido = (a: ArchivoRecorridos, b: ArchivoRecorridos | null | undefined): boolean =>
  !!b && JSON.stringify({ ...a, generado: '' }) === JSON.stringify({ ...b, generado: '' })

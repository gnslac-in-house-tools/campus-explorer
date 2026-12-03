// Un .3dm de Rhino → espacios crudos: por objeto, su User Text y la huella de su malla de render.
// Los objetos deben haberse guardado con mallas de render (Rhino las guarda al sombrear la vista); sin malla, el
// espacio se marca «sin geometría» y se reporta.
import { boundaryEdges, footprint } from '../engine/geometry.ts'
import type { RawSpace } from '../engine/types.ts'
import { loadRhino3dm } from './rhino.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Modelo3dm {
  /** Espacios en coordenadas de mundo (antes de trasladarlos al origen local). */
  spaces: RawSpace[]
  escala: number
  avisos: string[]
}

/** Metros por unidad del modelo (UnitSystem de Rhino). */
function escalaDe(rh: any, doc: any): number {
  const u = doc.settings().modelUnitSystem
  const U = rh.UnitSystem
  if (u === U.Millimeters) return 0.001
  if (u === U.Centimeters) return 0.01
  if (u === U.Meters) return 1
  if (u === U.Feet) return 0.3048
  if (u === U.Inches) return 0.0254
  return 1
}

/** Posiciones e índices de una malla de rhino3dm (vía su JSON de three.js). */
function meshArrays(mesh: any): { pos: number[]; idx: number[] } | null {
  if (!mesh) return null
  const j = mesh.toThreejsJSON()
  const pos: number[] = j?.data?.attributes?.position?.array ?? []
  let idx: number[] = j?.data?.index?.array ?? []
  if (!pos.length) return null
  if (!idx.length) idx = Array.from({ length: pos.length / 3 }, (_, i) => i)
  return { pos, idx }
}

function mallasDe(rh: any, g: any): { pos: number[]; idx: number[] }[] {
  const tipo = g?.constructor?.name
  const out: { pos: number[]; idx: number[] }[] = []
  const push = (m: any) => {
    const a = meshArrays(m)
    if (a) out.push(a)
  }
  if (tipo === 'Mesh') push(g)
  else if (tipo === 'Extrusion') push(g.getMesh(rh.MeshType.Any))
  else if (tipo === 'Brep') {
    const f = g.faces()
    for (let i = 0; i < f.count; i++) push(f.get(i).getMesh(rh.MeshType.Any))
  }
  return out
}

export async function read3dm(bytes: ArrayBuffer | Uint8Array): Promise<Modelo3dm> {
  const rh = await loadRhino3dm()
  const doc = rh.File3dm.fromByteArray(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
  if (!doc) throw new Error('El archivo no se pudo leer como .3dm')
  const escala = escalaDe(rh, doc)
  const capas: string[] = []
  const L = doc.layers()
  for (let i = 0; i < L.count; i++) capas[i] = L.get(i).fullPath
  const objs = doc.objects()
  const spaces: RawSpace[] = []
  const avisos: string[] = []
  let sinTexto = 0
  for (let i = 0; i < objs.count; i++) {
    const o = objs.get(i)
    const a = o.attributes()
    const attrs: Record<string, string> = {}
    for (const [k, v] of a.getUserStrings() as [string, string][]) attrs[k] = String(v ?? '').trim()
    if (!attrs['ID']) {
      sinTexto++
      continue // no es un espacio (curvas, contexto, objetos sin User Text)
    }
    const mallas = mallasDe(rh, o.geometry())
    // une las mallas de las caras en un solo arreglo
    const pos: number[] = []
    const idx: number[] = []
    for (const m of mallas) {
      const off = pos.length / 3
      for (const v of m.pos) pos.push(v * escala)
      for (const k of m.idx) idx.push(k + off)
    }
    const fp = pos.length ? footprint(pos, idx) : null
    const sinGeometria = !fp || fp.area < 0.01
    if (sinGeometria) avisos.push(`${attrs['ID']}: sin malla de render o sin cara inferior en el .3dm`)
    spaces.push({
      guid: String(a.id),
      layer: capas[a.layerIndex] ?? '',
      attrs,
      tris: fp?.tris ?? [],
      edges: [],
      area: fp?.area ?? 0,
      areaCaras: fp?.areaCaras ?? 0,
      z0: fp?.z0 ?? 0,
      h: fp ? fp.z1 - fp.z0 : 0,
      sinGeometria,
    })
  }
  if (sinTexto) avisos.push(`${sinTexto} objetos sin User Text «ID» se ignoraron`)
  return { spaces, escala, avisos }
}

/** Traslada los espacios al origen local (centro de su caja) y calcula sus contornos. */
export function aOrigenLocal(spaces: RawSpace[]): [number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const s of spaces)
    for (let i = 0; i + 1 < s.tris.length; i += 2) {
      x0 = Math.min(x0, s.tris[i]); x1 = Math.max(x1, s.tris[i])
      y0 = Math.min(y0, s.tris[i + 1]); y1 = Math.max(y1, s.tris[i + 1])
    }
  const ox = isFinite(x0) ? (x0 + x1) / 2 : 0
  const oy = isFinite(y0) ? (y0 + y1) / 2 : 0
  for (const s of spaces) {
    for (let i = 0; i + 1 < s.tris.length; i += 2) {
      s.tris[i] -= ox
      s.tris[i + 1] -= oy
    }
    s.edges = boundaryEdges(s.tris)
  }
  return [ox, oy]
}

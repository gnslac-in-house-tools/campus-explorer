// Un .3dm de Rhino → espacios crudos: por objeto, su User Text y la huella de su malla de render.
// Los objetos deben haberse guardado con mallas de render (Rhino las guarda al sombrear la vista); sin malla, el
// espacio se marca «sin geometría» y se reporta.
import { esCurvaAreaUtil, sumarFilas, type FilaAreaUtil } from '../engine/areaUtil.ts'
import { boundaryEdges, footprint, polygonArea } from '../engine/geometry.ts'
import type { RawSpace } from '../engine/types.ts'
import { loadRhino3dm } from './rhino.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Modelo3dm {
  /** Espacios en coordenadas de mundo (antes de trasladarlos al origen local). */
  spaces: RawSpace[]
  escala: number
  avisos: string[]
  /** Área útil por edificio y nivel, de las curvas cerradas de la capa «Área útil» (vacío si el modelo no la trae). */
  areaUtil: FilaAreaUtil[]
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

/** Vértices [x,y,…] de una curva plana (en unidades del modelo): exactos en tramos rectos, muestreados en arcos y NURBS curvas. */
function contornoCurva(g: any): number[] {
  const tipo = g?.constructor?.name
  const out: number[] = []
  const pl = tipo !== 'PolylineCurve' && g?.isPolyline?.() ? g.tryGetPolyline() : null
  if (pl) {
    for (let i = 0; i < pl.count; i++) {
      const p = pl.get(i)
      out.push(p[0], p[1])
    }
  } else if (tipo === 'PolylineCurve') {
    for (let i = 0; i < g.pointCount; i++) {
      const p = g.point(i)
      out.push(p[0], p[1])
    }
  } else if (tipo === 'LineCurve') {
    out.push(g.pointAtStart[0], g.pointAtStart[1])
  } else if (tipo === 'PolyCurve') {
    for (let i = 0; i < g.segmentCount; i++) out.push(...contornoCurva(g.segmentCurve(i)))
  } else if (g?.domain) {
    const [t0, t1] = g.domain
    const n = 128
    for (let i = 0; i < n; i++) {
      const p = g.pointAt(t0 + ((t1 - t0) * i) / n)
      out.push(p[0], p[1])
    }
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
  // capa de cada objeto, para evaluar el campo de texto %<ObjectLayer("guid")>% (fuera de Rhino nadie lo evalúa)
  const capaDe = new Map<string, string>()
  for (let i = 0; i < objs.count; i++) {
    const a = objs.get(i).attributes()
    capaDe.set(String(a.id).toLowerCase(), capas[a.layerIndex] ?? '')
  }
  let sinEvaluar = 0
  const evaluar = (v: string): string => {
    if (!v.includes('%<')) return v
    const r = v.replace(/%<\s*ObjectLayer\(\s*"([0-9a-f-]+)"\s*\)\s*>%/gi, (m, g: string) => {
      const c = capaDe.get(g.toLowerCase())
      return c === undefined ? m : (c.split('::').pop() ?? c)
    })
    if (r.includes('%<')) sinEvaluar++
    return r
  }
  const spaces: RawSpace[] = []
  const avisos: string[] = []
  const utiles: FilaAreaUtil[] = []
  let sinTexto = 0
  for (let i = 0; i < objs.count; i++) {
    const o = objs.get(i)
    const a = o.attributes()
    const attrs: Record<string, string> = {}
    for (const [k, v] of a.getUserStrings() as [string, string][]) attrs[k] = String(v ?? '').trim()
    if (esCurvaAreaUtil(capas[a.layerIndex] ?? '', attrs['Tipo'])) {
      const g = o.geometry()
      const edificio = attrs['Edificio'] ?? ''
      const nivel = attrs['Nivel'] ?? ''
      if (!g?.isClosed) avisos.push(`Área útil: una curva abierta${edificio ? ` (${edificio} ${nivel})` : ''} no se contó`)
      else if (!edificio || !nivel) avisos.push('Área útil: una curva sin User Text «Edificio» o «Nivel» no se contó')
      else utiles.push({ edificio, nivel, area: Math.abs(polygonArea(contornoCurva(g))) * escala * escala })
      continue
    }
    if (!attrs['ID']) {
      sinTexto++
      continue // no es un espacio (curvas, contexto, objetos sin User Text)
    }
    for (const k in attrs) attrs[k] = evaluar(attrs[k])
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
  if (sinEvaluar) avisos.push(`${sinEvaluar} valores de User Text son fórmulas de Rhino (%<…>%) que no se pudieron evaluar`)
  if (sinTexto) avisos.push(`${sinTexto} objetos sin User Text «ID» se ignoraron`)
  return { spaces, escala, avisos, areaUtil: sumarFilas(utiles) }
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

// Bases de edificios desde un .dwg (LibreDWG en WebAssembly, como gfit src/io/site/dwg.ts) o un .dxf (dxf-parser):
// solo las polilíneas CERRADAS (LWPOLYLINE / POLYLINE con bandera de cerrada). Un arco (bulge) se muestrea.
import type { Outline } from '../engine/types.ts'
import { SHAREPOINT, embebido } from './embebido.ts'

interface P {
  x: number
  y: number
  z?: number
  bulge?: number
}

/** Metros por unidad según $INSUNITS (0 = sin unidad: se asume metros, como el .3dm). */
export function escalaInsunits(u: number | null | undefined): number {
  switch (u) {
    case 1: return 0.0254
    case 2: return 0.3048
    case 4: return 0.001
    case 5: return 0.01
    case 6: return 1
    default: return 1
  }
}

/** Puntos de una polilínea con arcos (bulge) muestreados. */
export function muestrear(v: P[], cerrada: boolean, seg = 8): number[] {
  const out: number[] = []
  const n = v.length
  for (let i = 0; i < n; i++) {
    const a = v[i]
    out.push(a.x, a.y)
    const b = v[(i + 1) % n]
    if (!cerrada && i === n - 1) break
    const bulge = a.bulge ?? 0
    if (!bulge) continue
    // arco de a a b: ángulo θ = 4·atan(bulge) (positivo = antihorario), radio con signo r = c / (2·sen(θ/2))
    const th = 4 * Math.atan(bulge)
    const dx = b.x - a.x, dy = b.y - a.y
    const c = Math.hypot(dx, dy)
    if (!c) continue
    const r = c / (2 * Math.sin(th / 2))
    const phi = Math.atan2(dy, dx) + (Math.PI / 2 - th / 2)
    const cx = a.x + r * Math.cos(phi), cy = a.y + r * Math.sin(phi)
    const a0 = Math.atan2(a.y - cy, a.x - cx)
    const R = Math.abs(r)
    for (let k = 1; k < seg; k++) {
      const t = a0 + (th * k) / seg
      out.push(cx + R * Math.cos(t), cy + R * Math.sin(t))
    }
  }
  // quita el último si repite el primero
  if (out.length >= 4 && Math.hypot(out[0] - out[out.length - 2], out[1] - out[out.length - 1]) < 1e-9) out.splice(-2)
  return out
}

/* ---------------- DXF ---------------- */

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function readDxf(text: string): Promise<Outline[]> {
  const { default: DxfParser } = await import('dxf-parser')
  const dxf: any = new DxfParser().parseSync(text)
  if (!dxf) throw new Error('El archivo no se pudo leer como DXF')
  const s = escalaInsunits(dxf.header?.$INSUNITS)
  const out: Outline[] = []
  for (const e of dxf.entities ?? []) {
    if ((e.type !== 'LWPOLYLINE' && e.type !== 'POLYLINE') || e.inPaperSpace) continue
    if (!e.shape) continue
    const v: P[] = (e.vertices ?? []).map((p: any) => ({ x: p.x, y: p.y, z: p.z, bulge: p.bulge }))
    if (v.length < 3) continue
    const pts = muestrear(v, true).map((n) => n * s)
    out.push({ layer: e.layer ?? '', pts, z: (e.elevation ?? v[0].z ?? 0) * s })
  }
  return out
}

/* ---------------- DWG ---------------- */

const LW_CLOSED = 512 // la bandera de cerrada de LibreDWG en LWPOLYLINE (en DXF es 1)
const PL_CLOSED = 1

/** El WebAssembly de LibreDWG: embebido en el HTML (SharePoint) o como archivo junto a la app. */
async function wasmDwg(): Promise<ArrayBuffer> {
  if (SHAREPOINT) {
    const b = await embebido('campus-wasm-dwg')
    if (!b) throw new Error('Este HTML no trae el lector de .dwg')
    return b
  }
  const url = await import('libredwg-wasm?url')
  return (await fetch(url.default)).arrayBuffer()
}

export async function readDwg(bytes: ArrayBuffer): Promise<Outline[]> {
  const [lib, wasm] = await Promise.all([import('@mlightcad/libredwg-web'), wasmDwg()])
  // locateFile: que el pegamento de Emscripten no arme la URL del .wasm (en un iframe blob: falla); ya va el binario
  const dwg = lib.LibreDwg.createByWasmInstance(await lib.createModule({ wasmBinary: wasm, locateFile: (f: string) => f } as never))
  let data: any
  try {
    data = dwg.dwg_read_data(bytes, lib.Dwg_File_Type.DWG)
    if (!data) throw new Error('vacío')
    const db: any = dwg.convert(data)
    const s = escalaInsunits(db.header?.INSUNITS)
    const out: Outline[] = []
    for (const e of db.entities ?? []) {
      if (e.isInPaperSpace) continue
      let cerrada = false
      if (e.type === 'LWPOLYLINE') cerrada = ((e.flag ?? 0) & LW_CLOSED) !== 0
      else if (e.type === 'POLYLINE2D' || e.type === 'POLYLINE3D') cerrada = ((e.flag ?? 0) & PL_CLOSED) !== 0
      else continue
      if (!cerrada) continue
      const v: P[] = (e.vertices ?? []).map((p: any) => ({ x: p.x, y: p.y, z: p.z, bulge: p.bulge }))
      if (v.length < 3) continue
      out.push({ layer: e.layer ?? '', pts: muestrear(v, true).map((n) => n * s), z: (e.elevation ?? v[0].z ?? 0) * s })
    }
    return out
  } catch {
    throw new Error('El archivo no se pudo leer como DWG')
  } finally {
    if (data) dwg.dwg_free(data)
  }
}

/** Contornos de un archivo de bases (.dwg o .dxf), en coordenadas de mundo. */
export async function readBases(nombre: string, bytes: ArrayBuffer): Promise<Outline[]> {
  if (/\.dwg$/i.test(nombre)) return readDwg(bytes)
  return readDxf(new TextDecoder('utf-8').decode(bytes))
}

/** Traslada los contornos al origen local del modelo. */
export const contornosLocales = (o: Outline[], [ox, oy]: [number, number]): Outline[] =>
  o.map((c) => ({ ...c, pts: c.pts.map((v, i) => (i % 2 ? v - oy : v - ox)) }))

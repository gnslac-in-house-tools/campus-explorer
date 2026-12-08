// Diagnóstico: caja (bounding box) de cada edificio en el modelo y en las bases, y de cada planta en plantas.json,
// todo en coordenadas de mundo. Sirve para ver de un vistazo qué planta cae fuera de su edificio.
//   node scripts/plantas/cajas.ts
import fs from 'node:fs'
import path from 'node:path'
import { dataset, leerParte } from '../../src/io/load.ts'
import { ENTRADA } from './entrada.ts'
import { DEFAULTS } from '../../src/engine/params.ts'
import { prepare } from '../../src/engine/prepare.ts'
import { plantasLocales } from '../../src/io/plantas.ts'

const leer = async (f: 'modelo' | 'bases') => {
  const b = fs.readFileSync(path.join('_entrada', ENTRADA[f]))
  return leerParte(f, ENTRADA[f], b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const d = dataset({ ...(await leer('modelo')), ...(await leer('bases')) })!
const pr = prepare(d, DEFAULTS)
const [ox, oy] = d.origin
type Caja = [number, number, number, number]
const vacia = (): Caja => [Infinity, Infinity, -Infinity, -Infinity]
const crece = (c: Caja, x: number, y: number) => ((c[0] = Math.min(c[0], x)), (c[1] = Math.min(c[1], y)), (c[2] = Math.max(c[2], x)), (c[3] = Math.max(c[3], y)))
const fmt = (c: Caja) => (isFinite(c[0]) ? `${c.map((v) => v.toFixed(0)).join(', ')} (${(c[2] - c[0]).toFixed(0)}×${(c[3] - c[1]).toFixed(0)})` : '—')

console.log('origen', d.origin)
const niveles = new Map<string, Set<string>>()
const cajaModelo = new Map<string, Caja>()
for (const s of pr.spaces) {
  niveles.set(s.edificio, (niveles.get(s.edificio) ?? new Set()).add(s.nivel))
  const c = cajaModelo.get(s.edificio) ?? vacia()
  for (let i = 0; i < s.tris.length; i += 2) crece(c, s.tris[i] + ox, s.tris[i + 1] + oy)
  cajaModelo.set(s.edificio, c)
}
for (const b of pr.buildings) {
  const c = vacia()
  if (b.outline) for (let i = 0; i < b.outline.pts.length; i += 2) crece(c, b.outline.pts[i] + ox, b.outline.pts[i + 1] + oy)
  console.log(`edif ${b.nombre}`.padEnd(14), 'base', fmt(c).padEnd(40), 'modelo', fmt(cajaModelo.get(b.nombre) ?? vacia()).padEnd(40), [...(niveles.get(b.nombre) ?? [])].sort().join(' '))
}
const pl = JSON.parse(fs.readFileSync('_entrada/plantas.json', 'utf8'))
for (const p of plantasLocales(pl, [0, 0])) {
  const c = vacia()
  for (const v of Object.values(p.capas)) for (let i = 0; i < v.length; i += 2) crece(c, v[i], v[i + 1])
  console.log(`planta ${p.edificio} ${p.nivel}`.padEnd(18), fmt(c))
}

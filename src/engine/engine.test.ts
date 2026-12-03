import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import zlib from 'node:zlib'
import { boundaryEdges, footprint, pointInPolygon, trisArea } from './geometry.ts'
import { muestrear } from '../io/readDrawing.ts'
import { DEFAULTS, cloneParams } from './params.ts'
import { prepare, puestosDe } from './prepare.ts'
import { agregados, kpis, porEquipo } from './metrics.ts'
import { dataset } from '../io/load.ts'

/** Una caja de 2 × 3 × 3.5 como malla triangulada (12 triángulos). */
function caja(x = 0, y = 0, z = 0, w = 2, d = 3, h = 3.5) {
  const v = [
    [x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z],
    [x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h],
  ]
  // normales hacia afuera (abajo: horario visto desde arriba)
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]
  return { pos: v.flat(), idx: f.flat() }
}

describe('geometría', () => {
  it('el área es la de la cara inferior, no la de todas las caras', () => {
    const { pos, idx } = caja()
    const fp = footprint(pos, idx)
    expect(fp.area).toBeCloseTo(6, 6)
    // 2·(2·3) + 2·(2·3.5) + 2·(3·3.5) = 12 + 14 + 21 = 47
    expect(fp.areaCaras).toBeCloseTo(47, 6)
    expect(fp.z1 - fp.z0).toBeCloseTo(3.5, 6)
    expect(trisArea(fp.tris)).toBeCloseTo(6, 6)
  })
  it('el contorno de la huella son 4 aristas', () => {
    const { pos, idx } = caja()
    expect(boundaryEdges(footprint(pos, idx).tris).length / 4).toBe(4)
  })
  it('punto en polígono', () => {
    const sq = [0, 0, 10, 0, 10, 10, 0, 10]
    expect(pointInPolygon(5, 5, sq)).toBe(true)
    expect(pointInPolygon(15, 5, sq)).toBe(false)
  })
  it('un bulge de 1 es medio círculo antihorario', () => {
    const pts = muestrear([{ x: 0, y: 0, bulge: 1 }, { x: 2, y: 0 }], false, 4)
    // el punto medio del arco está debajo de la cuerda, en (1, -1)
    expect(pts[4]).toBeCloseTo(1, 6)
    expect(pts[5]).toBeCloseTo(-1, 6)
  })
})

describe('reglas de puestos', () => {
  it('sigue la regla por Nombre', () => {
    expect(puestosDe('Oficina individual', '3', DEFAULTS).n).toBe(1)
    expect(puestosDe('Espacio abierto', '12', DEFAULTS).n).toBe(12)
    expect(puestosDe('Recepción', '0', DEFAULTS).n).toBe(1)
    expect(puestosDe('Espacio abierto', 'Por validar', DEFAULTS)).toEqual({ n: 0, porValidar: true })
    expect(puestosDe('Sala de juntas', '10', DEFAULTS).n).toBe(0)
  })
  it('un cambio de regla en la calculadora cambia los puestos', () => {
    const p = cloneParams(DEFAULTS)
    p.reglaPuesto['Sala de juntas'] = 'asientos'
    expect(puestosDe('Sala de juntas', '10', p).n).toBe(10)
  })
})

// el paquete de datos anonimizado del repositorio (datos/campus.b64: JSON en gzip + base64)
const hayDatos = fs.existsSync('datos/campus.b64')
describe.runIf(hayDatos)('datos del campus (datos/campus.b64)', () => {
  const partes = hayDatos ? JSON.parse(zlib.gunzipSync(Buffer.from(fs.readFileSync('datos/campus.b64', 'utf8'), 'base64')).toString('utf8')) : {}
  const d = dataset(partes)!
  const pr = prepare(d, DEFAULTS)
  const a = agregados(pr.spaces, pr.people, DEFAULTS)
  const k = kpis(a, DEFAULTS)

  it('lee los 788 espacios del .3dm con su huella', () => {
    expect(d.spaces.length).toBe(788)
    // solo la pieza de R-202 sin cara inferior (pendiente conocido del traspaso)
    expect(d.spaces.filter((s) => s.sinGeometria).map((s) => s.attrs.ID)).toEqual(['R-202'])
  })
  it('el área programada y los puestos quedan cerca del control del traspaso (12,415 m² · 1,513 puestos)', () => {
    // resumen para revisar a mano: node_modules/.kpis.txt
    const resumen = [
      ...Object.values(k).map((x) => `${x.label}: ${x.display} ${x.unit} || ${x.sustitucion}`),
      JSON.stringify(pr.ligas),
      pr.buildings.map((b) => `${b.nombre || '(contexto)'} ${b.z0.toFixed(1)}–${b.z1.toFixed(1)} (${b.espacios})`).join(', '),
    ]
    fs.writeFileSync('node_modules/.kpis.txt', resumen.join('\n'))
    expect(a.area).toBeGreaterThan(12000)
    expect(a.area).toBeLessThan(12800)
    expect(a.puestos).toBeGreaterThan(1450)
    expect(a.puestos).toBeLessThan(1600)
  })
  it('las 20 bases se leen y casi todos los espacios caen dentro de una', () => {
    expect(d.outlines.length).toBe(20)
    const conEdificio = pr.buildings.filter((b) => b.outline && b.espacios > 0).reduce((t, b) => t + b.espacios, 0)
    expect(conEdificio / d.spaces.length).toBeGreaterThan(0.9)
  })
  it('liga a las personas por GUID y, si falta, por ID de espacio', () => {
    expect(pr.ligas.guid + pr.ligas.id).toBeGreaterThan(1300)
  })
  it('por vicerrectoría, las personas suman las del campus', () => {
    const vr = porEquipo(pr.spaces, pr.people, DEFAULTS)
    const total = vr.reduce((t, r) => t + r.personas, 0)
    expect(total).toBeLessThanOrEqual(a.personas.length)
    expect(total).toBeGreaterThan(a.personas.length * 0.95)
  })
  it('por dirección, cada dirección sabe a qué vicerrectoría pertenece', () => {
    const dirs = porEquipo(pr.spaces, pr.people, DEFAULTS, undefined, 'direccion')
    expect(dirs.length).toBeGreaterThan(5)
    expect(dirs.filter((r) => r.personas > 0).every((r) => r.padres.length > 0)).toBe(true)
    const total = dirs.reduce((t, r) => t + r.personas, 0)
    expect(total).toBeGreaterThan(a.personas.length * 0.9)
  })
})

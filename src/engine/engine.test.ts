import { describe, expect, it } from 'vitest'
import { boundaryEdges, footprint, pointInPolygon, trisArea } from './geometry.ts'
import { muestrear } from '../io/readDrawing.ts'
import { DEFAULTS, cloneParams, ordenEdificios } from './params.ts'
import { edificioDe, nivelOrden, puestosDe } from './prepare.ts'
import type { RawSpace } from './types.ts'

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

describe('parámetros', () => {
  it('ordenEdificios ordena natural: 2 < 10 < A', () => {
    expect(['10', 'A', '2'].sort(ordenEdificios)).toEqual(['2', '10', 'A'])
  })

  it('nivelOrden usa el orden genérico de códigos y sus etiquetas', () => {
    expect(nivelOrden('X', 'NSO')[0]).toBeLessThan(nivelOrden('X', 'N1')[0])
    expect(nivelOrden('X', 'NA')[1]).toBe('Planta baja')
    expect(nivelOrden('X', 'NC')[1]).toBe('Nivel −2')
    expect(nivelOrden('X', 'NC')[0]).toBeLessThan(nivelOrden('X', 'NB')[0])
    expect(nivelOrden('X', 'N2')).toEqual([nivelOrden('X', 'N2')[0], 'N2'])
    expect(nivelOrden('X', 'N8')[0]).toBeLessThan(nivelOrden('X', 'N9')[0])
    expect(nivelOrden('X', 'N9')[0]).toBeLessThan(99)
    expect(nivelOrden('X', 'zzz')[0]).toBe(99)
  })

  it('edificioDe: el User Text «Edificio» manda; si no, la capa padre', () => {
    const r = (layer: string, attrs: Record<string, string>) => ({ guid: 'g', layer, attrs, tris: [], outline: [] }) as unknown as RawSpace
    expect(edificioDe(r('E5::N2', { Edificio: ' Torre Norte ' }))).toBe('Torre Norte')
    expect(edificioDe(r('E5::N2', {}))).toBe('5')
    expect(edificioDe(r('B::N2', {}))).toBe('B')
  })
})

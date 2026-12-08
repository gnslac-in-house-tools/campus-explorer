import { describe, expect, it } from 'vitest'
import type { Liga } from './proyecto.ts'
import type { Vista } from './recetas.ts'
import { espaciosPorNivel, ligarPorPropiedades, nivelesSinGeometria } from './ligaConteo.ts'
import type { EspacioConteo, FuenteConteo } from './ligaConteo.ts'

const COLS = ['Clave', 'Edificio', 'Nivel', 'Num', 'Uso', 'Dirección']
const NORM = { 'Edificio 6': '6', '1': 'N1' }

function vista(filas: Record<string, string>[], columnas = COLS): Vista {
  return {
    tabla: { columnas, filas: filas.map((f) => columnas.map((c) => f[c] ?? '')) },
    llaves: filas.map((f) => f.Clave),
    faltantes: [],
  }
}
const fila = (Clave: string, Edificio: string, Nivel: string, extra: Record<string, string> = {}) =>
  ({ Clave, Edificio, Nivel, ...extra })

function liga(extra: Partial<Liga> = {}): Liga {
  return {
    id: 'l1', subrama: 's1', capa: 'empleados', tipo: 'propiedades',
    llaves: [
      { columna: 'Edificio', propiedad: 'Edificio', normalizacion: NORM },
      { columna: 'Nivel', propiedad: 'Nivel', normalizacion: NORM },
    ],
    llaveGranular: { columna: 'Num', propiedad: 'ID', normalizacion: {} },
    roles: { tipoUso: 'Uso' }, valorFlotante: 'Flotante',
    decisiones: [], multiEspacio: {}, aprobada: null, ...extra,
  }
}
const esp = (guid: string, id: string, Edificio: string, Nivel: string): EspacioConteo =>
  ({ guid, id, props: { Edificio, Nivel } })

const ESPACIOS = [
  esp('g-6-101', '6-101', '6', 'N1'),
  esp('g-6-102', '6-102', '6', 'N1'),
  esp('g-6-201', '6-201', '6', 'N2'),
  esp('g-9-101', '9-101', '9', 'N1'),
]
const fuente = (subrama: string, filas: Record<string, string>[], l: Partial<Liga> = {}, extra: Partial<FuenteConteo> = {}): FuenteConteo =>
  ({ subrama, nombre: subrama, vista: vista(filas), liga: liga(l), ...extra })

describe('ligarPorPropiedades', () => {
  it('cuenta una fila compartida una vez en el total, en cada subrama, y lista el traslape', () => {
    const prof = fuente('Prof', [fila('P1', '6', 'N1'), fila('P2', '6', 'N1')])
    const adm = fuente('Adm', [fila('P2', '6', 'N1'), fila('A1', '6', 'N1')])
    const r = ligarPorPropiedades([prof, adm], ESPACIOS)
    const n = r.niveles['6|N1']
    expect(n.total).toBe(3)
    expect(n.porSubrama).toEqual({ Prof: 2, Adm: 2 })
    expect(n.valores).toEqual({ Edificio: '6', Nivel: 'N1' })
    expect(r.traslapes).toEqual([{ a: 'Prof', b: 'Adm', n: 1 }])
    expect(r.filas.P2).toEqual({ nivel: '6|N1', espacios: [], subramas: ['Prof', 'Adm'], flotante: false })
  })

  it('sin filas compartidas no hay traslapes y solo existen los niveles con filas', () => {
    const r = ligarPorPropiedades(
      [fuente('Prof', [fila('P1', '6', 'N1')]), fuente('Adm', [fila('A1', '6', 'N1')])], ESPACIOS)
    expect(r.traslapes).toEqual([])
    expect(Object.keys(r.niveles)).toEqual(['6|N1'])
  })

  it('normaliza «Edificio 6 / 1» a 6|N1', () => {
    const r = ligarPorPropiedades([fuente('Prof', [fila('P1', 'Edificio 6', '1')])], ESPACIOS)
    expect(r.niveles['6|N1'].total).toBe(1)
    expect(r.filas.P1.nivel).toBe('6|N1')
  })

  it('el flotante suma al nivel y nunca a granular', () => {
    const r = ligarPorPropiedades(
      [fuente('Prof', [fila('P1', '6', 'N1', { Num: '6-101', Uso: 'Flotante' })])], ESPACIOS)
    expect(r.niveles['6|N1'].flotantes).toBe(1)
    expect(r.niveles['6|N1'].total).toBe(1)
    expect(r.niveles['6|N1'].conGranular).toBe(0)
    expect(r.granular['g-6-101']).toBeUndefined()
    expect(r.filas.P1.espacios).toEqual([])
    expect(r.filas.P1.flotante).toBe(true)
  })

  it('el asignado con Num coincidente cae en granular y conGranular', () => {
    const r = ligarPorPropiedades(
      [fuente('Prof', [fila('P1', '6', 'N1', { Num: '6-101', Uso: 'Asignado' })])], ESPACIOS)
    expect(r.granular['g-6-101']).toEqual({ total: 1, porSubrama: { Prof: 1 } })
    expect(r.niveles['6|N1'].conGranular).toBe(1)
    expect(r.niveles['6|N1'].flotantes).toBe(0)
    expect(r.filas.P1.espacios).toEqual(['g-6-101'])
    expect(r.filas.P1.flotante).toBe(false)
  })

  it('un Num de otro nivel no se liga a un espacio de ese nivel', () => {
    const r = ligarPorPropiedades([fuente('Prof', [fila('P1', '6', 'N1', { Num: '9-101' })])], ESPACIOS)
    expect(r.granular).toEqual({})
    expect(r.niveles['6|N1'].conGranular).toBe(0)
  })

  it('la llave granular puede ser otra propiedad del espacio', () => {
    const espacios = [{ guid: 'g1', id: 'X1', props: { Edificio: '6', Nivel: 'N1', 'Num. espacio': '101' } }]
    const l = { llaveGranular: { columna: 'Num', propiedad: 'Num. espacio', normalizacion: {} } }
    const r = ligarPorPropiedades([fuente('Prof', [fila('P1', '6', 'N1', { Num: '101' })], l)], espacios)
    expect(r.granular.g1.total).toBe(1)
  })

  it('reporta faltantes con su motivo', () => {
    const r = ligarPorPropiedades([fuente('Prof', [
      fila('F1', '9', 'N2'),
      fila('F2', '6', ''),
      fila('F3', 'Edificio 99', 'N1'),
      fila('F4', '6', 'N1'),
    ])], ESPACIOS)
    expect(r.faltantes).toEqual([
      { llave: 'F1', subrama: 'Prof', motivo: 'nivelSinGeometria' },
      { llave: 'F2', subrama: 'Prof', motivo: 'sinValor' },
      { llave: 'F3', subrama: 'Prof', motivo: 'sinNormalizar' },
    ])
    expect(r.filas.F1).toEqual({ nivel: null, espacios: [], subramas: ['Prof'], flotante: false })
    expect(r.niveles['6|N1'].total).toBe(1)
    expect(Object.keys(r.niveles)).toEqual(['6|N1'])
  })

  it('el orden de motivos es sinValor, sinNormalizar, nivelSinGeometria', () => {
    const r = ligarPorPropiedades([fuente('Prof', [
      fila('A', 'Edificio 99', ''),   // vacío y sin normalizar → sinValor
      fila('B', 'Edificio 99', '9'),  // sin normalizar y combinación inexistente → sinNormalizar
      fila('C', '9', 'N2'),           // solo la combinación → nivelSinGeometria
    ])], ESPACIOS)
    expect(r.faltantes.map((f) => f.motivo)).toEqual(['sinValor', 'sinNormalizar', 'nivelSinGeometria'])
  })

  it('multiEspacio reemplaza los espacios granulares de la fila', () => {
    const r = ligarPorPropiedades([
      fuente('Prof', [fila('P5', '6', 'N1', { Num: '6-101' })], { multiEspacio: { P5: ['g-6-101', 'g-6-102'] } }),
    ], ESPACIOS)
    expect(r.granular['g-6-101'].total).toBe(1)
    expect(r.granular['g-6-102'].total).toBe(1)
    expect(r.niveles['6|N1'].total).toBe(1)
    expect(r.niveles['6|N1'].conGranular).toBe(1)
    expect(r.filas.P5.espacios).toEqual(['g-6-101', 'g-6-102'])
  })

  it('multiEspacio aplica aunque no haya llave granular, pero no a flotantes', () => {
    const l = { llaveGranular: null, multiEspacio: { P1: ['g-6-101'], P2: ['g-6-102'] } }
    const r = ligarPorPropiedades([fuente('Prof', [
      fila('P1', '6', 'N1'), fila('P2', '6', 'N1', { Uso: 'Flotante' }),
    ], l)], ESPACIOS)
    expect(r.granular['g-6-101'].total).toBe(1)
    expect(r.granular['g-6-102']).toBeUndefined()
  })

  it('no guarda datos de las filas por nivel (sin resumen de columnas): solo conteos', () => {
    const r = ligarPorPropiedades([fuente('Prof', [fila('P1', '6', 'N1', { Dirección: 'Arquitectura' })])], ESPACIOS)
    expect(Object.keys(r.niveles['6|N1']).sort()).toEqual(['clave', 'conGranular', 'flotantes', 'porSubrama', 'total', 'valores'])
  })

  it('la fila compartida cuenta una vez en el total y en el granular total', () => {
    const f = fila('P2', '6', 'N1', { Dirección: 'Diseño', Num: '6-101' })
    const r = ligarPorPropiedades([
      fuente('Prof', [f]), fuente('Adm', [f]),
    ], ESPACIOS)
    expect(r.niveles['6|N1'].total).toBe(1)
    expect(r.niveles['6|N1'].conGranular).toBe(1)
    expect(r.granular['g-6-101']).toEqual({ total: 1, porSubrama: { Prof: 1, Adm: 1 } })
  })

  it('guarda con qué fuentes se contó (aunque una no aporte filas)', () => {
    const r = ligarPorPropiedades([fuente('Prof', [fila('P1', '6', 'N1')]), fuente('Vacia', [])], ESPACIOS)
    expect(r.fuentes).toEqual(['Prof', 'Vacia'])
  })

  it('una fila que una fuente no resuelve y otra sí, cuenta en la que sí y es faltante en la otra', () => {
    const r = ligarPorPropiedades([
      fuente('Prof', [fila('P1', 'Edificio 99', 'N1')]),
      fuente('Adm', [fila('P1', '6', 'N1')]),
    ], ESPACIOS)
    expect(r.niveles['6|N1'].porSubrama).toEqual({ Adm: 1 })
    expect(r.faltantes).toEqual([{ llave: 'P1', subrama: 'Prof', motivo: 'sinNormalizar' }])
    expect(r.filas.P1.subramas).toEqual(['Adm'])
  })

  it('si dos fuentes resuelven la fila a niveles distintos, gana la primera', () => {
    const r = ligarPorPropiedades([
      fuente('Prof', [fila('P1', '6', 'N1')]),
      fuente('Adm', [fila('P1', '6', 'N2')]),
    ], ESPACIOS)
    expect(r.filas.P1.nivel).toBe('6|N1')
    expect(r.niveles['6|N1'].porSubrama).toEqual({ Prof: 1, Adm: 1 })
    expect(r.niveles['6|N2']).toBeUndefined()
  })

  it('una llave repetida dentro de una misma vista cuenta una vez', () => {
    const r = ligarPorPropiedades([fuente('Prof', [fila('P1', '6', 'N1'), fila('P1', '6', 'N1')])], ESPACIOS)
    expect(r.niveles['6|N1'].total).toBe(1)
    expect(r.niveles['6|N1'].porSubrama).toEqual({ Prof: 1 })
  })

  it('sin fuentes devuelve un resultado vacío', () => {
    expect(ligarPorPropiedades([], ESPACIOS)).toEqual({ fuentes: [], niveles: {}, granular: {}, filas: {}, faltantes: [], traslapes: [] })
  })
})

describe('espaciosPorNivel', () => {
  it('agrupa los espacios por la clave de las llaves de la liga (en su orden); sin valor en una llave, fuera', () => {
    const m = espaciosPorNivel(liga(), [...ESPACIOS, esp('g-x', 'x', '', 'N1')])
    expect([...m.keys()]).toEqual(['6|N1', '6|N2', '9|N1'])
    expect(m.get('6|N1')!.map((e) => e.guid)).toEqual(['g-6-101', 'g-6-102'])
    const inv = liga({ llaves: [...liga().llaves].reverse() })
    expect([...espaciosPorNivel(inv, ESPACIOS).keys()]).toContain('N1|6')
  })
})

describe('nivelesSinGeometria', () => {
  it('los niveles del resultado cuyas propiedades ya no tiene ningún espacio del modelo', () => {
    const r = ligarPorPropiedades([fuente('Prof', [fila('P1', '6', 'N1'), fila('P2', '6', 'N2'), fila('P3', '9', 'N1')])], ESPACIOS)
    expect(nivelesSinGeometria(r, ESPACIOS)).toEqual([])
    // el modelo nuevo cambió el nivel de 6-201 (N2 → N3) y quitó el edificio 9
    const nuevo = [esp('g-6-101', '6-101', '6', 'N1'), esp('g-6-201', '6-201', '6', 'N3')]
    expect(nivelesSinGeometria(r, nuevo)).toEqual(['6|N2', '9|N1'])
  })
})

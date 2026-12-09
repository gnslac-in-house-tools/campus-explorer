import { describe, expect, it } from 'vitest'
import { densidadUtil, esArchivoAreaUtil, esCurvaAreaUtil, filasAreaUtil, ligarAreaUtil, sumarFilas } from './areaUtil.ts'

describe('archivo de área útil', () => {
  it('se reconoce por el nombre', () => {
    expect(esArchivoAreaUtil('20261201_Campus_Areas_Area_util.xlsx')).toBe(true)
    expect(esArchivoAreaUtil('Área útil.xlsx')).toBe(true)
    expect(esArchivoAreaUtil('area-util.XLSX')).toBe(true)
    expect(esArchivoAreaUtil('base.xlsx')).toBe(false)
    expect(esArchivoAreaUtil('area util.json')).toBe(false)
  })

  it('lee edificio, nivel y área; ignora totales y vacías; suma repetidos', () => {
    const hoja = [
      ['Edificio', 'Nivel', 'Cantidad de objetos', 'Área total (m²)'],
      ['2', 'N1', 1, 36.5],
      ['4', 'N1', 3, '340.5'],
      ['4', 'N1', 1, 10],
      ['', '', '', ''],
      ['TOTAL GENERAL', '', 5, 387],
    ]
    expect(filasAreaUtil(hoja)).toEqual([
      { edificio: '2', nivel: 'N1', area: 36.5 },
      { edificio: '4', nivel: 'N1', area: 350.5 },
    ])
  })

  it('sin encabezados de edificio, nivel y área: null', () => {
    expect(filasAreaUtil([['ID', 'Nombre'], ['a', 'b']])).toBeNull()
  })

  it('liga con los niveles del modelo normalizando nombres', () => {
    const r = ligarAreaUtil(
      'x.xlsx',
      [
        { edificio: 'Edificio 4', nivel: '1', area: 100 },
        { edificio: 'Torreon', nivel: 'N2', area: 50 },
        { edificio: 'Otro', nivel: 'N1', area: 7 },
      ],
      [
        { edificio: '4', nivel: 'N1' },
        { edificio: 'Torreón', nivel: 'N2' },
      ],
    )
    expect([...r.porNivel]).toEqual([['4|N1', 100], ['Torreón|N2', 50]])
    expect(r.sinPareja).toEqual([{ edificio: 'Otro', nivel: 'N1', area: 7 }])
  })
})

describe('densidad con área útil', () => {
  const porNivel = new Map([['A|N1', 100], ['A|N2', 60]])
  const todos = [
    { nivelClave: 'A|N1', puestos: 4 },
    { nivelClave: 'A|N1', puestos: 6 },
    { nivelClave: 'A|N2', puestos: 0 },
    { nivelClave: 'B|N1', puestos: 5 },
  ]

  it('área útil de los niveles visibles ÷ puestos de esos niveles; los niveles sin área útil quedan fuera', () => {
    expect(densidadUtil(todos, todos, porNivel)).toEqual({ areaUtil: 160, puestos: 10, puestosSinUtil: 5, nivelesSinUtil: ['B|N1'], parcial: false })
  })

  it('un nivel incompleto (filtro que no es de edificio o nivel) la vuelve parcial', () => {
    expect(densidadUtil([todos[0]], todos, porNivel).parcial).toBe(true)
    expect(densidadUtil(todos.slice(0, 2), todos, porNivel)).toMatchObject({ areaUtil: 100, puestos: 10, parcial: false })
  })
})

describe('curvas de área útil en el modelo', () => {
  it('se reconocen por la capa o por el User Text «Tipo»', () => {
    expect(esCurvaAreaUtil('Área útil', undefined)).toBe(true)
    expect(esCurvaAreaUtil('Planos::Area_util', '')).toBe(true)
    expect(esCurvaAreaUtil('Default', 'Área útil')).toBe(true)
    expect(esCurvaAreaUtil('Default', 'Muro')).toBe(false)
    expect(esCurvaAreaUtil('Área útil::Notas', undefined)).toBe(false)
  })

  it('las curvas de un mismo nivel se suman', () => {
    expect(
      sumarFilas([
        { edificio: 'A', nivel: 'N1', area: 10 },
        { edificio: 'A', nivel: 'N1', area: 5 },
        { edificio: 'A', nivel: 'N2', area: 7 },
      ]),
    ).toEqual([
      { edificio: 'A', nivel: 'N1', area: 15 },
      { edificio: 'A', nivel: 'N2', area: 7 },
    ])
  })
})

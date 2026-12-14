import { describe, expect, it } from 'vitest'
import { calcularRecorridos, recorridosDe, type ArchivoRecorridos } from './recorridos.ts'
import {
  accesibles,
  analizar,
  armarUnidades,
  bandaT,
  camino,
  categoriaDe,
  cobertura,
  esFila,
  evaluables,
  filasDe,
  hallazgos,
  isocrona,
  mejor,
  nombreUnido,
  OPCIONES,
  ranking,
  indicadores,
  simulador,
} from './accesibilidad.ts'

// Campus de juguete (m): andador A (0,0) → B (100,0) → C (100,100), con un ramal en T de (50,0) al estacionamiento
// P (50,−40). Dos edificios gemelos «Edificio 5» (A) y «Edificio 6» (C), y un edificio de aulas en B.
const archivo: ArchivoRecorridos = {
  formato: 'campus-recorridos/1',
  archivo: 'prueba.3dm',
  bases: [
    { id: 'A', x: 0, y: 0, attrs: { NOMBRE: 'Edificio 5', POBLACION: 'FACULTY + ADMIN', NIVEL_TRABAJO_REP: '3', CAFE: 'SI', NIVEL_CAFE: '2' } },
    { id: 'C', x: 100, y: 100, attrs: { NOMBRE: 'Edificio 6', POBLACION: 'ADMIN', NIVEL_TRABAJO_REP: '-1', RESTAURANTE: 'SI', NIVEL_RESTAURANTE: '1' } },
    { id: 'B', x: 100, y: 0, attrs: { NOMBRE: 'Aulas', POBLACION: 'AULAS', NIVEL_TRABAJO_REP: 'N/A' } },
    { id: 'D', x: 50, y: 0, attrs: { NOMBRE: 'Anexo', POBLACION: 'ADMIN', NIVEL_TRABAJO_REP: 'N/A' } },
  ],
  destinos: [
    { id: 'PARK_FAC', x: 50, y: -40, attrs: { NOMBRE: 'Estacionamiento', TYPE: 'PARKING', GROUP: 'FACULTY', LEVEL: '0' } },
    { id: 'ACCESS_01', x: 100, y: 100, attrs: { NOMBRE: 'Acceso 1', TYPE: 'ACCESS', GROUP: 'ALL', LEVEL: '0' } },
  ],
  red: [
    [0, 0, 100, 0, 100, 100],
    [50, 0, 50, -40],
  ],
}
const params = recorridosDe({
  velocidad: 50,
  minPorNivel: 0.5,
  redondeo: 0.5,
  pb: 1,
  servicios: [{ id: 'TEACH_B', nombre: 'Aulas B', tipo: 'TEACHING', edificio: 'B', nivel: 3, grupo: 'FACULTY' }],
})
const res = calcularRecorridos(archivo, params)

describe('categorías y unidades', () => {
  it('estacionamientos por grupo y la enfermería cuenta como salud', () => {
    expect(categoriaDe({ tipo: 'PARKING', grupo: 'ADMIN' })).toBe('PARK_A')
    expect(categoriaDe({ tipo: 'PARKING', grupo: 'FACULTY' })).toBe('PARK_F')
    expect(categoriaDe({ tipo: 'PARKING', grupo: 'ALL' })).toBe('PARK')
    expect(categoriaDe({ tipo: 'INFIRMARY', grupo: 'ALL' })).toBe('HEALTH')
    expect(categoriaDe({ tipo: 'OTRO', grupo: 'ALL' })).toBeNull()
  })
  it('nombre de los edificios unidos', () => {
    expect(nombreUnido(['Edificio 5', 'Edificio 6'])).toBe('Edificios 5 y 6')
    expect(nombreUnido(['Torre', 'Anexo'])).toBe('Torre y Anexo')
  })
  it('solo las bases con población son unidades; los unidos del proyecto cuentan como una', () => {
    expect(armarUnidades(res.bases, []).map((u) => u.k)).toEqual(['A', 'C', 'D'])
    const u = armarUnidades(res.bases, [['5', '6']])
    expect(u.map((x) => [x.k, x.nombre])).toEqual([
      ['A+C', 'Edificios 5 y 6'],
      ['D', 'Anexo'],
    ])
  })
})

describe('tiempos sin redondear', () => {
  const a = analizar(res)
  const A = a.unidades.find((u) => u.k === 'A')!
  it('al estacionamiento: caminar + bajar del nivel de trabajo, sin redondear', () => {
    const f = mejor(a, A, 'PARK_F')!
    expect(f.dist).toBeCloseTo(90)
    expect(f.tot).toBeCloseTo(1.8 + 1)
  })
  it('servicio en el mismo edificio: solo la diferencia de niveles', () => {
    expect(mejor(a, A, 'CAFE')).toMatchObject({ enSitio: true, tot: 0.5 })
  })
  it('aulas y estacionamientos cuentan para todos (sin población)', () => {
    const D = a.unidades.find((u) => u.k === 'D')!
    expect(mejor(a, D, 'TEACHING')!.tot).toBeCloseTo(1 + 1) // 50 m + subir a nivel 3
    expect(mejor(a, D, 'PARK_F')!.tot).toBeCloseTo(0.8)
    expect(filasDe(a, D).find((f) => f.destino.id === 'PARK_FAC')!).toMatchObject({ desdeAcceso: true })
  })
  it('categorías evaluables y accesibles a un umbral', () => {
    expect(a.cats).toEqual(['CAFE', 'RESTAURANT', 'ACCESS', 'PARK_F', 'TEACHING'])
    expect(evaluables(a, A)).toHaveLength(5)
    // café 0.5, rest. 4+1+0=5, acceso 4+1=5, estac. 2.8, aulas 2+1+1=4
    expect(accesibles(a, A, 4)).toEqual(['CAFE', 'PARK_F', 'TEACHING'])
  })
  it('unidad unida: promedio simple de sus puntos', () => {
    const u = analizar(res, [['5', '6']])
    const U = u.unidades[0]
    const f = mejor(u, U, 'ACCESS')!
    expect(f.partes).toHaveLength(2)
    expect(f.tot).toBeCloseTo((5 + 1) / 2) // A: 200 m + 1 · C: en el acceso, bajar 1 nivel
  })
  it('apagar un destino lo saca de todo', () => {
    const sin = analizar(calcularRecorridos(archivo, { ...params, apagados: ['CAFE_A'] }))
    expect(sin.cats).not.toContain('CAFE')
  })
  it('bandas', () => {
    expect([2, 2.01, 4, 6, 8, 8.1].map(bandaT)).toEqual([1, 2, 2, 3, 4, 5])
  })
})

describe('mapa', () => {
  const a = analizar(res)
  const A = a.unidades.find((u) => u.k === 'A')!
  it('isócrona: bajar + caminar a cada nodo', () => {
    const t = isocrona(a, A)!
    const i = res.red.nodos.findIndex(([x, y]) => x === 50 && y === -40)
    expect(t[i]).toBeCloseTo(1 + 90 / 50)
  })
  it('camino sobre la red y nada en el mismo edificio', () => {
    expect(camino(a, 'A', a.destinos.find((d) => d.id === 'PARK_FAC')!)).toEqual([0, 0, 50, 0, 50, -40])
    expect(camino(a, 'A', a.destinos.find((d) => d.id === 'CAFE_A')!)).toBeNull()
  })
  it('cobertura: minutos desde el servicio más cercano, con los propuestos', () => {
    const iC = res.red.nodos.findIndex(([x, y]) => x === 100 && y === 100)
    expect(cobertura(a, 'CAFE')[iC]).toBeCloseTo(200 / 50 + 0.5)
    expect(cobertura(a, 'CAFE', [{ c: 'CAFE', s: 'C' }])[iC]).toBe(0)
  })
})

describe('hallazgos y oportunidades', () => {
  const a = analizar(res)
  const A = a.unidades.find((u) => u.k === 'A')!
  it('ranking por tiempo: menor primero', () => {
    const ind = indicadores(a).find((x) => x.k === 'CAFE')!
    expect(ranking(a, ind, 4).map((o) => o.u.k)).toEqual(['A', 'D', 'C'])
  })
  it('fortalezas: el café dentro del edificio', () => {
    expect(hallazgos(a, A, 4).fortalezas.some((t) => t.titulo === 'Cafetería dentro del edificio')).toBe(true)
  })
  it('las opciones agregan servicios donde no los hay y mejoran la cobertura', () => {
    const sim = simulador(a)
    for (const o of OPCIONES) {
      const { base, e } = sim.resolver(o)
      expect(e.S1).toBeGreaterThanOrEqual(base.S1)
      for (const p of e.pares) expect(sim.anfitriones(p.c).has(p.s)).toBe(false)
    }
    const A2 = sim.resolver(OPCIONES[0])
    expect(A2.e.pares.length).toBeGreaterThan(0)
    expect(A2.e.S1).toBeGreaterThan(A2.base.S1)
  })
  it('filas pendientes cuando el origen no está en la red', () => {
    const lejos = { ...archivo, bases: [...archivo.bases, { id: 'X', x: 900, y: 900, attrs: { NOMBRE: 'Lejos', POBLACION: 'ADMIN', NIVEL_TRABAJO_REP: '1' } }] }
    const b = analizar(calcularRecorridos(lejos, params))
    const X = b.unidades.find((u) => u.k === 'X')!
    expect(filasDe(b, X).every((f) => !esFila(f))).toBe(true)
    expect(isocrona(b, X)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { armarRed, banda, calcularRecorridos, dijkstra, masCercanosPorTipo, matriz, nivelDe, recorridosDe, redondear, type ArchivoRecorridos } from './recorridos.ts'

// Campus de juguete (metros): un andador en L de A (0,0) a C (100,100) pasando por B (100,0), con un ramal en T que
// sale del medio del primer tramo (50,0) hacia el estacionamiento P (50,-40). Las bases y destinos caen en los extremos.
const archivo: ArchivoRecorridos = {
  formato: 'campus-recorridos/1',
  archivo: 'prueba.3dm',
  bases: [
    { id: 'A', x: 0, y: 0, attrs: { NOMBRE: 'Edificio A', POBLACION: 'FACULTY + ADMIN', NIVEL_TRABAJO_REP: '3', CAFE: 'SI', NIVEL_CAFE: '2', RESTAURANTE: 'NO', COMEDOR: 'NO' } },
    { id: 'C', x: 100, y: 100, attrs: { NOMBRE: 'Edificio C', POBLACION: 'ADMIN', NIVEL_TRABAJO_REP: '-1', CAFE: 'NO', RESTAURANTE: 'SI', NIVEL_RESTAURANTE: '1', COMEDOR: 'NO' } },
    { id: 'AULAS', x: 100, y: 0, attrs: { NOMBRE: 'Aulas', POBLACION: 'AULAS', NIVEL_TRABAJO_REP: 'N/A' } },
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
  servicios: [{ id: 'TEACH_AULAS', nombre: 'Aulas', tipo: 'TEACHING', edificio: 'AULAS', nivel: 3, grupo: 'FACULTY' }],
})

describe('red peatonal', () => {
  it('parte un tramo donde llega un ramal en T y mide por el camino más corto', () => {
    const red = armarRed(archivo.red)
    // nodos: A, (50,0), B, C, P
    expect(red.nodos).toHaveLength(5)
    const i = (x: number, y: number) => red.nodos.findIndex(([a, b]) => a === x && b === y)
    const { dist } = dijkstra(red, i(0, 0))
    expect(dist[i(50, -40)]).toBeCloseTo(90)
    expect(dist[i(100, 100)]).toBeCloseTo(200)
  })

  it('un cruce real entre dos tramos es un nodo', () => {
    const red = armarRed([
      [0, 0, 10, 10],
      [0, 10, 10, 0],
    ])
    expect(red.nodos).toHaveLength(5)
    const centro = red.nodos.findIndex(([x, y]) => Math.abs(x - 5) < 1e-9 && Math.abs(y - 5) < 1e-9)
    expect(dijkstra(red, 0).dist[centro]).toBeCloseTo(Math.hypot(5, 5))
  })
})

describe('niveles y redondeo', () => {
  it('lee niveles numéricos y deja fuera N/A o TBD', () => {
    expect(nivelDe('2.5')).toBe(2.5)
    expect(nivelDe('-1')).toBe(-1)
    expect(nivelDe('N/A')).toBeNull()
    expect(nivelDe('TBD')).toBeNull()
  })
  it('redondea al múltiplo más cercano', () => {
    expect(redondear(5.662, 0.5)).toBe(5.5)
    expect(redondear(6.845, 0.5)).toBe(7)
    expect(redondear(2.286, 0.5)).toBe(2.5)
    expect(redondear(3.3, 0)).toBe(3.3)
  })
  it('un medio exacto va al par, como el cálculo original', () => {
    expect(redondear(1.25, 0.5)).toBe(1)
    expect(redondear(1.75, 0.5)).toBe(2)
  })
})

describe('recorridos', () => {
  const r = calcularRecorridos(archivo, params)
  const fila = (pob: string, o: string, d: string) => r.rutas.find((x) => x.poblacion === pob && x.origen === o && x.destino === d)

  it('solo las bases con FACULTY o ADMIN son orígenes; una base con las dos sale dos veces', () => {
    expect([...new Set(r.rutas.map((x) => `${x.poblacion}:${x.origen}`))].sort()).toEqual(['ADMIN:A', 'ADMIN:C', 'FACULTY:A'])
  })

  it('el estacionamiento de profesores y las aulas solo aplican a FACULTY', () => {
    expect(fila('FACULTY', 'A', 'PARK_FAC')).toBeTruthy()
    expect(fila('ADMIN', 'A', 'PARK_FAC')).toBeUndefined()
    expect(fila('ADMIN', 'C', 'TEACH_AULAS')).toBeUndefined()
  })

  it('a un punto exterior: caminata más el bajar desde el nivel de trabajo a PB', () => {
    const f = fila('FACULTY', 'A', 'PARK_FAC')!
    expect(f.dist).toBeCloseTo(90)
    expect(f.hMin).toBeCloseTo(1.8)
    expect(f.vOrigen).toBe(1) // nivel 3 → PB: 2 niveles × 0.5
    expect(f.vDestino).toBe(0)
    expect(f.total).toBe(3) // 2.8 → 3
    expect(f.enSitio).toBe(false)
  })

  it('un servicio en el mismo edificio: sin caminata, solo la diferencia de niveles', () => {
    const f = fila('ADMIN', 'A', 'CAFE_A')!
    expect(f).toMatchObject({ dist: 0, vOrigen: 0, vDestino: 0.5, total: 0.5, enSitio: true })
  })

  it('un servicio en otro edificio: caminata a su acceso y subir de PB a su nivel', () => {
    const f = fila('ADMIN', 'C', 'CAFE_A')!
    expect(f.dist).toBeCloseTo(200)
    expect(f.vOrigen).toBe(1) // sótano −1 → PB 1: 2 niveles
    expect(f.vDestino).toBe(0.5) // PB → nivel 2
    expect(f.total).toBe(5.5)
  })

  it('aulas desde una parametrización (servicio en otro edificio)', () => {
    const f = fila('FACULTY', 'A', 'TEACH_AULAS')!
    expect(f.dist).toBeCloseTo(100)
    expect(f.total).toBe(redondear(2 + 1 + 1, 0.5))
  })

  it('el más cercano de cada tipo, por origen y población', () => {
    const m = masCercanosPorTipo(r.rutas)
    expect(m.get('ADMIN:C')?.get('ACCESS')?.destino).toBe('ACCESS_01')
    expect(fila('ADMIN', 'C', 'ACCESS_01')!.masCercano).toBe(true)
  })

  it('en un empate de minutos, el más cercano es uno solo: el de menor distancia', () => {
    const dos = { ...archivo, destinos: [...archivo.destinos, { id: 'ACCESS_02', x: 50, y: -40, attrs: { TYPE: 'ACCESS', GROUP: 'ALL', LEVEL: '0' } }] }
    const x = calcularRecorridos(dos, { ...params, velocidad: 1000, redondeo: 10 })
    const acc = x.rutas.filter((f) => f.poblacion === 'ADMIN' && f.origen === 'A' && f.tipo === 'ACCESS')
    expect(acc.map((f) => f.total)).toEqual([0, 0])
    expect(acc.filter((f) => f.masCercano).map((f) => f.destino)).toEqual(['ACCESS_02'])
  })

  it('simulación: apagar un destino o cambiar el nivel de una base mueve los tiempos', () => {
    const sin = calcularRecorridos(archivo, { ...params, apagados: ['CAFE_A'] })
    expect(sin.rutas.some((x) => x.destino === 'CAFE_A')).toBe(false)
    const abajo = calcularRecorridos(archivo, { ...params, niveles: { A: 1 } })
    expect(abajo.rutas.find((x) => x.poblacion === 'FACULTY' && x.origen === 'A' && x.destino === 'PARK_FAC')!.vOrigen).toBe(0)
    const rapido = calcularRecorridos(archivo, { ...params, velocidad: 100 })
    expect(rapido.rutas.find((x) => x.poblacion === 'FACULTY' && x.origen === 'A' && x.destino === 'PARK_FAC')!.hMin).toBeCloseTo(0.9)
  })

  it('cada ruta trae su camino sobre la red', () => {
    const f = fila('FACULTY', 'A', 'PARK_FAC')!
    expect(f.camino).toEqual([0, 0, 50, 0, 50, -40])
  })

  it('un punto lejos de la red queda desconectado y su ruta es imposible', () => {
    const roto = { ...archivo, destinos: [...archivo.destinos, { id: 'HEALTH', x: 500, y: 500, attrs: { TYPE: 'HEALTH', GROUP: 'ALL', LEVEL: '1' } }] }
    const x = calcularRecorridos(roto, params)
    expect(x.avisos.some((a) => a.includes('HEALTH'))).toBe(true)
    expect(x.rutas.find((f) => f.destino === 'HEALTH')!.total).toBeNull()
  })
})

describe('matriz', () => {
  it('una fila por base: el más cercano por columna; aulas con mediana y rango sin los internos', () => {
    const extra = recorridosDe({
      ...params,
      servicios: [...params.servicios, { id: 'TEACH_A', nombre: 'Aulas A', tipo: 'TEACHING', edificio: 'A', nivel: 2, grupo: 'FACULTY' }],
    })
    const r = calcularRecorridos(archivo, extra)
    const m = matriz(r.rutas, 'FACULTY').get('A')!
    // aulas: interna 0.5 y la de AULAS 4 → mediana 2.25, rango solo de las externas
    expect(m.get('aulas')).toMatchObject({ min: 2.25, rango: [4, 4] })
    expect(m.get('estac')!.ruta.destino).toBe('PARK_FAC')
    expect(m.has('salud')).toBe(false)
    expect(matriz(r.rutas, 'ADMIN').get('A')!.has('aulas')).toBe(false)
  })
  it('bandas del reporte', () => {
    expect([2, 2.5, 4, 6, 7.5, 9].map(banda)).toEqual([1, 2, 2, 3, 4, 5])
  })
})

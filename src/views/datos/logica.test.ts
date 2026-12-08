import { describe, expect, it } from 'vitest'
import { anchosColumnas, borrarNodo, dependientes, estadoLiga, filtroDesdeMarcas, moverColumna, nombreNuevo, rangoVisible } from './logica.ts'
import { proyectoVacio, type Liga, type Proyecto } from '../../engine/datos/proyecto.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { huella } from '../../engine/datos/tabla.ts'

describe('rangoVisible', () => {
  it('solo las filas visibles más 10 de margen, sin salirse', () => {
    expect(rangoVisible(0, 280, 28, 1000)).toEqual({ desde: 0, hasta: 20 })
    expect(rangoVisible(2800, 280, 28, 1000)).toEqual({ desde: 90, hasta: 120 })
    expect(rangoVisible(27950, 280, 28, 1000)).toEqual({ desde: 988, hasta: 1000 })
    expect(rangoVisible(0, 280, 28, 5)).toEqual({ desde: 0, hasta: 5 })
  })
})

describe('anchosColumnas', () => {
  it('por contenido, con mínimo y tope de 320 px', () => {
    const [a, b] = anchosColumnas({ columnas: ['A', 'Columna'], filas: [['x', 'y'.repeat(200)]] })
    expect(a).toBeGreaterThanOrEqual(56)
    expect(a).toBeLessThan(b)
    expect(b).toBe(320)
  })
})

describe('filtroDesdeMarcas', () => {
  const opciones = ['A', 'B', 'C']
  it('todo marcado = sin filtro', () => {
    expect(filtroDesdeMarcas(opciones, true, new Set(opciones), true)).toBeNull()
    expect(filtroDesdeMarcas(opciones, false, new Set(opciones), false)).toBeNull()
  })
  it('una parte marcada = filtro con esos valores y las vacías si se marcaron', () => {
    expect(filtroDesdeMarcas(opciones, true, new Set(['A', 'C']), false)).toEqual({ valores: ['A', 'C'], vacias: false })
    expect(filtroDesdeMarcas(opciones, true, new Set(), true)).toEqual({ valores: [], vacias: true })
  })
  it('nada marcado no es válido', () => {
    expect(() => filtroDesdeMarcas(opciones, true, new Set(), false)).toThrow()
  })
})

describe('moverColumna', () => {
  it('mueve sin perder ni repetir', () => {
    expect(moverColumna(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moverColumna(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(moverColumna(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })
})

describe('estadoLiga', () => {
  const vista: Vista = { tabla: { columnas: ['ID'], filas: [['1'], ['2']] }, llaves: ['1', '2'], faltantes: [] }
  const base: Liga = {
    id: 'l', subrama: 's', capa: 'espacios', tipo: 'id', llaves: [], llaveGranular: null, roles: {}, valorFlotante: null,
    decisiones: [], multiEspacio: {}, aprobada: null,
  }
  const aprobada = (huellaDatos: string): Liga => ({
    ...base, aprobada: { fecha: '', autor: '', huellaDatos, llavesFilas: [], resultado: {} },
  })
  it('sin liga, pendiente, aprobada y desactualizada', () => {
    expect(estadoLiga(undefined, vista, 'm')).toBe('sin')
    expect(estadoLiga(base, vista, 'm')).toBe('pendiente')
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), vista, 'm')).toBe('aprobada')
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), vista, 'otro')).toBe('desactualizada')
    // sin vista (el Excel no se pudo leer) no se puede saber: se queda como aprobada
    expect(estadoLiga(aprobada('x'), null, 'm')).toBe('aprobada')
  })
  it('sin huella del modelo (todavía no se lee) no se sabe si cambió: se queda como aprobada', () => {
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), vista, null)).toBe('aprobada')
    expect(estadoLiga(aprobada('otra'), vista, null)).toBe('aprobada')
  })
})

describe('borrar en cascada y nombres nuevos', () => {
  const p: Proyecto = {
    ...proyectoVacio(),
    madres: [
      { id: 'm1', archivo: 'a.xlsx', hoja: 'H', filaEncabezados: 1, llaveFila: null, huella: '' },
      { id: 'm2', archivo: 'b.xlsx', hoja: 'H', filaEncabezados: 1, llaveFila: null, huella: '' },
    ],
    ramas: [
      { id: 'r1', madre: 'm1', nombre: 'Rama nueva', columnas: [] },
      { id: 'r2', madre: 'm2', nombre: 'Otra', columnas: [] },
    ],
    subramas: [
      { id: 's1', rama: 'r1', nombre: 'S', filtros: {}, filasOcultas: [] },
      { id: 's2', rama: 'r2', nombre: 'S', filtros: {}, filasOcultas: [] },
    ],
    ligas: [
      { id: 'l1', subrama: 's1', capa: 'espacios', tipo: 'id', llaves: [], llaveGranular: null, roles: {}, valorFlotante: null, decisiones: [], multiEspacio: {}, aprobada: null },
    ],
  }
  it('borrar una madre se lleva sus ramas, sub-ramas y ligas, y nada más', () => {
    const q = borrarNodo(p, { tipo: 'madre', id: 'm1' })
    expect(q.madres.map((x) => x.id)).toEqual(['m2'])
    expect(q.ramas.map((x) => x.id)).toEqual(['r2'])
    expect(q.subramas.map((x) => x.id)).toEqual(['s2'])
    expect(q.ligas).toEqual([])
  })
  it('borrar una sub-rama se lleva su liga', () => {
    const q = borrarNodo(p, { tipo: 'subrama', id: 's1' })
    expect(q.subramas.map((x) => x.id)).toEqual(['s2'])
    expect(q.ramas).toHaveLength(2)
    expect(q.ligas).toEqual([])
  })
  it('cuenta lo que se borraría', () => {
    expect(dependientes(p, { tipo: 'madre', id: 'm1' })).toEqual({ ramas: 1, subramas: 1, ligas: 1 })
    expect(dependientes(p, { tipo: 'rama', id: 'r2' })).toEqual({ ramas: 0, subramas: 1, ligas: 0 })
  })
  it('nombre nuevo sin repetir', () => {
    expect(nombreNuevo(['Rama nueva'], 'Rama nueva')).toBe('Rama nueva 2')
    expect(nombreNuevo(['Otra'], 'Rama nueva')).toBe('Rama nueva')
  })
})

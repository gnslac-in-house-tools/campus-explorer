import { describe, expect, it } from 'vitest'
import type { RawSpace } from '../types.ts'
import type { Capa, Liga } from './proyecto.ts'
import type { ResultadoId } from './ligaId.ts'
import type { Vista } from './recetas.ts'
import { huella } from './tabla.ts'
import {
  ANTERIOR, anteriorDe, aplicarCapaEspacios, aplicarLigas, caracteristicasDe, espaciosDeConteo, espaciosDeLiga, estadoLiga,
  huellaDatos, propiedadesModelo, valoresDePropiedad,
} from './capas.ts'

const espacio = (guid: string, attrs: Record<string, string>): RawSpace => ({
  guid, layer: '', attrs, tris: [], edges: [], area: 0, areaCaras: 0, z0: 0, h: 0, sinGeometria: true,
})
const resultado = (asignados: ResultadoId['asignados']): ResultadoId => ({
  asignados, sinFila: [], sinGeometria: [], duplicadosModelo: [], conflictos: [],
})
const base: Liga = {
  id: 'l', subrama: 's', capa: 'espacios', tipo: 'id', llaves: [], llaveGranular: null, roles: {}, valorFlotante: null,
  decisiones: [], multiEspacio: {}, aprobada: null,
}
const aprobadaCon = (l: Partial<Liga>, r: ResultadoId): Liga => ({
  ...base, ...l, aprobada: { fecha: '', autor: '', huellaDatos: '', llavesFilas: [], resultado: r },
})
const CAPAS: Capa[] = [
  { id: 'espacios', nombre: 'Espacios', clase: 'caracteristicas' },
  { id: 'empleados', nombre: 'Empleados', clase: 'conteo' },
]

describe('aplicarCapaEspacios', () => {
  it('reemplaza el attr y guarda el valor viejo en __anterior (solo de lo que cambió)', () => {
    const spaces = [espacio('g1', { ID: '1-101', Nombre: 'Sala', Categoría: 'Trabajo' }), espacio('g2', { ID: '2-202', Nombre: 'Aula' })]
    const r = resultado({ g1: { Nombre: 'Oficina', Categoría: 'Trabajo', Dirección: 'A' } })
    const out = aplicarCapaEspacios(spaces, r)
    expect(out[0].attrs.Nombre).toBe('Oficina')
    expect(out[0].attrs['Dirección']).toBe('A')
    expect(JSON.parse(out[0].attrs[ANTERIOR])).toEqual({ Nombre: 'Sala', Dirección: '' })
    expect(anteriorDe(out[0].attrs)).toEqual({ Nombre: 'Sala', Dirección: '' })
    // sin cambios: el mismo objeto
    expect(out[1]).toBe(spaces[1])
  })

  it('no muta la entrada', () => {
    const spaces = [espacio('g1', { ID: '1', Nombre: 'Sala' })]
    aplicarCapaEspacios(spaces, resultado({ g1: { Nombre: 'Oficina' } }))
    expect(spaces[0].attrs).toEqual({ ID: '1', Nombre: 'Sala' })
  })

  it('sin resultado no cambia nada', () => {
    const spaces = [espacio('g1', { ID: '1', Nombre: 'Sala' })]
    expect(aplicarCapaEspacios(spaces, null)).toBe(spaces)
  })

  it('sin diferencias no agrega __anterior', () => {
    const spaces = [espacio('g1', { ID: '1', Nombre: 'Sala' })]
    const out = aplicarCapaEspacios(spaces, resultado({ g1: { Nombre: 'Sala' } }))
    expect(out[0]).toBe(spaces[0])
    expect(out[0].attrs[ANTERIOR]).toBeUndefined()
  })

  it('nunca escribe el ID ni llaves internas (__…)', () => {
    const spaces = [espacio('g1', { ID: '1', Nombre: 'Sala' })]
    const out = aplicarCapaEspacios(spaces, resultado({ g1: { ID: '9', __x: 'y', Nombre: 'Sala' } }))
    expect(out[0].attrs).toEqual({ ID: '1', Nombre: 'Sala' })
  })

  it('dos capas seguidas: __anterior conserva el valor del .3dm, y se quita si vuelve a él', () => {
    const spaces = [espacio('g1', { ID: '1', Nombre: 'Sala', Categoría: 'Trabajo' })]
    const una = aplicarCapaEspacios(spaces, resultado({ g1: { Nombre: 'Oficina', Categoría: 'Apoyo' } }))
    const dos = aplicarCapaEspacios(una, resultado({ g1: { Nombre: 'Bodega', Categoría: 'Trabajo' } }))
    expect(dos[0].attrs.Nombre).toBe('Bodega')
    expect(anteriorDe(dos[0].attrs)).toEqual({ Nombre: 'Sala' })
  })
})

describe('aplicarLigas', () => {
  const spaces = [espacio('g1', { ID: '1', Nombre: 'Sala' })]
  it('aplica en orden solo las ligas aprobadas a capas de características; la posterior gana', () => {
    const ligas: Liga[] = [
      aprobadaCon({ id: 'a' }, resultado({ g1: { Nombre: 'Oficina', Piso: '1' } })),
      { ...base, id: 'pendiente' },
      aprobadaCon({ id: 'conteo', capa: 'empleados', tipo: 'propiedades' }, resultado({ g1: { Nombre: 'No' } })),
      aprobadaCon({ id: 'b' }, resultado({ g1: { Nombre: 'Bodega' } })),
    ]
    const out = aplicarLigas(spaces, ligas, CAPAS)
    expect(out[0].attrs.Nombre).toBe('Bodega')
    expect(out[0].attrs.Piso).toBe('1')
    expect(anteriorDe(out[0].attrs)).toEqual({ Nombre: 'Sala', Piso: '' })
  })
  it('sin ligas aprobadas regresa la misma lista; `excepto` deja fuera una liga', () => {
    expect(aplicarLigas(spaces, [{ ...base }], CAPAS)).toBe(spaces)
    const ligas = [aprobadaCon({ id: 'a' }, resultado({ g1: { Nombre: 'Oficina' } }))]
    expect(aplicarLigas(spaces, ligas, CAPAS, 'a')).toBe(spaces)
  })
})

describe('espaciosDeLiga', () => {
  it('id = attrs.ID y anterior sin el ID ni las llaves internas', () => {
    const [e] = espaciosDeLiga([espacio('g1', { ID: '1-101', Nombre: 'Sala', [ANTERIOR]: '{}' })])
    expect(e).toEqual({ guid: 'g1', id: '1-101', anterior: { Nombre: 'Sala' } })
    expect(espaciosDeLiga([espacio('g2', {})])[0].id).toBe('')
  })
})

describe('caracteristicasDe', () => {
  it('los campos que llegan por capa, con lo anterior del .3dm si difiere', () => {
    const spaces = [espacio('g1', { ID: '1', Nombre: 'Sala', Categoría: 'Trabajo' })]
    const ligas = [aprobadaCon({ id: 'a' }, resultado({ g1: { Nombre: 'Oficina', Categoría: 'Trabajo' } }))]
    const [s] = aplicarLigas(spaces, ligas, CAPAS)
    expect(caracteristicasDe('g1', s.attrs, ligas, CAPAS)).toEqual([
      { campo: 'Categoría', valor: 'Trabajo', anterior: null },
      { campo: 'Nombre', valor: 'Oficina', anterior: 'Sala' },
    ])
    expect(caracteristicasDe('otro', {}, ligas, CAPAS)).toEqual([])
  })
})

describe('estadoLiga', () => {
  const vista: Vista = { tabla: { columnas: ['ID'], filas: [['1'], ['2']] }, llaves: ['1', '2'], faltantes: [] }
  const aprobada = (h: string): Liga => ({
    ...base, aprobada: { fecha: '', autor: '', huellaDatos: h, llavesFilas: [], resultado: resultado({}) },
  })
  it('huellaDatos = huella de la tabla + huella del modelo', () => {
    expect(huellaDatos(vista, 'm')).toBe(huella(vista.tabla) + 'm')
  })
  it('sin liga, pendiente, aprobada y desactualizada', () => {
    expect(estadoLiga(undefined, vista, 'm')).toBe('sin')
    expect(estadoLiga(base, vista, 'm')).toBe('pendiente')
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), vista, 'm')).toBe('aprobada')
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), vista, 'otro')).toBe('desactualizada')
    const otraVista: Vista = { ...vista, tabla: { columnas: ['ID'], filas: [['1']] } }
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), otraVista, 'm')).toBe('desactualizada')
    // sin vista (el Excel no se pudo leer) no se puede saber: se queda como aprobada
    expect(estadoLiga(aprobada('x'), null, 'm')).toBe('aprobada')
  })
  it('sin huella del modelo (todavía no se lee) no se sabe si cambió: se queda como aprobada', () => {
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), vista, null)).toBe('aprobada')
    expect(estadoLiga(aprobada('otra'), vista, null)).toBe('aprobada')
  })
  it('una liga de una capa de conteo desajustada (fuente quitada, nivel sin geometría) está desactualizada', () => {
    expect(estadoLiga(aprobada(huella(vista.tabla) + 'm'), vista, 'm', true)).toBe('desactualizada')
    expect(estadoLiga(aprobada('x'), null, null, true)).toBe('desactualizada')
    expect(estadoLiga(base, vista, 'm', true)).toBe('pendiente')
  })
})

describe('espacios de la liga de conteo', () => {
  const raws = [
    espacio('g1', { ID: '1', Edificio: 'Torre', Nivel: 'n1', Nombre: 'Aula', [ANTERIOR]: '{}' }),
    espacio('g2', { ID: '2', Nombre: 'Sala', Zona: 'Norte' }),
  ]
  // Edificio y Nivel efectivos (los de prepare), no los del User Text
  const efectivos = [
    { guid: 'g1', id: '1', edificio: 'T', nivel: 'N1' },
    { guid: 'g2', id: '2', edificio: 'T', nivel: 'N2' },
  ]
  const es = espaciosDeConteo(efectivos, raws)
  it('props = User Text (sin llaves internas) con Edificio, Nivel e ID efectivos encima', () => {
    expect(es[0]).toEqual({ guid: 'g1', id: '1', props: { ID: '1', Edificio: 'T', Nivel: 'N1', Nombre: 'Aula' } })
    expect(es[1].props).toEqual({ ID: '2', Edificio: 'T', Nivel: 'N2', Nombre: 'Sala', Zona: 'Norte' })
  })
  it('propiedades: Edificio, Nivel e ID primero; luego las demás en orden alfabético', () => {
    expect(propiedadesModelo(es)).toEqual(['Edificio', 'Nivel', 'ID', 'Nombre', 'Zona'])
  })
  it('valores distintos de una propiedad (sin vacíos, ordenados)', () => {
    expect(valoresDePropiedad(es, 'Nivel')).toEqual(['N1', 'N2'])
    expect(valoresDePropiedad(es, 'Zona')).toEqual(['Norte'])
  })
})

describe('la capa «Espacios» nunca escribe Edificio, Nivel ni ID', () => {
  it('un resultado guardado (archivo viejo) con esos campos no los aplica ni los lista', () => {
    const spaces = [espacio('g1', { ID: '1', Edificio: '6', Nivel: 'N3', Nombre: 'Sala' })]
    const r = resultado({ g1: { ID: '9', Edificio: 'Edificio 6', Nivel: '3', Nombre: 'Oficina' } })
    const out = aplicarCapaEspacios(spaces, r)
    expect(out[0].attrs).toMatchObject({ ID: '1', Edificio: '6', Nivel: 'N3', Nombre: 'Oficina' })
    expect(anteriorDe(out[0].attrs)).toEqual({ Nombre: 'Sala' })
    const l = aprobadaCon({ id: 'a' }, r)
    expect(caracteristicasDe('g1', out[0].attrs, [l], CAPAS).map((c) => c.campo)).toEqual(['Nombre'])
  })
})

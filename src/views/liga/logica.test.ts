import { describe, expect, it } from 'vitest'
import { proyectoVacio, type Liga, type Proyecto } from '../../engine/datos/proyecto.ts'
import type { Conflicto, EspacioLiga } from '../../engine/datos/ligaId.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { huella } from '../../engine/datos/tabla.ts'
import {
  agruparPorCampo, aprobarEnProyecto, asignarRol, clave, decisionesDe, ligaAprobada, ligaBorrador, proponerRoles,
  limpiarNormalizacion, repasarDecisiones, sinDecidir, textoCambioExcel,
} from './logica.ts'

const conflictos: Conflicto[] = [
  { id: '2', campo: 'Nombre', opciones: [{ valor: 'Oficina', n: 1, origen: 'tabla' }, { valor: 'Sala', n: 0, origen: 'anterior' }] },
  { id: '1', campo: 'Dirección', opciones: [{ valor: 'A', n: 2, origen: 'tabla' }, { valor: 'B', n: 1, origen: 'tabla' }] },
  { id: '1', campo: 'Nombre', opciones: [{ valor: 'Aula', n: 1, origen: 'tabla' }, { valor: 'Bodega', n: 0, origen: 'anterior' }] },
]

describe('roles', () => {
  it('propone el rol de las columnas cuyo nombre es el del campo (sin acentos ni mayúsculas)', () => {
    expect(proponerRoles(['ID', 'nombre', 'Categoria', 'Otra', 'Dirección'])).toEqual({
      id: 'ID', nombre: 'nombre', categoria: 'Categoria', direccion: 'Dirección',
    })
  })
  it('asignar un rol a una columna se lo quita a la que lo tenía y le quita su rol previo', () => {
    const r = asignarRol({ id: 'A', nombre: 'B' }, 'B', 'id')
    expect(r).toEqual({ id: 'B' })
    expect(asignarRol({ id: 'A' }, 'A', null)).toEqual({})
  })
})

describe('ligaBorrador', () => {
  it('la columna con rol id es la llave, con su normalización', () => {
    const l = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'Clave', nombre: 'Desc' }, normalizacion: { '3': 'N3' }, decisiones: [] })
    expect(l.tipo).toBe('id')
    expect(l.llaves).toEqual([{ columna: 'Clave', propiedad: 'ID', normalizacion: { '3': 'N3' } }])
    expect(l.aprobada).toBeNull()
    expect(l.id).toMatch(/^liga-/)
  })
  it('descarta pares de normalización con origen o destino vacío', () => {
    const l = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'ID' }, normalizacion: { '3': 'N3', '4': '  ', ' ': 'N5' }, decisiones: [] })
    expect(l.llaves[0].normalizacion).toEqual({ '3': 'N3' })
    expect(limpiarNormalizacion({ a: ' b ', c: '' })).toEqual({ a: 'b' })
  })
  it('conserva el id de la liga que se revisa', () => {
    const previa = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'ID' }, normalizacion: {}, decisiones: [] })
    expect(ligaBorrador(previa, { subrama: 's', capa: 'espacios', roles: { id: 'ID' }, normalizacion: {}, decisiones: [] }).id).toBe(previa.id)
  })
})

describe('conflictos y decisiones', () => {
  it('agrupa por campo (orden alfabético) y cuenta los que faltan por decidir', () => {
    const g = agruparPorCampo(conflictos)
    expect(g.map((x) => [x.campo, x.conflictos.length])).toEqual([['Dirección', 1], ['Nombre', 2]])
    expect(sinDecidir(conflictos, { [clave('1', 'Dirección')]: 'A' })).toBe(2)
  })
  it('decisionesDe solo incluye las de conflictos vigentes con un valor de sus opciones', () => {
    const d = decisionesDe(conflictos, { [clave('1', 'Dirección')]: 'B', [clave('2', 'Nombre')]: 'Otro', [clave('9', 'X')]: 'Y' })
    expect(d).toEqual([{ id: '1', campo: 'Dirección', valor: 'B' }])
  })
  it('repasarDecisiones separa las previas vigentes de las que hay que revisar', () => {
    const r = repasarDecisiones(
      [
        { id: '1', campo: 'Dirección', valor: 'B' },
        { id: '2', campo: 'Nombre', valor: 'Otro' },
        { id: '9', campo: 'Nombre', valor: 'X' },
      ],
      conflictos,
    )
    expect(r.vigentes).toEqual({ [clave('1', 'Dirección')]: 'B' })
    expect(r.revisar).toEqual([
      { decision: { id: '2', campo: 'Nombre', valor: 'Otro' }, motivo: 'sinOpcion' },
      { decision: { id: '9', campo: 'Nombre', valor: 'X' }, motivo: 'sinConflicto' },
    ])
  })
})

describe('aprobar', () => {
  const vista: Vista = {
    tabla: { columnas: ['ID', 'Nombre'], filas: [['1', 'Oficina'], ['1', 'Sala'], ['2', 'Aula']] },
    llaves: ['F1', 'F2', 'F3'],
    faltantes: [],
  }
  const espacios: EspacioLiga[] = [{ guid: 'g1', id: '1', anterior: {} }, { guid: 'g2', id: '2', anterior: {} }]
  const borrador = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'ID', nombre: 'Nombre' }, normalizacion: {}, decisiones: [{ id: '1', campo: 'Nombre', valor: 'Sala' }] })

  it('ligaAprobada guarda fecha, autor, huella, llaves de fila y el resultado con las decisiones', () => {
    const l = ligaAprobada(borrador, vista, espacios, 'hm', 'Ana', '2026-01-01T00:00:00.000Z')
    expect(l.aprobada).toMatchObject({ fecha: '2026-01-01T00:00:00.000Z', autor: 'Ana', huellaDatos: huella(vista.tabla) + 'hm', llavesFilas: ['F1', 'F2', 'F3'] })
    expect(l.aprobada?.resultado).toMatchObject({ asignados: { g1: { Nombre: 'Sala' }, g2: { Nombre: 'Aula' } }, conflictos: [] })
  })

  it('aprobarEnProyecto agrega la liga o reemplaza la del mismo id, sin tocar lo demás', () => {
    const p: Proyecto = proyectoVacio()
    const l = ligaAprobada(borrador, vista, espacios, 'hm', 'Ana', 'f')
    const p1 = aprobarEnProyecto(p, l)
    expect(p1.ligas).toEqual([l])
    expect(p.ligas).toEqual([])
    const l2: Liga = { ...l, decisiones: [] }
    const p2 = aprobarEnProyecto(p1, l2)
    expect(p2.ligas).toHaveLength(1)
    expect(p2.ligas[0].decisiones).toEqual([])
    expect(p2.capas).toBe(p.capas)
  })
})

describe('textoCambioExcel', () => {
  it('filas nuevas y que ya no están; sin diferencias de filas lo dice de otra forma', () => {
    expect(textoCambioExcel({ nuevas: ['a', 'b'], idas: ['c'] })).toBe('El Excel cambió: 2 filas nuevas, 1 que ya no está')
    expect(textoCambioExcel({ nuevas: ['a'], idas: [] })).toBe('El Excel cambió: 1 fila nueva, 0 que ya no están')
    expect(textoCambioExcel({ nuevas: [], idas: [] })).toBe('Cambiaron los valores del Excel o el modelo')
  })
})

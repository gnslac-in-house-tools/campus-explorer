import { describe, expect, it } from 'vitest'
import type { Vista } from './recetas.ts'
import type { Liga } from './proyecto.ts'
import { CAMPO_DE_ROL, esCampoDelModelo, ligarPorId, resolverTodos } from './ligaId.ts'
import type { Conflicto, EspacioLiga } from './ligaId.ts'

function vista(filas: string[][], columnas = ['ID', 'Nombre', 'Dirección']): Vista {
  return { tabla: { columnas, filas }, llaves: filas.map((_, i) => `F${i + 1}`), faltantes: [] }
}
function liga(extra: Partial<Liga> = {}): Liga {
  return {
    id: 'l1', subrama: 's1', capa: 'espacios', tipo: 'id',
    llaves: [{ columna: 'ID', propiedad: 'ID', normalizacion: {} }], llaveGranular: null,
    roles: { id: 'ID', nombre: 'Nombre', direccion: 'Dirección' }, valorFlotante: null,
    decisiones: [], multiEspacio: {}, aprobada: null, ...extra,
  }
}
const esp = (guid: string, id: string, anterior: Record<string, string> = {}): EspacioLiga => ({ guid, id, anterior })

describe('CAMPO_DE_ROL', () => {
  it('nombra los campos del modelo por rol', () => {
    expect(CAMPO_DE_ROL.nombre).toBe('Nombre')
    expect(CAMPO_DE_ROL.categoria).toBe('Categoría')
    expect(CAMPO_DE_ROL.asientos).toBe('Número de asientos')
    expect(CAMPO_DE_ROL.cdDirectivo).toBe('CD Directivo')
    expect(CAMPO_DE_ROL.numEspacio).toBe('Num. espacio')
    expect(CAMPO_DE_ROL.id).toBe('ID')
  })
})

describe('ligarPorId', () => {
  it('asigna cuando todas las filas del ID coinciden', () => {
    const v = vista([['1-101', 'Oficina', 'A'], ['1-101', 'Oficina', 'A'], ['1-101', 'Oficina', 'A']])
    const r = ligarPorId(v, liga(), [esp('g1', '1-101'), esp('g2', '2-202')])
    expect(r.asignados.g1.Nombre).toBe('Oficina')
    expect(r.asignados.g1['Dirección']).toBe('A')
    expect(r.conflictos).toEqual([])
    expect(r.sinFila).toEqual(['g2'])
    expect(r.sinGeometria).toEqual([])
    expect(r.duplicadosModelo).toEqual([])
  })

  it('no asigna la columna del ID como campo', () => {
    const r = ligarPorId(vista([['1-101', 'Oficina', 'A']]), liga(), [esp('g1', '1-101')])
    expect(Object.keys(r.asignados.g1).sort()).toEqual(['Dirección', 'Nombre'])
  })

  it('usa el nombre de la columna cuando no tiene rol', () => {
    const v = vista([['1-101', 'Oficina', 'A']])
    const r = ligarPorId(v, liga({ roles: { id: 'ID' } }), [esp('g1', '1-101')])
    expect(r.asignados.g1.Nombre).toBe('Oficina')
    expect(r.asignados.g1['Dirección']).toBe('A')
  })

  it('valores distintos en filas del mismo ID dan un conflicto con conteos; una Decisión lo resuelve', () => {
    const v = vista([['1-101', 'Oficina', 'A'], ['1-101', 'Oficina', 'A'], ['1-101', 'Oficina', 'B']])
    const r = ligarPorId(v, liga(), [esp('g1', '1-101')])
    expect(r.conflictos).toEqual([{
      id: '1-101', campo: 'Dirección',
      opciones: [{ valor: 'A', n: 2, origen: 'tabla' }, { valor: 'B', n: 1, origen: 'tabla' }],
    }])
    expect(r.asignados.g1).toEqual({ Nombre: 'Oficina' })

    const r2 = ligarPorId(v, liga({ decisiones: [{ id: '1-101', campo: 'Dirección', valor: 'A' }] }), [esp('g1', '1-101')])
    expect(r2.conflictos).toEqual([])
    expect(r2.asignados.g1['Dirección']).toBe('A')
  })

  it('una anterior distinta de la tabla es un conflicto con opción de origen anterior', () => {
    const v = vista([['1-101', 'Oficina', 'A']])
    const r = ligarPorId(v, liga(), [esp('g1', '1-101', { Nombre: 'Sala' })])
    expect(r.conflictos).toEqual([{
      id: '1-101', campo: 'Nombre',
      opciones: [{ valor: 'Oficina', n: 1, origen: 'tabla' }, { valor: 'Sala', n: 0, origen: 'anterior' }],
    }])
    expect(r.asignados.g1.Nombre).toBeUndefined()
    expect(r.asignados.g1['Dirección']).toBe('A')
  })

  it('una anterior igual a la tabla, o vacía, no es conflicto', () => {
    const v = vista([['1-101', 'Oficina', 'A']])
    const r = ligarPorId(v, liga(), [esp('g1', '1-101', { Nombre: 'Oficina', 'Dirección': '' })])
    expect(r.conflictos).toEqual([])
    expect(r.asignados.g1).toEqual({ Nombre: 'Oficina', 'Dirección': 'A' })
  })

  it('una fila cuyo ID no está en el modelo va a sinGeometria; un espacio sin fila, a sinFila', () => {
    const v = vista([['1-101', 'Oficina', 'A'], ['9-999', 'Aula', 'B']])
    const r = ligarPorId(v, liga(), [esp('g1', '1-101'), esp('g2', '3-303')])
    expect(r.sinGeometria).toEqual([{ llave: 'F2', id: '9-999' }])
    expect(r.sinFila).toEqual(['g2'])
  })

  it('las filas con ID vacío no entran ni son faltantes de geometría; los espacios con ID vacío van a sinFila', () => {
    const v = vista([['', 'Oficina', 'A'], ['1-101', 'Aula', 'B']])
    const r = ligarPorId(v, liga(), [esp('g1', '1-101'), esp('g2', '')])
    expect(r.sinGeometria).toEqual([])
    expect(r.sinFila).toEqual(['g2'])
  })

  it('un ID repetido en el modelo asigna a todas las geometrías y se lista en duplicadosModelo', () => {
    const v = vista([['1-101', 'Oficina', 'A']])
    const r = ligarPorId(v, liga(), [esp('g1', '1-101'), esp('g2', ' 1-101 ')])
    expect(r.asignados.g1.Nombre).toBe('Oficina')
    expect(r.asignados.g2.Nombre).toBe('Oficina')
    expect(r.duplicadosModelo).toEqual(['1-101'])
  })

  it('normaliza el ID del lado del dataset con la tabla de la llave', () => {
    const v = vista([[' 3 ', 'Oficina', 'A']])
    const l = liga({ llaves: [{ columna: 'ID', propiedad: 'ID', normalizacion: { '3': 'N3' } }] })
    const r = ligarPorId(v, l, [esp('g1', 'N3')])
    expect(r.asignados.g1.Nombre).toBe('Oficina')
    expect(r.sinGeometria).toEqual([])
  })

  it('ordena las opciones por frecuencia y luego alfabéticamente; la anterior solo si es distinta', () => {
    const v = vista([['1', 'x', 'B'], ['1', 'x', 'A'], ['1', 'x', 'C'], ['1', 'x', 'C']])
    const r = ligarPorId(v, liga(), [esp('g1', '1', { 'Dirección': 'B' })])
    expect(r.conflictos[0].opciones.map((o) => [o.valor, o.n, o.origen])).toEqual([
      ['C', 2, 'tabla'], ['A', 1, 'tabla'], ['B', 1, 'tabla'],
    ])
  })

  it('ID con 2+ geometrías: si la tabla difiere de la anterior de CUALQUIERA, es conflicto con cada anterior distinta', () => {
    const v = vista([['1-101', 'Oficina', 'A']])
    const r = ligarPorId(v, liga(), [
      esp('g1', '1-101', { Nombre: 'Oficina' }),
      esp('g2', '1-101', { Nombre: 'Sala' }),
      esp('g3', '1-101', { Nombre: 'Bodega' }),
      esp('g4', '1-101', { Nombre: '' }),
    ])
    expect(r.conflictos).toEqual([{
      id: '1-101', campo: 'Nombre',
      opciones: [
        { valor: 'Oficina', n: 1, origen: 'tabla' },
        { valor: 'Bodega', n: 0, origen: 'anterior' },
        { valor: 'Sala', n: 0, origen: 'anterior' },
      ],
    }])
    expect(r.asignados.g1.Nombre).toBeUndefined()
    expect(r.asignados.g2['Dirección']).toBe('A')
    // todas iguales a la tabla (o vacías): sin conflicto
    const r2 = ligarPorId(v, liga(), [esp('g1', '1-101', { Nombre: 'Oficina' }), esp('g2', '1-101')])
    expect(r2.conflictos).toEqual([])
    expect(r2.asignados.g2.Nombre).toBe('Oficina')
  })

  it('una columna con otro nombre y rol «nombre» asigna «Nombre»; una Decisión sobre «Nombre» se aplica', () => {
    const v = vista([['1-101', 'Oficina'], ['1-101', 'Sala']], ['ID', 'Descripción'])
    const l = liga({ roles: { id: 'ID', nombre: 'Descripción' } })
    const r = ligarPorId(v, l, [esp('g1', '1-101')])
    expect(r.conflictos.map((c) => c.campo)).toEqual(['Nombre'])
    const r2 = ligarPorId(v, { ...l, decisiones: [{ id: '1-101', campo: 'Nombre', valor: 'Sala' }] }, [esp('g1', '1-101')])
    expect(r2.conflictos).toEqual([])
    expect(r2.asignados.g1).toEqual({ Nombre: 'Sala' })
    const r3 = ligarPorId(vista([['1-101', 'Oficina']], ['ID', 'Descripción']), l, [esp('g1', '1-101')])
    expect(r3.asignados.g1).toEqual({ Nombre: 'Oficina' })
  })

  it('lanza si la liga no tiene columna de ID en la vista', () => {
    expect(() => ligarPorId(vista([]), liga({ roles: {}, llaves: [] }), [])).toThrow('La liga no tiene columna de ID')
    expect(() => ligarPorId(vista([]), liga({ roles: { id: 'Nada' } }), [])).toThrow('La liga no tiene columna de ID')
  })
})

describe('resolverTodos', () => {
  const conflictos: Conflicto[] = [
    { id: '1', campo: 'Dirección', opciones: [{ valor: 'A', n: 2, origen: 'tabla' }, { valor: 'B', n: 1, origen: 'tabla' }] },
    { id: '2', campo: 'Nombre', opciones: [{ valor: 'Oficina', n: 1, origen: 'tabla' }, { valor: 'Sala', n: 0, origen: 'anterior' }] },
  ]
  it('masFrecuente y nuevo eligen la primera opción de la tabla', () => {
    const esperado = [{ id: '1', campo: 'Dirección', valor: 'A' }, { id: '2', campo: 'Nombre', valor: 'Oficina' }]
    expect(resolverTodos(conflictos, 'masFrecuente')).toEqual(esperado)
    expect(resolverTodos(conflictos, 'nuevo')).toEqual(esperado)
  })
  it('anterior elige la anterior cuando existe y si no la más frecuente', () => {
    expect(resolverTodos(conflictos, 'anterior')).toEqual([
      { id: '1', campo: 'Dirección', valor: 'A' }, { id: '2', campo: 'Nombre', valor: 'Sala' },
    ])
  })
})

describe('Edificio, Nivel e ID no son características', () => {
  it('una columna «Edificio» o «Nivel» (por nombre o por rol) no llega al espacio ni da conflicto', () => {
    const v = vista([['1-101', 'Edificio 6', '3', 'Oficina', 'P']], ['ID', 'Edificio', 'Piso', 'Nombre', 'Clave'])
    const r = ligarPorId(v, liga({ roles: { id: 'ID', nivel: 'Piso', nombre: 'Nombre', numEspacio: 'Clave' } }), [
      esp('g1', '1-101', { Edificio: '6', Nivel: 'N3' }),
    ])
    expect(Object.keys(r.asignados.g1).sort()).toEqual(['Nombre', 'Num. espacio'])
    expect(r.conflictos).toEqual([])
  })
  it('esCampoDelModelo dice cuáles son', () => {
    expect(['ID', 'Edificio', 'Nivel', 'Nombre'].map(esCampoDelModelo)).toEqual([true, true, true, false])
  })
})

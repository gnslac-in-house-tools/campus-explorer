import { describe, expect, it } from 'vitest'
import type { RawSpace } from '../types.ts'
import { correccionesPerdidas, difModelo, difTabla } from './diferencias.ts'

const esp = (guid: string, attrs: Record<string, string>, area = 10): RawSpace => ({
  guid,
  layer: '',
  attrs,
  tris: [],
  edges: [],
  area,
  areaCaras: area,
  z0: 0,
  h: 3,
  sinGeometria: false,
})

describe('difModelo', () => {
  const antes = [
    esp('a', { ID: 'E-1', Vicerrectoría: 'X', Categoría: 'Soporte' }),
    esp('b', { ID: 'E-2', Vicerrectoría: 'Y' }),
    esp('c', { ID: 'E-3' }),
    esp('d', { ID: 'Por validar' }),
  ]
  const despues = [
    esp('a', { ID: 'E-1', Vicerrectoría: 'Compartido', Categoría: 'Soporte' }),
    esp('b', { ID: 'E-2', Vicerrectoría: 'Y' }, 12),
    esp('c2', { ID: 'E-3' }),
    esp('d', { ID: 'E-4' }),
    esp('e', { ID: 'E-5' }),
  ]
  const d = difModelo(antes, despues, [{ edificio: '1', nivel: 'N1', area: 100 }], [{ edificio: '1', nivel: 'N1', area: 90 }])

  it('agregados, quitados y rehechos (guid nuevo con un ID que ya estaba)', () => {
    expect(d.agregados.map((x) => x.id)).toEqual(['E-5'])
    expect(d.quitados.map((x) => x.id)).toEqual([])
    expect(d.rehechos.map((x) => x.id)).toEqual(['E-3'])
  })
  it('cambios por campo y de geometría', () => {
    expect(d.porCampo).toEqual({ Vicerrectoría: 1, ID: 1 })
    expect(d.geometria).toBe(1)
    expect(d.cambiados).toBe(3)
    expect(d.ejemplos['Vicerrectoría'][0]).toEqual({ id: 'E-1', antes: 'X', despues: 'Compartido' })
  })
  it('conteos de valores que cambiaron y área útil', () => {
    expect(d.conteos['Vicerrectoría']).toEqual(
      expect.arrayContaining([
        { valor: 'Compartido', antes: 0, despues: 1 },
        { valor: 'X', antes: 1, despues: 0 },
      ]),
    )
    expect(d.porValidar).toEqual({ antes: 1, despues: 0 })
    expect(d.areaUtil.niveles).toEqual([{ clave: '1|N1', antes: 100, despues: 90 }])
  })
})

describe('difTabla', () => {
  it('filas por llave y columnas', () => {
    const antes = { columnas: ['ID', 'Edificio'], filas: [['1', 'A'], ['2', 'B'], ['3', 'C']] }
    const despues = { columnas: ['ID', 'Edificio', 'Nueva'], filas: [['1', 'A', ''], ['2', 'Z', ''], ['4', 'D', ''], ['4', 'D', '']] }
    const d = difTabla(antes, despues, 'ID')
    expect(d.columnasNuevas).toEqual(['Nueva'])
    expect(d.columnasQuitadas).toEqual([])
    expect(d.filas).toEqual({ antes: 3, despues: 4 })
    expect(d.agregadas).toBe(1)
    expect(d.quitadas).toBe(1)
    expect(d.cambiadas).toBe(1)
    expect(d.porColumna).toEqual({ Edificio: 1 })
    expect(d.llavesDuplicadas).toBe(1)
  })
})

describe('correccionesPerdidas', () => {
  it('lo que cambiamos sobre el original del cliente y la entrega nueva no trae', () => {
    const original = [esp('a', { ID: 'X-1' }), esp('b', { ID: 'X-2' })]
    const activo = [esp('a', { ID: 'E-1' }), esp('b', { ID: 'E-2' })]
    const llegada = [esp('a', { ID: 'E-1' }), esp('b', { ID: 'E-9' })]
    expect(correccionesPerdidas(original, activo, llegada)).toEqual([{ guid: 'b', id: 'E-2', campo: 'ID', nuestro: 'E-2', llega: 'E-9' }])
  })
})

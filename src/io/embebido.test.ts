import { describe, expect, it } from 'vitest'
import { abrirPaquete, armarPaquete, excelsAHornear } from './embebido.ts'

describe('paquete de la carpeta embebida', () => {
  it('devuelve los mismos archivos, en orden, y los modelos ya leídos', () => {
    const a = new TextEncoder().encode('{"version":1}')
    const b = new Uint8Array([1, 2, 3, 250])
    const vacio = new Uint8Array(0)
    const modelo = { nombre: 'm.3dm', spaces: [], avisos: ['x'] }
    const p = armarPaquete(
      { nombre: 'datos', archivos: [{ nombre: 'p.json', tamano: a.length }, { nombre: 'm.3dm', tamano: 0 }, { nombre: 'b.xlsx', tamano: b.length }], modelos: { 'm.3dm': modelo } },
      [a, vacio, b],
    )
    const { cabecera, archivos } = abrirPaquete(p)
    expect(cabecera.nombre).toBe('datos')
    expect(cabecera.modelos['m.3dm']).toEqual(modelo)
    expect(new TextDecoder().decode(archivos['p.json'])).toBe('{"version":1}')
    expect(archivos['m.3dm'].byteLength).toBe(0)
    expect([...new Uint8Array(archivos['b.xlsx'])]).toEqual([1, 2, 3, 250])
  })
})

describe('excelsAHornear', () => {
  const madres = [{ archivo: 'base.xlsx' }, { archivo: '@modelo' }]
  it('solo los Excel que usa alguna madre del proyecto (sin importar mayúsculas)', () => {
    expect(excelsAHornear(['Base.xlsx', 'espacios-desde-3dm.xlsx', 'otro.xlsx'], madres)).toEqual(['Base.xlsx'])
  })
  it('sin archivo de proyecto, todos', () => {
    expect(excelsAHornear(['a.xlsx', 'b.xlsx'], null)).toEqual(['a.xlsx', 'b.xlsx'])
  })
})

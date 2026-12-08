import { describe, expect, it } from 'vitest'
import type { RawSpace } from '../engine/types.ts'
import { huellaModelo, modeloAUsar } from './load.ts'

const espacio = (guid: string, id?: string): RawSpace => ({
  guid, layer: '', attrs: id === undefined ? {} : { ID: id }, tris: [], edges: [], area: 0, areaCaras: 0, z0: 0, h: 0, sinGeometria: true,
})

describe('huellaModelo', () => {
  it('el mismo conjunto en otro orden da la misma huella', () => {
    const a = huellaModelo([espacio('g1', '1-101'), espacio('g2', '1-102'), espacio('g3')])
    const b = huellaModelo([espacio('g3'), espacio('g2', '1-102'), espacio('g1', '1-101')])
    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{8}$/)
  })

  it('cambiar un ID cambia la huella', () => {
    const a = huellaModelo([espacio('g1', '1-101'), espacio('g2', '1-102')])
    const b = huellaModelo([espacio('g1', '1-101'), espacio('g2', '1-103')])
    expect(a).not.toBe(b)
  })
})

describe('modeloAUsar', () => {
  it('el del proyecto si sigue en la carpeta; si no, el único; con varios y sin guardado, null (preguntar)', () => {
    expect(modeloAUsar(['a.3dm', 'b.3dm'], 'b.3dm')).toBe('b.3dm')
    expect(modeloAUsar(['a.3dm'], 'viejo.3dm')).toBe('a.3dm')
    expect(modeloAUsar(['a.3dm', 'b.3dm'], 'viejo.3dm')).toBeNull()
    expect(modeloAUsar(['a.3dm', 'b.3dm'], null)).toBeNull()
    expect(modeloAUsar([], null)).toBeNull()
  })
})

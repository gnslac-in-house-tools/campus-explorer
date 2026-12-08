import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import type { RawSpace } from '../engine/types.ts'
import { exportarUserText } from './exportarUserText.ts'

const espacio = (guid: string, attrs: Record<string, string>): RawSpace => ({
  guid, layer: '', attrs, tris: [], edges: [], area: 0, areaCaras: 0, z0: 0, h: 0, sinGeometria: true,
})

describe('exportarUserText', () => {
  it('una hoja «Espacios» con ID primero y las demás llaves en orden alfabético', () => {
    const bytes = exportarUserText([
      espacio('g1', { ID: '1-101', Nombre: 'Oficina' }),
      espacio('g2', { ID: '1-102', Categoría: 'Soporte' }),
    ])
    const wb = XLSX.read(new Uint8Array(bytes), { type: 'array' })
    expect(wb.SheetNames).toEqual(['Espacios'])
    const filas = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['Espacios'], { header: 1, raw: false, defval: '' })
    expect(filas[0]).toEqual(['ID', 'Categoría', 'Nombre'])
    expect(filas.slice(1)).toEqual([
      ['1-101', '', 'Oficina'],
      ['1-102', 'Soporte', ''],
    ])
  })

  it('las llaves internas (__…) no se exportan', () => {
    const bytes = exportarUserText([espacio('g1', { ID: '1', Nombre: 'Sala', __anterior: '{"Nombre":"Aula"}' })])
    const wb = XLSX.read(new Uint8Array(bytes), { type: 'array' })
    const filas = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['Espacios'], { header: 1, raw: false, defval: '' })
    expect(filas[0]).toEqual(['ID', 'Nombre'])
  })

  it('los valores se escriben como texto (no se pierden ceros)', () => {
    const bytes = exportarUserText([espacio('g1', { ID: '5100.10', Piso: '007' })])
    const wb = XLSX.read(new Uint8Array(bytes), { type: 'array' })
    const filas = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['Espacios'], { header: 1, raw: false, defval: '' })
    expect(filas[1]).toEqual(['5100.10', '007'])
  })
})

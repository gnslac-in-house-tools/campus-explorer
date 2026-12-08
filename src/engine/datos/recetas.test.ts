import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import type { Proyecto, Rama, Subrama } from './proyecto.ts'
import { proyectoVacio } from './proyecto.ts'
import { hojasDe, huella, leerTabla } from './tabla.ts'
import type { Tabla } from './tabla.ts'
import {
  aplicarRama, aplicarSubrama, diffLlaves, vaciasPorColumna, valoresDistintos, vistaDe, vistaMadre,
} from './recetas.ts'

/** Libro sintético: una fila de título arriba, encabezados en la fila 2, 6 datos. */
function libro(celda = 'Oficina'): ArrayBuffer {
  const aoa: (string | number)[][] = [
    ['Reporte sintético'],
    ['ID', 'Edificio', 'Nivel', 'Num', 'Perfil', 'Tipo de uso'],
    ['P1', ' Edificio 6 ', '1', 5100.1, 'Profesor', celda],
    ['P2', 'Edificio 6', '2', '5101', 'Profesor', 'Aula'],
    ['P3', 'Edificio 7', '', '5102', 'Profesor', 'Aula'],
    ['A1', 'Edificio 7', '1', '5103', 'Administrativo', 'Oficina'],
    ['A2', 'Edificio 8', '3', '5104', 'Administrativo', 'Oficina'],
    ['A3', 'Edificio 8', '3', '5105', 'Administrativo', 'Aula'],
    ['', '', '', '', '', ''],
  ]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws['D3'] = { t: 'n', v: 5100.1, z: '0.00' }
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Espacios')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['x']]), 'Otra')
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  return out
}

const tabla = () => leerTabla(libro(), 'Espacios', 2)
const rama = (columnas: string[]): Rama => ({ id: 'r1', madre: 'm1', nombre: 'R', columnas })
const sub = (filtros: Subrama['filtros'], filasOcultas: string[] = []): Subrama =>
  ({ id: 's1', rama: 'r1', nombre: 'S', filtros, filasOcultas })

describe('tabla', () => {
  it('hojasDe lista las hojas', () => {
    expect(hojasDe(libro())).toEqual(['Espacios', 'Otra'])
  })

  it('leerTabla lee texto mostrado y recorta; quita filas vacías', () => {
    const t = tabla()
    expect(t.columnas).toEqual(['ID', 'Edificio', 'Nivel', 'Num', 'Perfil', 'Tipo de uso'])
    expect(t.filas).toHaveLength(6)
    expect(t.filas[0][3]).toBe('5100.10')
    expect(t.filas[0][1]).toBe('Edificio 6')
  })

  it('leerTabla: encabezados vacíos y repetidos', () => {
    const ws = XLSX.utils.aoa_to_sheet([['A', '', 'A', 'A'], ['1', '2', '3', '4']])
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'H')
    const t = leerTabla(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer, 'H', 1)
    expect(t.columnas).toEqual(['A', 'Columna 2', 'A (2)', 'A (3)'])
    expect(t.filas).toEqual([['1', '2', '3', '4']])
  })

  it('leerTabla: hoja inexistente', () => {
    expect(() => leerTabla(libro(), 'Nada', 1)).toThrow('La hoja «Nada» no existe en el archivo')
  })

  it('huella cambia con una celda y no si no cambia', () => {
    const a = huella(tabla())
    expect(a).toMatch(/^[0-9a-f]{8}$/)
    expect(huella(leerTabla(libro(), 'Espacios', 2))).toBe(a)
    expect(huella(leerTabla(libro('Laboratorio'), 'Espacios', 2))).not.toBe(a)
  })
})

describe('recetas', () => {
  it('vistaMadre usa la columna llave o el índice 1-based', () => {
    expect(vistaMadre(tabla(), 'ID').llaves).toEqual(['P1', 'P2', 'P3', 'A1', 'A2', 'A3'])
    expect(vistaMadre(tabla(), null).llaves).toEqual(['1', '2', '3', '4', '5', '6'])
    const v = vistaMadre(tabla(), 'Nada')
    expect(v.llaves[0]).toBe('1')
    expect(v.faltantes).toEqual(['Nada'])
  })

  it('aplicarRama marca columnas faltantes y no truena (Review Focus 2)', () => {
    const v = aplicarRama(vistaMadre(tabla(), 'ID'), rama(['Edificio', 'Nivel', 'Inexistente']))
    expect(v.tabla.columnas).toEqual(['Edificio', 'Nivel'])
    expect(v.faltantes).toEqual(['Inexistente'])
    expect(v.llaves).toEqual(['P1', 'P2', 'P3', 'A1', 'A2', 'A3'])
    expect(v.tabla.filas[0]).toEqual(['Edificio 6', '1'])
  })

  it('aplicarRama respeta el orden de la rama', () => {
    const v = aplicarRama(vistaMadre(tabla(), 'ID'), rama(['Perfil', 'ID']))
    expect(v.tabla.columnas).toEqual(['Perfil', 'ID'])
    expect(v.tabla.filas[3]).toEqual(['Administrativo', 'A1'])
  })

  const base = () => vistaMadre(tabla(), 'ID')

  it('aplicarSubrama filtra por valores y quita filas ocultas', () => {
    const v = aplicarSubrama(base(), sub({ Perfil: { valores: ['Profesor'], vacias: false } }, ['P3']))
    expect(v.llaves).toEqual(['P1', 'P2'])
    expect(v.tabla.filas.map((f) => f[0])).toEqual(['P1', 'P2'])
  })

  it('aplicarSubrama: vacías y AND entre columnas', () => {
    expect(aplicarSubrama(base(), sub({ Nivel: { valores: [], vacias: true } })).llaves).toEqual(['P3'])
    const v = aplicarSubrama(base(), sub({
      Perfil: { valores: ['Profesor'], vacias: false },
      Nivel: { valores: ['1'], vacias: true },
    }))
    expect(v.llaves).toEqual(['P1', 'P3'])
  })

  it('un filtro sin valores y sin vacías no filtra', () => {
    expect(aplicarSubrama(base(), sub({ Perfil: { valores: [], vacias: false } })).llaves).toHaveLength(6)
  })

  it('aplicarSubrama ignora filtros de columnas ausentes y los reporta', () => {
    const v0 = aplicarRama(base(), rama(['Edificio', 'Inexistente']))
    const v = aplicarSubrama(v0, sub({ Perfil: { valores: ['Profesor'], vacias: false }, Otra: { valores: ['x'], vacias: false } }))
    expect(v.llaves).toHaveLength(6)
    expect(v.faltantes).toEqual(['Inexistente', 'Perfil', 'Otra'])
    expect(aplicarSubrama(v, sub({ Perfil: { valores: ['x'], vacias: false } })).faltantes).toEqual(['Inexistente', 'Perfil', 'Otra'])
  })

  it('vistaDe resuelve madre, rama y subrama; falla con mensaje claro', () => {
    const p: Proyecto = {
      ...proyectoVacio(),
      madres: [{ id: 'm1', archivo: 'a.xlsx', hoja: 'Espacios', filaEncabezados: 2, llaveFila: 'ID', huella: '' }],
      ramas: [rama(['ID', 'Perfil'])],
      subramas: [sub({ Perfil: { valores: ['Profesor'], vacias: false } }, ['P3'])],
    }
    const tablas: Record<string, Tabla> = { m1: tabla() }
    expect(vistaDe(p, tablas, { madre: 'm1' }).tabla.columnas).toHaveLength(6)
    expect(vistaDe(p, tablas, { rama: 'r1' }).tabla.columnas).toEqual(['ID', 'Perfil'])
    const v = vistaDe(p, tablas, { subrama: 's1' })
    expect(v.llaves).toEqual(['P1', 'P2'])
    expect(v.tabla.columnas).toEqual(['ID', 'Perfil'])
    expect(() => vistaDe(p, tablas, { subrama: 'zz' })).toThrow(/zz/)
    expect(() => vistaDe(p, tablas, { rama: 'zz' })).toThrow(/zz/)
    expect(() => vistaDe(p, tablas, { madre: 'zz' })).toThrow(/zz/)
    expect(() => vistaDe(p, {}, { madre: 'm1' })).toThrow(/m1/)
    expect(() => vistaDe(p, tablas, {})).toThrow()
  })

  it('valoresDistintos: n desc y luego alfabético; vacío como ""', () => {
    expect(valoresDistintos(base(), 'Perfil')).toEqual([
      { valor: 'Administrativo', n: 3 }, { valor: 'Profesor', n: 3 },
    ])
    expect(valoresDistintos(base(), 'Nivel')).toEqual([
      { valor: '1', n: 2 }, { valor: '3', n: 2 }, { valor: '', n: 1 }, { valor: '2', n: 1 },
    ])
    expect(valoresDistintos(base(), 'Nada')).toEqual([])
  })

  it('vaciasPorColumna', () => {
    expect(vaciasPorColumna(base())).toEqual({ ID: 0, Edificio: 0, Nivel: 1, Num: 0, Perfil: 0, 'Tipo de uso': 0 })
  })

  it('diffLlaves', () => {
    expect(diffLlaves(['a', 'b'], ['b', 'c'])).toEqual({ nuevas: ['c'], idas: ['a'] })
  })
})

import { describe, expect, it } from 'vitest'
import { proyectoVacio } from './proyecto.ts'
import { selloDatos, textoSello } from './sello.ts'

const dia = (s: string) => new Date(s).getTime()

describe('selloDatos', () => {
  const p = {
    ...proyectoVacio(),
    modelo: { archivo: 'campus.3dm', huella: 'x' },
    madres: [
      { id: 'm1', archivo: 'base.xlsx', hoja: 'B', filaEncabezados: 1, llaveFila: null, huella: '' },
      { id: 'm2', archivo: '@modelo', hoja: 'E', filaEncabezados: 1, llaveFila: null, huella: '' },
    ],
    ligas: [
      { aprobada: { fecha: '2026-12-09T10:00:00Z' } },
      { aprobada: { fecha: '2026-12-10T19:16:00Z' } },
      { aprobada: null },
    ] as never,
  }
  const archivos = [
    { nombre: 'campus.3dm', tamano: 1, fecha: dia('2026-12-10T11:48:00') },
    { nombre: 'Base.xlsx', tamano: 1, fecha: dia('2026-12-10T12:16:00') },
    { nombre: 'otro.xlsx', tamano: 1, fecha: dia('2026-12-12T00:00:00') },
  ]
  it('fecha del modelo, del Excel más reciente de las madres y de la última aprobación', () => {
    expect(selloDatos(p, archivos)).toEqual({ modelo: archivos[0].fecha, excel: archivos[1].fecha, aprobado: dia('2026-12-10T19:16:00Z') })
  })
  it('texto corto', () => {
    const s = { modelo: dia('2026-12-10T12:00:00'), excel: dia('2026-12-09T12:00:00'), aprobado: dia('2026-12-10T12:00:00') }
    expect(textoSello(s)).toBe('Modelo 10 dic · Excel 9 dic · aprobado 10 dic 2026')
  })
  it('sin nada, vacío', () => {
    expect(textoSello({ modelo: null, excel: null, aprobado: null })).toBe('')
  })
})

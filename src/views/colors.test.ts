import { describe, expect, it } from 'vitest'
import { COLOR_FUERA, COLOR_LIGADO, COLOR_SIN_FILA, LEYENDA_RESALTADO, colorResaltado, esquema, leyendaResaltado } from './colors.ts'
import { DEFAULTS } from '../engine/params.ts'
import type { Space } from '../engine/types.ts'

describe('colorResaltado', () => {
  const r = { ligados: new Set(['a']), sinFila: new Set(['b']) }
  it('verde ligado, rojo sin fila, gris el resto; la leyenda usa los mismos', () => {
    expect(colorResaltado(r, 'a')).toBe(COLOR_LIGADO)
    expect(colorResaltado(r, 'b')).toBe(COLOR_SIN_FILA)
    expect(colorResaltado(r, 'c')).toBe(COLOR_FUERA)
    expect(LEYENDA_RESALTADO.map((l) => l.color)).toEqual([COLOR_LIGADO, COLOR_SIN_FILA, COLOR_FUERA])
  })
})

describe('vista previa de una liga de conteo', () => {
  it('verde los niveles con datos y gris el resto; su leyenda no habla de «sin fila»', () => {
    const r = { ligados: new Set(['a']), sinFila: new Set<string>(), tipo: 'conteo' as const }
    expect(colorResaltado(r, 'a')).toBe(COLOR_LIGADO)
    expect(colorResaltado(r, 'c')).toBe(COLOR_FUERA)
    expect(leyendaResaltado(r).map((l) => l.color)).toEqual([COLOR_LIGADO, COLOR_FUERA])
    expect(leyendaResaltado({ ligados: new Set(), sinFila: new Set() })).toBe(LEYENDA_RESALTADO)
  })
})

describe('color por personas', () => {
  const s = (nCuarto: number) => ({ nCuarto }) as Space
  const e = esquema('personas', [], [], DEFAULTS)
  it('los espacios con personas ubicadas van por tramos de su conteo; sin dato, en gris', () => {
    expect(e.color(s(0))).toBe('var(--fill)')
    expect(new Set([1, 3, 7, 12].map((n) => e.color(s(n)))).size).toBe(4)
    expect(e.color(s(2))).toBe(e.color(s(4)))
    expect(e.leyenda.map((l) => l.color)).toContain('var(--fill)')
  })
})

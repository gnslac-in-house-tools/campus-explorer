import { describe, expect, it } from 'vitest'
import { COLOR_FUERA, COLOR_LIGADO, COLOR_SIN_FILA, LEYENDA_RESALTADO, colorResaltado } from './colors.ts'

describe('colorResaltado', () => {
  const r = { ligados: new Set(['a']), sinFila: new Set(['b']) }
  it('verde ligado, rojo sin fila, gris el resto; la leyenda usa los mismos', () => {
    expect(colorResaltado(r, 'a')).toBe(COLOR_LIGADO)
    expect(colorResaltado(r, 'b')).toBe(COLOR_SIN_FILA)
    expect(colorResaltado(r, 'c')).toBe(COLOR_FUERA)
    expect(LEYENDA_RESALTADO.map((l) => l.color)).toEqual([COLOR_LIGADO, COLOR_SIN_FILA, COLOR_FUERA])
  })
})

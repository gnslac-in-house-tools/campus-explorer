import { describe, expect, it } from 'vitest'
import { deshacer, enTodos, hacer, historial, rehacer } from './historial.ts'

describe('historial', () => {
  it('hacer A→B→C, deshacer dos veces da A y rehacer da B', () => {
    let h = historial('A')
    h = hacer(h, 'B', 'a B')
    h = hacer(h, 'C', 'a C')
    expect(h.presente).toBe('C')
    h = deshacer(deshacer(h))
    expect(h.presente).toBe('A')
    expect(h.pasado).toEqual([])
    expect(h.futuro.map((f) => f.estado)).toEqual(['B', 'C'])
    h = rehacer(h)
    expect(h.presente).toBe('B')
  })

  it('hacer desde un punto intermedio vacía el futuro', () => {
    let h = historial('A')
    h = hacer(h, 'B', 'a B')
    h = hacer(h, 'C', 'a C')
    h = deshacer(h)
    h = hacer(h, 'D', 'a D')
    expect(h.presente).toBe('D')
    expect(h.futuro).toEqual([])
    expect(rehacer(h)).toBe(h)
  })

  it('sin pasado, deshacer devuelve el mismo historial; sin futuro, rehacer también', () => {
    const h = historial('A')
    expect(deshacer(h)).toBe(h)
    expect(rehacer(h)).toBe(h)
  })

  it('guarda las etiquetas de cada paso', () => {
    let h = historial('A')
    h = hacer(h, 'B', 'cambio uno')
    expect(h.pasado).toEqual([{ estado: 'A', etiqueta: 'cambio uno' }])
    h = deshacer(h)
    expect(h.futuro).toEqual([{ estado: 'B', etiqueta: 'cambio uno' }])
  })

  it('limite: 2 conserva solo los 2 pasados más recientes', () => {
    let h = historial(0)
    for (let i = 1; i <= 5; i++) h = hacer(h, i, `n${i}`, 2)
    expect(h.pasado.map((p) => p.estado)).toEqual([3, 4])
    expect(h.presente).toBe(5)
  })

  it('enTodos cambia el presente y cada paso sin agregar un paso de deshacer', () => {
    let h = historial('a')
    h = hacer(h, 'b', 'a b')
    h = hacer(h, 'c', 'a c')
    h = deshacer(h)
    const m = enTodos(h, (x) => x.toUpperCase())
    expect(m.presente).toBe('B')
    expect(m.pasado).toEqual([{ estado: 'A', etiqueta: 'a b' }])
    expect(m.futuro).toEqual([{ estado: 'C', etiqueta: 'a c' }])
  })
})

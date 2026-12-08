import { describe, expect, it } from 'vitest'
import { atajoHistorial } from './atajos.ts'

const tecla = (key: string, m: { ctrl?: boolean; meta?: boolean; shift?: boolean; alt?: boolean } = {}) => ({
  key, ctrlKey: !!m.ctrl, metaKey: !!m.meta, shiftKey: !!m.shift, altKey: !!m.alt,
})

describe('atajoHistorial', () => {
  it('Ctrl+Z o Cmd+Z deshacen; Ctrl+Y y Ctrl+Shift+Z rehacen', () => {
    expect(atajoHistorial(tecla('z', { ctrl: true }))).toBe('deshacer')
    expect(atajoHistorial(tecla('Z', { meta: true }))).toBe('deshacer')
    expect(atajoHistorial(tecla('y', { ctrl: true }))).toBe('rehacer')
    expect(atajoHistorial(tecla('Z', { ctrl: true, shift: true }))).toBe('rehacer')
  })
  it('sin Ctrl/Cmd, con Alt u otra tecla: nada', () => {
    expect(atajoHistorial(tecla('z'))).toBeNull()
    expect(atajoHistorial(tecla('z', { ctrl: true, alt: true }))).toBeNull()
    expect(atajoHistorial(tecla('x', { ctrl: true }))).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { COMPARTIDOS, SIN_GRUPO_IDENTIFICADO, grupoDeEspacio, ocupacionPorGrupo } from './ocupacion.ts'
import type { Person, Space } from './types.ts'

const P = { gruposPorCd: { 'Prof A': 'Profesores', 'Adm A': 'Administrativos', 'Adm B': 'Administrativos' }, compartidosPorNombre: ['Sala de juntas'] }

const persona = (grupo: string) => ({ grupo }) as Person
const esp = (nombre: string, cd: string, area: number, gente: string[] = [], cuentaArea = true) =>
  ({ nombre, cdDirectivo: cd, area, cuentaArea, gente: gente.map(persona) }) as unknown as Space

describe('grupoDeEspacio', () => {
  it('sale del CD Directivo; varios grupos, «Compartido» o un tipo común es «Compartidos»', () => {
    expect(grupoDeEspacio(esp('Oficina', 'Prof A', 1), P)).toBe('Profesores')
    expect(grupoDeEspacio(esp('Oficina', 'Adm A, Adm B', 1), P)).toBe('Administrativos')
    expect(grupoDeEspacio(esp('Oficina', 'Prof A, Adm A', 1), P)).toBe(COMPARTIDOS)
    expect(grupoDeEspacio(esp('Oficina', 'Compartido', 1), P)).toBe(COMPARTIDOS)
    expect(grupoDeEspacio(esp('Sala de juntas', 'Prof A', 1), P)).toBe(COMPARTIDOS)
    expect(grupoDeEspacio(esp('Sala de juntas', 'Prof A', 1), { ...P, compartidosPorNombre: [] })).toBe('Profesores')
    expect(grupoDeEspacio(esp('Oficina', 'Otro', 1), P)).toBe('Otros')
    expect(grupoDeEspacio(esp('Oficina', 'Por validar', 1), P)).toBe('Por validar')
    expect(grupoDeEspacio(esp('Oficina', 'No aplica', 1), P)).toBe('No aplica')
    expect(grupoDeEspacio(esp('Oficina', '', 1), P)).toBe('No aplica')
  })
})

describe('ocupacionPorGrupo', () => {
  const spaces = [
    esp('Oficina individual', 'Prof A', 10, ['PROF']),
    esp('Oficina individual', 'Prof A', 12, ['PROF']),
    esp('Oficina doble', 'Prof A', 20, ['PROF', 'PROF', 'ADM']),
    esp('Oficina individual', 'Adm A', 30),
    esp('Sala de juntas', 'Adm A', 18, ['ADM']),
    esp('Secretarial', 'Por validar', 5),
    esp('Oficina individual', 'Otro', 5),
    esp('Booth', 'No aplica', 4),
    esp('Zona', 'Prof A', 500, [], false),
  ]

  it('suma m², espacios y personas por grupo y tipo; deja fuera «No aplica» y lo que no suma área', () => {
    const o = ocupacionPorGrupo(spaces, P)
    expect(o.bloques.map((b) => b.grupo)).toEqual(['Profesores', 'Administrativos', COMPARTIDOS, SIN_GRUPO_IDENTIFICADO])
    expect(o.total).toEqual({ area: 100, espacios: 7, personas: 6 })
    const prof = o.bloques[0]
    expect(prof).toMatchObject({ area: 42, espacios: 3, personas: 5, parte: 0.42 })
    // de más a menos m²
    expect(prof.tipos).toEqual([
      { tipo: 'Oficina individual', area: 22, espacios: 2, personas: 2 },
      { tipo: 'Oficina doble', area: 20, espacios: 1, personas: 3 },
    ])
    expect(o.bloques[2].tipos).toEqual([{ tipo: 'Sala de juntas', area: 18, espacios: 1, personas: 1 }])
    expect(o.bloques[3]).toMatchObject({ area: 10, espacios: 2, personas: 0 })
    expect(o.bloques.reduce((a, b) => a + b.parte, 0)).toBeCloseTo(1)
  })

  it('con filtro de grupos, solo cuentan las personas de esas sub-ramas (el área no cambia)', () => {
    const o = ocupacionPorGrupo(spaces, P, new Set(['ADM']))
    expect(o.total).toEqual({ area: 100, espacios: 7, personas: 2 })
  })

  it('sin espacios: vacío', () => {
    expect(ocupacionPorGrupo([], P)).toEqual({ bloques: [], total: { area: 0, espacios: 0, personas: 0 } })
  })
})

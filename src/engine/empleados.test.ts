import { describe, expect, it } from 'vitest'
import { porPuesto, resumenNiveles, tablaEmpleados, textoPorPuesto } from './empleados.ts'
import { agregados, kpis, personasFueraDelModelo } from './metrics.ts'
import { DEFAULTS } from './params.ts'
import type { Person, Space } from './types.ts'

const esp = (guid: string, edificio: string, nivel: string, puestos: number, nivelOrden = 0): Space =>
  ({ guid, edificio, nivel, nivelClave: `${edificio}|${nivel}`, nivelEtiqueta: nivel, nivelOrden, puestos }) as Space
const per = (llave: string, edificio: string, nivel: string, grupo: string, extra: Partial<Person> = {}): Person =>
  ({
    llave, grupo, edificio, nivel, nivelClave: `${edificio}|${nivel}`, flotante: false, tipoUso: '', vicerrectoria: '',
    direccion: '', espacios: [], sp: null, ...extra,
  }) as Person

const SPACES = [
  esp('a', 'T', 'N1', 4, 1),
  esp('b', 'T', 'N1', 2, 1),
  esp('c', 'T', 'N2', 0, 2),
  esp('d', 'Q', 'N1', 5, 1),
]
const PEOPLE = [
  per('1', 'T', 'N1', 'Grupo A', { espacios: ['a'], sp: SPACES[0] }),
  per('2', 'T', 'N1', 'Grupo A', { flotante: true }),
  per('3', 'T', 'N1', 'Grupo B'),
  per('4', 'T', 'N2', 'Grupo B'),
  per('5', 'Q', 'N1', ''),
]

describe('resumenNiveles', () => {
  const m = resumenNiveles(SPACES, PEOPLE)
  it('total, granular, flotantes y puestos del nivel (Σ puestos de sus espacios)', () => {
    expect(m.get('T|N1')).toMatchObject({ edificio: 'T', nivel: 'N1', total: 3, granular: 1, flotantes: 1, puestos: 6 })
    expect(m.get('T|N2')).toMatchObject({ total: 1, granular: 0, puestos: 0 })
  })
  it('desglose por grupo; sin grupo va a «Sin grupo»', () => {
    expect(m.get('T|N1')!.porGrupo).toEqual({ 'Grupo A': 2, 'Grupo B': 1 })
    expect(m.get('Q|N1')!.porGrupo).toEqual({ 'Sin grupo': 1 })
  })
  it('los niveles sin personas también están (con 0)', () => {
    const s = resumenNiveles([...SPACES, esp('e', 'Q', 'N3', 2, 3)], PEOPLE)
    expect(s.get('Q|N3')).toMatchObject({ total: 0, puestos: 2 })
  })
  it('una persona cuyo nivel ya no está en el modelo arma su propio nivel', () => {
    const s = resumenNiveles(SPACES, [...PEOPLE, per('9', 'Z', 'N9', 'Grupo A')])
    expect(s.get('Z|N9')).toMatchObject({ edificio: 'Z', nivel: 'N9', total: 1, puestos: 0 })
  })
  it('con grupos, solo cuenta las personas de esos grupos', () => {
    const s = resumenNiveles(SPACES, PEOPLE, new Set(['Grupo B']))
    expect(s.get('T|N1')).toMatchObject({ total: 1, porGrupo: { 'Grupo B': 1 } })
  })
})

describe('personas por puesto', () => {
  it('N/P con un decimal; «—» sin puestos', () => {
    expect(porPuesto({ total: 3, puestos: 6 })).toBe(0.5)
    expect(porPuesto({ total: 3, puestos: 0 })).toBeNull()
    expect(textoPorPuesto({ total: 10, puestos: 3 })).toBe('3.3')
    expect(textoPorPuesto({ total: 1, puestos: 0 })).toBe('—')
  })
})

describe('tablaEmpleados', () => {
  const t = tablaEmpleados(resumenNiveles(SPACES, PEOPLE).values())
  it('edificios en orden y sus niveles por orden de nivel', () => {
    expect(t.edificios.map((e) => e.edificio)).toEqual(['Q', 'T'])
    expect(t.edificios[1].niveles.map((n) => n.nivel)).toEqual(['N1', 'N2'])
  })
  it('totales por edificio y campus = suma de sus niveles (cada persona una vez)', () => {
    expect(t.edificios[1].total).toMatchObject({ total: 4, granular: 1, flotantes: 1, puestos: 6, porGrupo: { 'Grupo A': 2, 'Grupo B': 2 } })
    expect(t.campus).toMatchObject({ total: 5, puestos: 11, porGrupo: { 'Grupo A': 2, 'Grupo B': 2, 'Sin grupo': 1 } })
  })
  it('columnas de grupo de mayor a menor (empate: por nombre)', () => {
    expect(t.grupos).toEqual(['Grupo A', 'Grupo B', 'Sin grupo'])
  })
  it('con un filtro de niveles, solo entran esos', () => {
    const f = tablaEmpleados(resumenNiveles(SPACES, PEOPLE).values(), new Set(['T|N2']))
    expect(f.edificios.map((e) => e.edificio)).toEqual(['T'])
    expect(f.campus.total).toBe(1)
  })
})

describe('personas en niveles que ya no existen en el modelo', () => {
  const gente = [...PEOPLE, per('6', 'T', 'N9', 'Grupo A'), per('7', 'T', 'N9', 'Grupo B'), per('8', 'Z', 'N1', 'Grupo A')]
  it('cuenta las personas cuyo edificio y nivel no tiene ningún espacio, por nivel', () => {
    const f = personasFueraDelModelo(SPACES, gente)
    expect(f.total).toBe(3)
    expect(f.niveles).toEqual([
      { clave: 'T|N9', edificio: 'T', nivel: 'N9', n: 2 },
      { clave: 'Z|N1', edificio: 'Z', nivel: 'N1', n: 1 },
    ])
    expect(personasFueraDelModelo(SPACES, PEOPLE).total).toBe(0)
  })
  it('con grupos, solo las de esos grupos', () => {
    expect(personasFueraDelModelo(SPACES, gente, new Set(['Grupo B'])).total).toBe(1)
  })
  it('el KPI de personas lo dice junto a la cifra y en su fórmula', () => {
    const a = agregados(SPACES.map((s) => ({ ...s, cuentaArea: false, asientos: null, nCuarto: 0, validacion: 'Completo' }) as Space), PEOPLE, DEFAULTS)
    const k = kpis(a, DEFAULTS, 3).personas
    expect(k.sub).toBe('3 personas en niveles que ya no existen en el modelo')
    expect(k.estado).toBe('warn')
    expect(k.sustitucion).toContain('3 personas en niveles que ya no existen en el modelo (no cuentan)')
    expect(kpis(a, DEFAULTS).personas.estado).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { DEFAULTS, cloneParams, edificioUnido } from './params.ts'
import { prepare } from './prepare.ts'
import { agregados, conteoSalas, kpis } from './metrics.ts'
import { espaciosDeConteo } from './datos/capas.ts'
import { colorFijoGrupo, esquema, paletaGrupos } from '../views/colors.ts'
import type { Dataset, RawPerson, RawSpace } from './types.ts'
import { arbol, arbolPor, SIN_DATO } from './jerarquia.ts'
import { COMPARTIDOS } from './ocupacion.ts'
import { pasa } from '../state/derived.ts'
import { PAR } from '../state/seleccion.ts'
import { FILTROS_VACIOS, type FiltroKey } from '../state/store.ts'

const FILTROS_VACIOS_TEST: Record<FiltroKey, string[]> = { ...FILTROS_VACIOS }

const espacio = (guid: string, edificio: string, nivel: string, extra: Record<string, string> = {}): RawSpace => ({
  guid, layer: '', attrs: { ID: guid, Edificio: edificio, Nivel: nivel, Nombre: 'Oficina individual', Categoría: 'Trabajo individual', ...extra },
  tris: [], edges: [], area: 10, areaCaras: 10, z0: 0, h: 3, sinGeometria: false,
})
const persona = (llave: string, edificio: string, nivel: string): RawPerson => ({
  llave, grupo: 'G', edificio, nivel, nivelClave: `${edificio}|${nivel}`, flotante: true, tipoUso: '', vicerrectoria: '', direccion: '', espacios: [],
})
const datos = (spaces: RawSpace[], people: RawPerson[] = [], extra: Partial<Dataset> = {}): Dataset =>
  ({ spaces, people, outlines: [], plantas: [], origin: [0, 0], fuentes: {}, avisos: [], ...extra }) as Dataset

describe('edificios unidos', () => {
  it('el nombre junta los del grupo y deja los demás', () => {
    const u = edificioUnido([['5', '6'], ['X']])
    expect([u('5'), u('6'), u('4'), u('X')]).toEqual(['5 y 6', '5 y 6', '4', 'X'])
  })

  it('cuentan como uno en espacios, personas, área útil y plantas; la liga sigue con el edificio del modelo', () => {
    const p = cloneParams(DEFAULTS)
    p.edificiosUnidos = [['5', '6']]
    const d = datos([espacio('a', '5', 'N1'), espacio('b', '6', 'N1'), espacio('c', '4', 'N1')], [persona('x', '5', 'N1'), persona('y', '6', 'N1')], {
      areaUtil: { fuente: 'm', filas: [{ edificio: '5', nivel: 'N1', area: 100 }, { edificio: '6', nivel: 'N1', area: 50 }] },
      plantas: [{ edificio: '6', nivel: 'N1', capas: {} as never }],
    })
    const q = prepare(d, p)
    expect(q.spaces.map((s) => s.edificio)).toEqual(['5 y 6', '5 y 6', '4'])
    expect(q.spaces.map((s) => s.nivelClave)).toEqual(['5 y 6|N1', '5 y 6|N1', '4|N1'])
    expect(q.people.map((x) => x.edificio)).toEqual(['5 y 6', '5 y 6'])
    expect(agregados(q.spaces.slice(0, 2), q.people, p).personas).toHaveLength(2)
    expect(q.areaUtil?.porNivel.get('5 y 6|N1')).toBe(150)
    expect(q.plantas[0].edificio).toBe('5 y 6')
    expect(espaciosDeConteo(q.spaces, d.spaces).map((e) => e.props.Edificio)).toEqual(['5', '6', '4'])
  })
})

describe('salas y booths', () => {
  const sala = (g: string, asientos: string, extra: Record<string, string> = {}) =>
    espacio(g, 'T', 'N1', { Nombre: 'Sala de juntas', Categoría: 'Colaboración', 'Número de asientos': asientos, ...extra })
  const booth = (g: string, asientos: string, cat = 'Enfoque') => espacio(g, 'T', 'N1', { Nombre: 'Booth', Categoría: cat, 'Número de asientos': asientos })

  it('salas por tamaño y booths por asientos, sin importar la categoría del booth', () => {
    const q = prepare(
      datos([sala('a', '4'), sala('b', '5'), sala('c', '8'), sala('d', '9'), sala('e', 'Por validar'), booth('f', '1'), booth('g', '2', 'Colaboración'), booth('h', '3')]),
      DEFAULTS,
    )
    expect(conteoSalas(q.spaces, DEFAULTS)).toEqual({ pequenas: 1, medianas: 2, grandes: 1, salasSinDato: 1, boothsInd: 1, boothsDob: 1, boothsOtros: 1 })
    const k = kpis(agregados(q.spaces, q.people, DEFAULTS), DEFAULTS)
    expect(k.salas.partes?.map((x) => x.valor)).toEqual([1, 2, 1])
    expect(k.booths.partes?.map((x) => x.valor)).toEqual([1, 1])
    expect(k.sinPersona).toBeUndefined()
  })

  it('los umbrales salen de los parámetros', () => {
    const p = cloneParams(DEFAULTS)
    p.tamanoSalas = [6, 12]
    const q = prepare(datos([sala('a', '6'), sala('b', '7'), sala('c', '13')]), p)
    expect(conteoSalas(q.spaces, p)).toMatchObject({ pequenas: 1, medianas: 1, grandes: 1 })
  })
})

describe('color por grupo', () => {
  it('sale del CD Directivo; dos grupos es «Compartidos», sin regla es «Otros»', () => {
    const p = cloneParams(DEFAULTS)
    p.gruposPorCd = { 'Prof A': 'Profesores', 'Adm A': 'Administrativos', 'Adm B': 'Administrativos' }
    const q = prepare(
      datos([
        espacio('a', 'T', 'N1', { 'CD Directivo': 'Prof A' }),
        espacio('b', 'T', 'N1', { 'CD Directivo': 'Adm A, Adm B' }),
        espacio('c', 'T', 'N1', { 'CD Directivo': 'Prof A, Adm A' }),
        espacio('d', 'T', 'N1', { 'CD Directivo': 'Otro' }),
        espacio('e', 'T', 'N1', { 'CD Directivo': 'Por validar' }),
        espacio('f', 'T', 'N1', { 'CD Directivo': 'Prof A' }),
      ]),
      p,
    )
    const e = esquema('grupo', q.spaces, q.people, p)
    // los grupos conocidos tienen su propio tono (lima, rojo, morado), aparte de los de las categorías
    expect(q.spaces.map((s) => e.color(s))).toEqual(['var(--grupo-2)', 'var(--grupo-1)', 'var(--ink-tertiary)', 'var(--cat-out)', 'var(--cat-pv)', 'var(--grupo-2)'])
    // la leyenda va del grupo con más espacios al de menos
    expect(e.leyenda.map((l) => l.etiqueta).slice(0, 2)).toEqual(['Profesores', 'Administrativos'])
    p.gruposPorCd = { 'Adm A': 'Administrativos', 'Prof A': 'Profesores' }
    expect(esquema('grupo', q.spaces, q.people, p).leyenda[0].etiqueta).toBe('Profesores')
  })

  it('el color sigue al grupo, no a su tamaño; uno desconocido toma un tono libre de grupo', () => {
    expect(colorFijoGrupo('Administrativos')).toBe('var(--grupo-1)')
    expect(colorFijoGrupo('PROFESORES')).toBe('var(--grupo-2)')
    expect(colorFijoGrupo('Académico Administrativo')).toBe('var(--grupo-3)')
    expect(colorFijoGrupo('Investigadores')).toBeUndefined()
    const p = cloneParams(DEFAULTS)
    p.gruposPorCd = { 'Adm A': 'Administrativos', 'Inv A': 'Investigadores' }
    const q = prepare(datos([espacio('a', 'T', 'N1', { 'CD Directivo': 'Inv A' }), espacio('b', 'T', 'N1', { 'CD Directivo': 'Inv A' })]), p)
    const pal = paletaGrupos(q.spaces, p)
    expect(pal.get('Administrativos')).toBe('var(--grupo-1)')
    expect(pal.get('Investigadores')).toBe('var(--grupo-2)')
  })
})

describe('stats por grupo', () => {
  it('cada espacio sabe su grupo de personal; el árbol va de Grupo a Tipo de espacio', () => {
    const p = cloneParams(DEFAULTS)
    p.gruposPorCd = { 'Prof A': 'Profesores', 'Adm A': 'Administrativos' }
    const q = prepare(
      datos(
        [
          espacio('a', 'T', 'N1', { 'CD Directivo': 'Prof A' }),
          espacio('b', 'T', 'N1', { 'CD Directivo': 'Prof A', Nombre: 'Oficina doble' }),
          espacio('c', 'T', 'N1', { 'CD Directivo': 'Adm A' }),
          espacio('d', 'T', 'N1', { 'CD Directivo': 'Prof A, Adm A' }),
        ],
        [{ ...persona('x', 'T', 'N1'), grupo: 'Profesores' }, { ...persona('y', 'T', 'N1'), grupo: '' }, { ...persona('z', 'T', 'N1'), grupo: 'ADMINISTRATIVO' }],
      ),
      p,
    )
    expect(q.spaces.map((s) => s.grupoPersonal)).toEqual(['Profesores', 'Profesores', 'Administrativos', COMPARTIDOS])
    const nodos = arbol('grupo', q.spaces, q.people)
    const prof = nodos.find((n) => n.key === 'Profesores')!
    expect(prof.area).toBe(20)
    // la persona de Profesores sin espacio conocido cuenta en su grupo, en «Sin dato»
    expect(prof.hijos.map((h) => h.key).sort()).toEqual(['Profesores|Oficina doble', 'Profesores|Oficina individual', `Profesores|${SIN_DATO}`])
    expect(prof.personas).toBe(1)
    expect(nodos.find((n) => n.key === SIN_DATO)?.personas).toBe(1)
    expect(nodos.find((n) => n.key === COMPARTIDOS)?.area).toBe(10)
    // el grupo de la persona (la sub-rama, «ADMINISTRATIVO») se junta con el del espacio («Administrativos»)
    expect(nodos.find((n) => n.key === 'Administrativos')?.personas).toBe(1)
    expect(nodos.some((n) => n.key === 'ADMINISTRATIVO')).toBe(false)
  })

  it('el filtro de la jerarquía deja los espacios del grupo o de un tipo dentro de él', () => {
    const p = cloneParams(DEFAULTS)
    p.gruposPorCd = { 'Prof A': 'Profesores' }
    const q = prepare(datos([espacio('a', 'T', 'N1', { 'CD Directivo': 'Prof A' }), espacio('b', 'T', 'N1', { 'CD Directivo': 'Prof A', Nombre: 'Oficina doble' })]), p)
    const f = { ...FILTROS_VACIOS_TEST, grupoEsp: ['Profesores'] }
    expect(q.spaces.filter((s) => pasa(s, f, '', false)).map((s) => s.guid)).toEqual(['a', 'b'])
    const g = { ...FILTROS_VACIOS_TEST, grupoTipo: ['Profesores|Oficina doble'] }
    expect(q.spaces.filter((s) => pasa(s, g, '', false)).map((s) => s.guid)).toEqual(['b'])
    expect(PAR.grupo).toEqual(['grupoEsp', 'grupoTipo'])
  })
})

describe('stats por la leyenda del color', () => {
  it('arbolPor agrupa espacios y personas con cualquier clasificación', () => {
    const q = prepare(datos([espacio('a', 'T', 'N1'), espacio('b', 'T', 'N1', { Nombre: 'Oficina doble' }), espacio('c', 'T', 'N2')], [persona('x', 'T', 'N1')]), DEFAULTS)
    const nodos = arbolPor(
      q.spaces,
      q.people,
      undefined,
      (s) => [[s.nivel === 'N1' ? 'Uno' : 'Dos', s.nombre, 1]],
      (_x, s) => [s.nivel === 'N1' ? 'Uno' : 'Dos', SIN_DATO],
    )
    const uno = nodos.find((n) => n.key === 'Uno')!
    expect(uno.area).toBe(20)
    expect(uno.personas).toBe(1)
    expect(uno.hijos.map((h) => h.key).sort()).toEqual(['Uno|Oficina doble', 'Uno|Oficina individual', `Uno|${SIN_DATO}`])
    expect(nodos.find((n) => n.key === 'Dos')?.area).toBe(10)
  })
})

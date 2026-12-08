import { describe, expect, it } from 'vitest'
import { ligarPorPropiedades, type EspacioConteo, type FuenteConteo, type ResultadoConteo } from './ligaConteo.ts'
import { fuentesDeCapa, personasDeConteo, personasDelProyecto } from './personas.ts'
import { prepare } from '../prepare.ts'
import { agregados } from '../metrics.ts'
import { DEFAULTS } from '../params.ts'
import type { Dataset, RawSpace } from '../types.ts'
import { proyectoVacio, type Liga, type Proyecto } from './proyecto.ts'
import type { Vista } from './recetas.ts'
import type { Tabla } from './tabla.ts'

const COLS = ['Clave', 'Edificio', 'Nivel', 'Num', 'Uso', 'VR', 'Dir']
const tabla = (filas: string[][]): Tabla => ({ columnas: COLS, filas })
const vista = (t: Tabla): Vista => ({ tabla: t, llaves: t.filas.map((f) => f[0]), faltantes: [] })

function liga(extra: Partial<Liga> = {}): Liga {
  return {
    id: 'l1', subrama: 's1', capa: 'empleados', tipo: 'propiedades',
    llaves: [
      { columna: 'Edificio', propiedad: 'Edificio', normalizacion: {} },
      { columna: 'Nivel', propiedad: 'Nivel', normalizacion: {} },
    ],
    llaveGranular: { columna: 'Num', propiedad: 'ID', normalizacion: {} },
    roles: { tipoUso: 'Uso', vicerrectoria: 'VR', direccion: 'Dir' }, valorFlotante: 'Flotante',
    decisiones: [], multiEspacio: {}, aprobada: null, ...extra,
  }
}
const ESPACIOS: EspacioConteo[] = [
  { guid: 'g-101', id: 'T-101', props: { Edificio: 'T', Nivel: 'N1' } },
  { guid: 'g-102', id: 'T-102', props: { Edificio: 'T', Nivel: 'N1' } },
]
const ADM = tabla([
  ['A1', 'T', 'N1', 'T-101', 'Asignado', 'VR 1', 'Dir 1'],
  ['A2', 'T', 'N1', '', 'Flotante', 'VR 1', ''],
  ['X1', 'Q', 'N9', '', '', '', ''],
])
const PROF = tabla([
  ['A1', 'T', 'N1', 'T-101', 'Asignado', 'VR 2', 'Dir 2'],
  ['P1', 'T', 'N1', 'T-102', 'Compartido', 'VR 2', ''],
])

describe('personasDeConteo', () => {
  const fuentes: FuenteConteo[] = [
    { subrama: 's-adm', nombre: 'Administrativos', vista: vista(ADM), liga: liga({ subrama: 's-adm' }) },
    { subrama: 's-prof', nombre: 'Profesores', vista: vista(PROF), liga: liga({ subrama: 's-prof', roles: { tipoUso: 'Uso' } }) },
  ]
  const r = ligarPorPropiedades(fuentes, ESPACIOS)
  const ps = personasDeConteo(r, fuentes)
  const de = (llave: string) => ps.find((p) => p.llave === llave)!

  it('una persona por fila con nivel; las que no resuelven no cuentan', () => {
    expect(ps.map((p) => p.llave)).toEqual(['A1', 'A2', 'P1'])
  })
  it('grupo = la primera sub-rama de la fila en el orden de las fuentes', () => {
    expect(de('A1').grupo).toBe('Administrativos')
    expect(de('P1').grupo).toBe('Profesores')
  })
  it('flotante, nivel, edificio y espacios salen del resultado', () => {
    expect(de('A2')).toMatchObject({ flotante: true, espacios: [], edificio: 'T', nivel: 'N1', nivelClave: 'T|N1' })
    expect(de('A1')).toMatchObject({ flotante: false, espacios: ['g-101'] })
  })
  it('tipo de uso, vicerrectoría y dirección de los roles de la fuente del grupo; sin rol, vacío', () => {
    expect(de('A1')).toMatchObject({ tipoUso: 'Asignado', vicerrectoria: 'VR 1', direccion: 'Dir 1' })
    expect(de('P1')).toMatchObject({ tipoUso: 'Compartido', vicerrectoria: '', direccion: '' })
  })
  it('si la fila ya no está en la vista, los valores quedan vacíos', () => {
    const sinFilas = [{ ...fuentes[0], vista: vista(tabla([])) }, fuentes[1]]
    expect(personasDeConteo(r, sinFilas).find((p) => p.llave === 'A1')).toMatchObject({ grupo: 'Administrativos', tipoUso: '', vicerrectoria: '' })
  })
  it('con otras propiedades: la 1.ª llave es el edificio y la 2.ª el nivel', () => {
    const sint: ResultadoConteo = {
      niveles: { 'T|P1': { clave: 'T|P1', valores: { Torre: 'T', Piso: 'P1' }, total: 1, porSubrama: {}, flotantes: 0, conGranular: 0, resumen: {} } },
      granular: {},
      filas: { Z: { nivel: 'T|P1', espacios: [], subramas: ['otra'], flotante: false } },
      faltantes: [],
      traslapes: [],
    }
    expect(personasDeConteo(sint, [])).toEqual([
      { llave: 'Z', grupo: '', edificio: 'T', nivel: 'P1', nivelClave: 'T|P1', flotante: false, tipoUso: '', vicerrectoria: '', direccion: '', espacios: [] },
    ])
  })
})

describe('personasDelProyecto', () => {
  const aprobada = (fecha: string, r: ResultadoConteo) => ({ fecha, autor: '', huellaDatos: '', llavesFilas: [], resultado: r })
  function proyecto(ligas: Liga[]): Proyecto {
    const p = proyectoVacio()
    return {
      ...p,
      madres: [{ id: 'm1', archivo: 'x.xlsx', hoja: 'H', filaEncabezados: 1, llaveFila: 'Clave', huella: '' }],
      ramas: [{ id: 'r1', madre: 'm1', nombre: 'Rama', columnas: COLS }],
      subramas: [
        { id: 's-adm', rama: 'r1', nombre: 'Administrativos', filtros: {}, filasOcultas: [] },
        { id: 's-rota', rama: 'r-no-existe', nombre: 'Rota', filtros: {}, filasOcultas: [] },
      ],
      ligas,
    }
  }
  const fuente: FuenteConteo = { subrama: 's-adm', nombre: 'Administrativos', vista: vista(ADM), liga: liga({ subrama: 's-adm' }) }
  const viejo = ligarPorPropiedades([{ ...fuente, vista: vista(tabla([ADM.filas[0]])) }], ESPACIOS)
  const nuevo = ligarPorPropiedades([fuente], ESPACIOS)

  it('sin ligas aprobadas no hay personas', () => {
    expect(personasDelProyecto(proyecto([liga({ subrama: 's-adm' })]), { m1: ADM })).toEqual([])
  })
  it('usa el resultado de la aprobación más reciente de la capa de conteo', () => {
    const p = proyecto([
      liga({ id: 'b', subrama: 's-adm', aprobada: aprobada('2026-12-02T00:00:00.000Z', nuevo) }),
      liga({ id: 'a', subrama: 's-adm', aprobada: aprobada('2026-12-01T00:00:00.000Z', viejo) }),
    ])
    const ps = personasDelProyecto(p, { m1: ADM })
    expect(ps.map((x) => x.llave)).toEqual(['A1', 'A2'])
    expect(ps[0]).toMatchObject({ grupo: 'Administrativos', vicerrectoria: 'VR 1' })
  })
  it('una liga a otra capa no cuenta', () => {
    expect(personasDelProyecto(proyecto([liga({ capa: 'espacios', aprobada: aprobada('2026-12-02', nuevo) })]), { m1: ADM })).toEqual([])
  })
  it('una fuente cuya vista no se puede armar conserva su nombre de sub-rama, sin roles, sin tumbar nada', () => {
    const p = proyecto([
      liga({ id: 'a', subrama: 's-adm', aprobada: aprobada('2026-12-01', nuevo) }),
      liga({ id: 'b', subrama: 's-rota', aprobada: aprobada('2026-11-01', nuevo) }),
    ])
    expect(personasDelProyecto(p, {}).map((x) => x.llave)).toEqual(['A1', 'A2'])
    expect(personasDelProyecto(p, {})[0]).toMatchObject({ grupo: 'Administrativos', tipoUso: '', vicerrectoria: '', direccion: '' })
    expect(personasDelProyecto(p, { m1: ADM })[0]).toMatchObject({ grupo: 'Administrativos', vicerrectoria: 'VR 1' })
  })
})

describe('el orden de las llaves de la liga no cambia el cruce con los espacios', () => {
  it('una liga con llaves [Nivel, Edificio] cuenta igual a las personas de su nivel', () => {
    const invertida = liga({
      subrama: 's-adm',
      llaves: [
        { columna: 'Nivel', propiedad: 'Nivel', normalizacion: {} },
        { columna: 'Edificio', propiedad: 'Edificio', normalizacion: {} },
      ],
    })
    const f: FuenteConteo = { subrama: 's-adm', nombre: 'Administrativos', vista: vista(ADM), liga: invertida }
    const r = ligarPorPropiedades([f], ESPACIOS)
    const ps = personasDeConteo(r, [f])
    expect(ps[0]).toMatchObject({ nivelClave: 'N1|T', edificio: 'T', nivel: 'N1' })
    const esp = (guid: string): RawSpace => ({
      guid, layer: '', attrs: { ID: guid, Edificio: 'T', Nivel: 'N1' }, tris: [], edges: [], area: 1, areaCaras: 1, z0: 0, h: 3, sinGeometria: false,
    })
    const d = { spaces: [esp('g-101'), esp('g-102')], people: ps, outlines: [], plantas: [], origin: [0, 0], fuentes: {}, avisos: [] } as Dataset
    const pr = prepare(d, DEFAULTS)
    expect(agregados(pr.spaces, pr.people, DEFAULTS).personas).toHaveLength(2)
    expect(pr.spaces[0].gruposNivel).toEqual(['Administrativos'])
  })
})

describe('fuentesDeCapa', () => {
  const aprobada = { fecha: 'f', autor: '', huellaDatos: '', llavesFilas: [], resultado: ligarPorPropiedades([], ESPACIOS) }
  const p: Proyecto = {
    ...proyectoVacio(),
    madres: [{ id: 'm1', archivo: 'x.xlsx', hoja: 'H', filaEncabezados: 1, llaveFila: 'Clave', huella: '' }],
    ramas: [{ id: 'r1', madre: 'm1', nombre: 'Rama', columnas: COLS }],
    subramas: [
      { id: 's-adm', rama: 'r1', nombre: 'Administrativos', filtros: {}, filasOcultas: [] },
      { id: 's-prof', rama: 'r1', nombre: 'Profesores', filtros: {}, filasOcultas: [] },
      { id: 's-rota', rama: 'r-no-existe', nombre: 'Rota', filtros: {}, filasOcultas: [] },
      { id: 's-nueva', rama: 'r1', nombre: 'Nueva', filtros: {}, filasOcultas: [] },
    ],
    ligas: [
      liga({ id: 'a', subrama: 's-adm', aprobada }),
      liga({ id: 'b', subrama: 's-prof', aprobada: null }),
      liga({ id: 'c', subrama: 's-rota', aprobada }),
      liga({ id: 'd', subrama: 's-prof', capa: 'espacios', aprobada }),
      liga({ id: 'e', subrama: 's-prof', aprobada }),
    ],
  }
  const tablas = { m1: ADM }
  const v = vista(PROF)

  it('las aprobadas de la misma capa en el orden del proyecto, y la que se edita en su lugar', () => {
    const r = fuentesDeCapa(p, tablas, liga({ id: 'b', subrama: 's-prof' }), v)
    expect(r.fuentes.map((f) => f.liga.id)).toEqual(['a', 'b', 'e'])
    expect(r.fuentes[1]).toMatchObject({ subrama: 's-prof', nombre: 'Profesores', vista: v, columnaLlaveFila: 'Clave' })
  })
  it('una liga nueva va al final; la que se revisa reemplaza a su versión aprobada', () => {
    expect(fuentesDeCapa(p, tablas, liga({ id: 'z', subrama: 's-nueva' }), v).fuentes.map((f) => f.liga.id)).toEqual(['a', 'e', 'z'])
    const r = fuentesDeCapa(p, tablas, liga({ id: 'a', subrama: 's-adm', valorFlotante: null }), v)
    expect(r.fuentes.map((f) => f.liga.id)).toEqual(['a', 'e'])
    expect(r.fuentes[0].liga.valorFlotante).toBeNull()
  })
  it('una fuente cuya vista no se puede armar se omite y se dice cuál', () => {
    expect(fuentesDeCapa(p, tablas, liga({ id: 'z', subrama: 's-nueva' }), v).omitidas).toEqual(['Rota'])
  })
})

import { describe, expect, it } from 'vitest'
import { ligarPorPropiedades, type EspacioConteo, type FuenteConteo, type ResultadoConteo } from './ligaConteo.ts'
import {
  desajusteConteo, fuentesDeCapa, hermanasDesactualizadas, personasDeConteo, personasDelProyecto, refrescarHermanas, textoDesajuste,
} from './personas.ts'
import { huellaDatos } from './capas.ts'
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
      niveles: { 'T|P1': { clave: 'T|P1', valores: { Torre: 'T', Piso: 'P1' }, total: 1, porSubrama: {}, flotantes: 0, conGranular: 0 } },
      granular: {},
      filas: { Z: { nivel: 'T|P1', espacios: [], subramas: ['otra'], flotante: false } },
      faltantes: [],
      traslapes: [],
    }
    const otra: FuenteConteo = { subrama: 'otra', nombre: 'Otra', vista: vista(tabla([])), liga: liga({ subrama: 'otra' }) }
    expect(personasDeConteo(sint, [otra])).toEqual([
      { llave: 'Z', grupo: 'Otra', edificio: 'T', nivel: 'P1', nivelClave: 'T|P1', flotante: false, tipoUso: '', vicerrectoria: '', direccion: '', espacios: [] },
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
    expect(r.fuentes[1]).toMatchObject({ subrama: 's-prof', nombre: 'Profesores', vista: v })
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

describe('fuentes quitadas y niveles que ya no existen', () => {
  // tres sub-ramas aprobadas en orden A, B, C; la aprobación de C guardó la capa completa (A + B + C)
  const COLS2 = ['Clave', 'Edificio', 'Nivel', 'Num', 'Uso', 'VR', 'Dir', 'Grupo']
  const T: Tabla = {
    columnas: COLS2,
    filas: [
      ['A1', 'T', 'N1', '', '', '', '', 'a'],
      ['B1', 'T', 'N1', '', '', '', '', 'b'],
      ['C1', 'T', 'N1', '', '', '', '', 'c'],
    ],
  }
  const sub = (id: string, g: string) => ({ id, rama: 'r1', nombre: id.toUpperCase(), filtros: { Grupo: { valores: [g], vacias: false } }, filasOcultas: [] })
  const vistaDeGrupo = (g: string): Vista => {
    const filas = T.filas.filter((f) => f[7] === g)
    return { tabla: { columnas: COLS2, filas }, llaves: filas.map((f) => f[0]), faltantes: [] }
  }
  const fA: FuenteConteo = { subrama: 'sa', nombre: 'SA', vista: vistaDeGrupo('a'), liga: liga({ id: 'la', subrama: 'sa' }) }
  const fB: FuenteConteo = { subrama: 'sb', nombre: 'SB', vista: vistaDeGrupo('b'), liga: liga({ id: 'lb', subrama: 'sb' }) }
  const fC: FuenteConteo = { subrama: 'sc', nombre: 'SC', vista: vistaDeGrupo('c'), liga: liga({ id: 'lc', subrama: 'sc' }) }
  const capaABC = ligarPorPropiedades([fA, fB, fC], ESPACIOS)
  const ap = (fecha: string, r: ResultadoConteo, v: Vista) => ({ fecha, autor: '', huellaDatos: huellaDatos(v, 'm'), llavesFilas: [...v.llaves], resultado: r })
  const completo: Proyecto = {
    ...proyectoVacio(),
    madres: [{ id: 'm1', archivo: 'x.xlsx', hoja: 'H', filaEncabezados: 1, llaveFila: 'Clave', huella: '' }],
    ramas: [{ id: 'r1', madre: 'm1', nombre: 'Rama', columnas: COLS2 }],
    subramas: [sub('sa', 'a'), sub('sb', 'b'), sub('sc', 'c')],
    ligas: [
      liga({ id: 'la', subrama: 'sa', aprobada: ap('2026-12-01', ligarPorPropiedades([fA], ESPACIOS), fA.vista) }),
      liga({ id: 'lb', subrama: 'sb', aprobada: ap('2026-12-02', ligarPorPropiedades([fA, fB], ESPACIOS), fB.vista) }),
      liga({ id: 'lc', subrama: 'sc', aprobada: ap('2026-12-03', capaABC, fC.vista) }),
    ],
  }
  const sinB: Proyecto = { ...completo, subramas: completo.subramas.filter((x) => x.id !== 'sb'), ligas: completo.ligas.filter((l) => l.id !== 'lb') }
  const tablas = { m1: T }

  it('con todas sus fuentes, la capa cuadra', () => {
    expect(personasDelProyecto(completo, tablas).map((x) => x.llave)).toEqual(['A1', 'B1', 'C1'])
    expect(desajusteConteo(completo, ESPACIOS)).toBeNull()
  })
  it('al borrar la sub-rama B, sus filas salen del tablero (no quedan como «Sin grupo»)', () => {
    const ps = personasDelProyecto(sinB, tablas)
    expect(ps.map((x) => x.llave)).toEqual(['A1', 'C1'])
    expect(ps.every((x) => x.grupo !== '')).toBe(true)
  })
  it('y las ligas que quedan de la capa se marcan desactualizadas, con el motivo', () => {
    const d = desajusteConteo(sinB, ESPACIOS)
    expect(d).toEqual({ idas: ['sb'], filasSinFuente: 1, faltan: [], nivelesSinGeometria: [] })
    expect(textoDesajuste(d!, new Map())).toBe('Se quitó una sub-rama de la capa: 1 persona ya no cuenta')
  })
  it('una fuente aprobada que no entró al conteo vigente se dice por su nombre', () => {
    const r = ligarPorPropiedades([fA, fB], ESPACIOS)
    const p: Proyecto = { ...completo, ligas: completo.ligas.map((l) => (l.id === 'lc' ? { ...l, aprobada: { ...l.aprobada!, fecha: '2026-11-01' } } : l.id === 'lb' ? { ...l, aprobada: { ...l.aprobada!, resultado: r } } : l)) }
    const d = desajusteConteo(p, ESPACIOS)
    expect(d?.faltan).toEqual(['sc'])
    expect(textoDesajuste(d!, new Map([['sc', 'SC']]))).toBe('No entra al conteo vigente: «SC»')
  })
  it('un nivel guardado sin espacios en el modelo actual marca la capa', () => {
    const nuevo: EspacioConteo[] = [{ guid: 'g-101', id: 'T-101', props: { Edificio: 'T', Nivel: 'N2' } }]
    const d = desajusteConteo(completo, nuevo)
    expect(d?.nivelesSinGeometria).toEqual(['T|N1'])
    expect(textoDesajuste(d!, new Map())).toBe('1 nivel del conteo ya no existe en el modelo')
    // sin modelo leído no se puede saber
    expect(desajusteConteo(completo, null)).toBeNull()
  })
  it('archivos viejos (sin `fuentes`, con `resumen` por nivel): se leen igual y las fuentes se deducen de las filas', () => {
    const { fuentes: _f, ...sinFuentes } = capaABC
    const niveles = Object.fromEntries(Object.entries(sinFuentes.niveles).map(([k, n]) => [k, { ...n, resumen: { Dir: { X: 1 } } }]))
    const viejo: ResultadoConteo = JSON.parse(JSON.stringify({ ...sinFuentes, niveles }))
    const conViejo = (q: Proyecto): Proyecto => ({ ...q, ligas: q.ligas.map((l) => (l.id === 'lc' ? { ...l, aprobada: { ...l.aprobada!, resultado: viejo } } : l)) })
    expect(personasDelProyecto(conViejo(completo), tablas).map((x) => x.llave)).toEqual(['A1', 'B1', 'C1'])
    expect(desajusteConteo(conViejo(completo), ESPACIOS)).toBeNull()
    expect(desajusteConteo(conViejo(sinB), ESPACIOS)?.idas).toEqual(['sb'])
  })

  describe('hermanas desactualizadas al aprobar otra liga de la capa', () => {
    // la tabla cambió después de aprobar A: A1 se fue y llegó A2
    const T2: Tabla = { ...T, filas: [...T.filas.slice(1), ['A2', 'T', 'N1', '', '', '', '', 'a']] }
    it('lista las otras fuentes cuya tabla cambió, sin la que se aprueba', () => {
      const h = hermanasDesactualizadas(completo, { m1: T2 }, completo.ligas[2], 'm')
      expect(h.map((x) => [x.liga, x.nombre])).toEqual([['la', 'SA']])
      expect(hermanasDesactualizadas(completo, tablas, completo.ligas[2], 'm')).toEqual([])
    })
    it('al confirmar, su huella y sus llaves pasan a las de hoy (dejan de verse desactualizadas)', () => {
      const h = hermanasDesactualizadas(completo, { m1: T2 }, completo.ligas[2], 'm')
      const p = refrescarHermanas(completo, h, capaABC)
      const la = p.ligas.find((l) => l.id === 'la')!
      expect(la.aprobada?.llavesFilas).toEqual(['A2'])
      expect(la.aprobada?.fecha).toBe('2026-12-01')
      expect(hermanasDesactualizadas(p, { m1: T2 }, completo.ligas[2], 'm')).toEqual([])
    })
    it('aprobar A; cambia A; aprobar C confirmando A; borrar C → la capa queda desactualizada, no vieja sin aviso', () => {
      const vA = vistaDeGrupo('a')
      const soloA: Proyecto = {
        ...completo,
        subramas: [sub('sa', 'a'), sub('sc', 'c')],
        ligas: [liga({ id: 'la', subrama: 'sa', aprobada: ap('2026-12-01', ligarPorPropiedades([fA], ESPACIOS), vA) })],
      }
      // la tabla de A cambia (A1 se va, llega A2) y se aprueba C contando la capa con la tabla de hoy
      const fA2: FuenteConteo = { ...fA, vista: { tabla: { columnas: COLS2, filas: [['A2', 'T', 'N1', '', '', '', '', 'a']] }, llaves: ['A2'], faltantes: [] } }
      const capaAC = ligarPorPropiedades([fA2, fC], ESPACIOS)
      const lc = liga({ id: 'lc', subrama: 'sc', aprobada: ap('2026-12-03', capaAC, fC.vista) })
      const h = hermanasDesactualizadas(soloA, { m1: T2 }, lc, 'm')
      expect(h.map((x) => x.liga)).toEqual(['la'])
      const conC = refrescarHermanas({ ...soloA, ligas: [...soloA.ligas, lc] }, h, capaAC)
      expect(personasDelProyecto(conC, { m1: T2 }).map((x) => x.llave)).toEqual(['A2', 'C1'])
      // se borra C: el tablero cae en el conteo guardado en A, que ya incluye la tabla de hoy y nombra a C
      const sinC: Proyecto = { ...conC, subramas: conC.subramas.filter((x) => x.id !== 'sc'), ligas: conC.ligas.filter((l) => l.id !== 'lc') }
      expect(personasDelProyecto(sinC, { m1: T2 }).map((x) => x.llave)).toEqual(['A2'])
      expect(desajusteConteo(sinC, ESPACIOS)).toMatchObject({ idas: ['sc'], filasSinFuente: 1 })
    })
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { carpetaEnMemoria } from '../io/carpetaMemoria.ts'
import { cargarProyecto } from '../io/proyectoArchivo.ts'
import { DEFAULTS } from '../engine/params.ts'
import { useProyecto } from './proyecto.ts'
import { FILTROS_VACIOS, conCapas, recalcularCapas, useApp, type ColorBy, type FiltroKey, type StatsDim } from './store.ts'
import { proyectoVacio } from '../engine/datos/proyecto.ts'
import { pasa } from './derived.ts'
import type { Space } from '../engine/types.ts'
import type { Dataset, RawSpace } from '../engine/types.ts'
import type { Liga } from '../engine/datos/proyecto.ts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('parámetros de la calculadora en el archivo de proyecto', () => {
  it('setParams escribe en el proyecto, se guarda, y deshacer los regresa', async () => {
    const c = carpetaEnMemoria({})
    await useProyecto.getState().abrir(c)
    expect(useApp.getState().params).toEqual(DEFAULTS)
    useApp.getState().setParams((p) => void (p.holgura = DEFAULTS.holgura + 1))
    expect(useProyecto.getState().h.presente.parametros?.holgura).toBe(DEFAULTS.holgura + 1)
    expect(useApp.getState().params.holgura).toBe(DEFAULTS.holgura + 1)
    await vi.advanceTimersByTimeAsync(600)
    expect((await cargarProyecto(c))?.proyecto.parametros?.holgura).toBe(DEFAULTS.holgura + 1)
    useProyecto.getState().deshacer()
    expect(useApp.getState().params.holgura).toBe(DEFAULTS.holgura)
  })

  it('cambios seguidos son un solo paso de deshacer; espaciados, dos', async () => {
    await useProyecto.getState().abrir(carpetaEnMemoria({}))
    useApp.getState().setParams((p) => void (p.holgura = 1))
    vi.advanceTimersByTime(200)
    useApp.getState().setParams((p) => void (p.holgura = 2))
    expect(useProyecto.getState().h.pasado).toHaveLength(1)
    vi.advanceTimersByTime(1500)
    useApp.getState().setParams((p) => void (p.holgura = 3))
    expect(useProyecto.getState().h.pasado).toHaveLength(2)
    useProyecto.getState().deshacer()
    expect(useApp.getState().params.holgura).toBe(2)
    useProyecto.getState().deshacer()
    expect(useApp.getState().params.holgura).toBe(DEFAULTS.holgura)
  })

  it('resetParams deja parametros en null y los valores por defecto', async () => {
    await useProyecto.getState().abrir(carpetaEnMemoria({}))
    useApp.getState().setParams((p) => void (p.holgura = 7))
    useApp.getState().resetParams()
    expect(useProyecto.getState().h.presente.parametros).toBeNull()
    expect(useApp.getState().params).toEqual(DEFAULTS)
  })
})

const espacio = (guid: string, attrs: Record<string, string>): RawSpace => ({
  guid, layer: '', attrs, tris: [], edges: [], area: 0, areaCaras: 0, z0: 0, h: 0, sinGeometria: true,
})

describe('capa «Espacios» en el tablero', () => {
  const liga: Liga = {
    id: 'l1', subrama: 's1', capa: 'espacios', tipo: 'id', llaves: [], llaveGranular: null, roles: {}, valorFlotante: null,
    decisiones: [], multiEspacio: {},
    aprobada: {
      fecha: '', autor: '', huellaDatos: '', llavesFilas: [],
      resultado: { asignados: { g1: { Nombre: 'Oficina' } }, sinFila: [], sinGeometria: [], duplicadosModelo: [], conflictos: [] },
    },
  }

  it('aprobar una liga cambia `data`; deshacer la quita y rehacer la regresa', async () => {
    await useProyecto.getState().abrir(carpetaEnMemoria({}))
    const base = { spaces: [espacio('g1', { ID: '1', Nombre: 'Sala' })] } as Dataset
    useApp.setState({ dataSinCapas: base, data: conCapas(base, useProyecto.getState().h.presente, {}) })
    expect(useApp.getState().data).toBe(base)
    useProyecto.getState().cambiar((p) => ({ ...p, ligas: [...p.ligas, liga] }), 'Aprobar liga')
    expect(useApp.getState().data?.spaces[0].attrs.Nombre).toBe('Oficina')
    expect(useApp.getState().dataSinCapas?.spaces[0].attrs.Nombre).toBe('Sala')
    useProyecto.getState().deshacer()
    expect(useApp.getState().data?.spaces[0].attrs.Nombre).toBe('Sala')
    useProyecto.getState().rehacer()
    expect(useApp.getState().data?.spaces[0].attrs.Nombre).toBe('Oficina')
    // una liga pendiente (sin aprobar) no escribe nada
    useProyecto.getState().cambiar((p) => ({ ...p, ligas: [{ ...liga, aprobada: null }] }), 'Quitar aprobación')
    expect(useApp.getState().data?.spaces[0].attrs.Nombre).toBe('Sala')
  })
})

describe('capa «Empleados» en el tablero', () => {
  const r = {
    niveles: { 'T|N1': { clave: 'T|N1', valores: { Edificio: 'T', Nivel: 'N1' }, total: 1, porSubrama: {}, flotantes: 1, conGranular: 0 } },
    granular: {},
    filas: { P1: { nivel: 'T|N1', espacios: [], subramas: ['s1'], flotante: true } },
    faltantes: [],
    traslapes: [],
  }
  const liga: Liga = {
    id: 'l2', subrama: 's1', capa: 'empleados', tipo: 'propiedades', llaves: [], llaveGranular: null, roles: {}, valorFlotante: null,
    decisiones: [], multiEspacio: {},
    aprobada: { fecha: '2026-12-01T00:00:00.000Z', autor: '', huellaDatos: '', llavesFilas: [], resultado: r },
  }
  // la sub-rama de la liga: sin ella la liga ya no es fuente de la capa
  const s1 = { id: 's1', rama: 'r1', nombre: 'Grupo A', filtros: {}, filasOcultas: [] as string[] }

  it('aprobar una liga de conteo llena las personas; deshacer las quita', async () => {
    await useProyecto.getState().abrir(carpetaEnMemoria({}))
    const base = { spaces: [], people: [] } as unknown as Dataset
    useApp.setState({ dataSinCapas: base, data: conCapas(base, useProyecto.getState().h.presente, {}) })
    expect(useApp.getState().data?.people).toEqual([])
    useProyecto.getState().cambiar((p) => ({ ...p, subramas: [...p.subramas, s1], ligas: [...p.ligas, liga] }), 'Aprobar liga')
    expect(useApp.getState().data?.people.map((x) => [x.llave, x.nivelClave, x.flotante])).toEqual([['P1', 'T|N1', true]])
    useProyecto.getState().deshacer()
    expect(useApp.getState().data?.people).toEqual([])
  })

  it('`data` conserva su identidad tras un cambio del proyecto que no toca las capas', async () => {
    await useProyecto.getState().abrir(carpetaEnMemoria({}))
    const base = { spaces: [espacio('g1', { ID: '1' })], people: [] } as unknown as Dataset
    useApp.setState({ dataSinCapas: base, data: conCapas(base, useProyecto.getState().h.presente, {}) })
    useProyecto.getState().cambiar((p) => ({ ...p, subramas: [...p.subramas, s1], ligas: [...p.ligas, liga] }), 'Aprobar liga')
    const d1 = useApp.getState().data
    expect(d1?.people).toHaveLength(1)
    // una sub-rama nueva, una edición de sub-rama, una tabla que nadie usa y los parámetros: nada de eso cambia `data`
    const sub = { id: 's9', rama: 'r9', nombre: 'Otra', filtros: {}, filasOcultas: [] }
    useProyecto.getState().cambiar((p) => ({ ...p, subramas: [...p.subramas, sub] }), 'Nueva sub-rama')
    useProyecto.getState().cambiar((p) => ({ ...p, subramas: p.subramas.map((x) => ({ ...x, filasOcultas: ['z'] })) }), 'Editar sub-rama')
    useProyecto.getState().cargarTabla('otra-madre', { columnas: ['a'], filas: [['1']] })
    useApp.getState().setParams((p) => void (p.holgura = 3))
    expect(useApp.getState().data).toBe(d1)
    expect(useApp.getState().data?.spaces).toBe(d1?.spaces)
    expect(useApp.getState().data?.people).toBe(d1?.people)
  })

  it('recalcularCapas: editar la sub-rama de la liga sin cambiar a las personas conserva `data`', () => {
    const base = { spaces: [espacio('g1', { ID: '1' })], people: [] } as unknown as Dataset
    const sub = { id: 's1', rama: 'r1', nombre: 'Grupo A', filtros: {}, filasOcultas: [] as string[] }
    const p0 = {
      ...proyectoVacio(),
      madres: [{ id: 'm1', archivo: 'x.xlsx', hoja: 'H', filaEncabezados: 1, llaveFila: 'Clave', huella: '' }],
      ramas: [{ id: 'r1', madre: 'm1', nombre: 'R', columnas: ['Clave'] }],
      subramas: [sub],
      ligas: [liga],
    }
    const tablas = { m1: { columnas: ['Clave'], filas: [['P1'], ['P2']] } }
    const d1 = conCapas(base, p0, tablas)
    expect(d1?.people.map((x) => x.grupo)).toEqual(['Grupo A'])
    const p1 = { ...p0, subramas: [{ ...sub, filasOcultas: ['P2'] }] }
    expect(recalcularCapas(d1, base, { p: p0, tablas }, { p: p1, tablas })).toBe(d1)
    // renombrar la sub-rama sí cambia a las personas (su grupo)
    const p2 = { ...p0, subramas: [{ ...sub, nombre: 'Grupo B' }] }
    const d2 = recalcularCapas(d1, base, { p: p0, tablas }, { p: p2, tablas })
    expect(d2?.people.map((x) => x.grupo)).toEqual(['Grupo B'])
    expect(d2?.spaces).toBe(d1?.spaces)
  })

  it('conCapas sin capas ni personas devuelve el mismo dataset', () => {
    const base = { spaces: [espacio('g1', { ID: '1' })], people: [] } as unknown as Dataset
    expect(conCapas(base, { ...useProyecto.getState().h.presente, ligas: [] }, {})).toBe(base)
  })

  it('un archivo con parámetros viejos (alcance, liga por ID) sigue cargando y los ignora', async () => {
    const p = { ...DEFAULTS, alcanceIncluido: ['x'], ligarPorId: true, holgura: 2 }
    const c = carpetaEnMemoria({})
    await useProyecto.getState().abrir(c)
    useProyecto.getState().cambiar((x) => ({ ...x, parametros: p }), 'Parámetros viejos')
    expect(useApp.getState().params.holgura).toBe(2)
    expect('alcanceIncluido' in useApp.getState().params).toBe(false)
    expect('ligarPorId' in useApp.getState().params).toBe(false)
  })
})

describe('filtro «grupo»', () => {
  const vacios: Record<FiltroKey, string[]> = { ...FILTROS_VACIOS }
  const sp = (gruposNivel: string[]) =>
    ({ validacion: 'Completo', edificio: 'T', nivel: 'N1', categoria: 'C', nombre: 'N', vrT: [], dirT: [], tipologia: 'X', reservable: '', texto: '', gruposNivel }) as unknown as Space
  it('pasa el espacio cuyo nivel tiene personas del grupo', () => {
    const f = { ...vacios, grupo: ['Grupo B'] }
    expect(pasa(sp(['Grupo A', 'Grupo B']), f, '', false)).toBe(true)
    expect(pasa(sp(['Grupo A']), f, '', false)).toBe(false)
    expect(pasa(sp([]), f, '', false)).toBe(false)
    expect(pasa(sp([]), vacios, '', false)).toBe(true)
    expect(pasa(sp([]), f, '', false, 'grupo')).toBe(true)
  })
})

describe('alInicio (Esc)', () => {
  it('quita filtros, búsqueda, leyenda y el edificio de la planta: regresa a todo el campus', () => {
    const s = useApp.getState()
    s.set({
      filtros: { ...s.filtros, categoria: ['Trabajo individual'], tipo: ['Trabajo individual|Oficina individual'], edificio: ['A'] },
      busqueda: 'sala',
      leyendaFiltro: { colorBy: 'categoria', colores: ['#000'] },
      planta: { edificio: 'A', nivel: 'N1' },
    })
    useApp.getState().alInicio()
    const d = useApp.getState()
    expect(Object.values(d.filtros).every((v) => v.length === 0)).toBe(true)
    expect(d.busqueda).toBe('')
    expect(d.leyendaFiltro).toBeNull()
    expect(d.planta).toEqual({ edificio: null, nivel: null })
  })
})

describe('«Color» y Stats', () => {
  it('cambiar el color pone las Stats en su jerarquía; volver a elegir el mismo no las mueve', () => {
    const casos: [ColorBy, StatsDim, boolean][] = [
      ['grupo', 'grupo', false],
      ['categoria', 'espacio', false],
      ['edificio', 'edificio', false],
      ['vicerrectoria', 'organizacion', false],
      ['direccion', 'organizacion', true],
      ['validacion', 'leyenda', false],
      ['personas', 'leyenda', false],
      ['ppp', 'leyenda', false],
    ]
    for (const [color, dim, expandir] of casos) {
      useApp.getState().set({ colorBy: color === 'grupo' ? 'categoria' : 'grupo' })
      useApp.getState().set({ colorBy: color })
      expect(useApp.getState().stats, color).toMatchObject({ dim, expandir })
    }
    useApp.getState().set({ stats: { ...useApp.getState().stats, dim: 'edificio' } })
    useApp.getState().set({ colorBy: 'ppp' })
    expect(useApp.getState().stats.dim).toBe('edificio')
  })
})

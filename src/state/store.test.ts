import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { carpetaEnMemoria } from '../io/carpetaMemoria.ts'
import { cargarProyecto } from '../io/proyectoArchivo.ts'
import { DEFAULTS } from '../engine/params.ts'
import { useProyecto } from './proyecto.ts'
import { conCapas, useApp } from './store.ts'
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

describe('capa «Espacios» en el tablero', () => {
  const espacio = (guid: string, attrs: Record<string, string>): RawSpace => ({
    guid, layer: '', attrs, tris: [], edges: [], area: 0, areaCaras: 0, z0: 0, h: 0, sinGeometria: true,
  })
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
    niveles: { 'T|N1': { clave: 'T|N1', valores: { Edificio: 'T', Nivel: 'N1' }, total: 1, porSubrama: {}, flotantes: 1, conGranular: 0, resumen: {} } },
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

  it('aprobar una liga de conteo llena las personas; deshacer las quita', async () => {
    await useProyecto.getState().abrir(carpetaEnMemoria({}))
    const base = { spaces: [], people: [] } as unknown as Dataset
    useApp.setState({ dataSinCapas: base, data: conCapas(base, useProyecto.getState().h.presente, {}) })
    expect(useApp.getState().data?.people).toEqual([])
    useProyecto.getState().cambiar((p) => ({ ...p, ligas: [...p.ligas, liga] }), 'Aprobar liga')
    expect(useApp.getState().data?.people.map((x) => [x.llave, x.nivelClave, x.flotante])).toEqual([['P1', 'T|N1', true]])
    useProyecto.getState().deshacer()
    expect(useApp.getState().data?.people).toEqual([])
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

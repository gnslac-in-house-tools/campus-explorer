import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { carpetaEnMemoria } from '../io/carpetaMemoria.ts'
import { cargarProyecto } from '../io/proyectoArchivo.ts'
import { DEFAULTS } from '../engine/params.ts'
import { useProyecto } from './proyecto.ts'
import { useApp } from './store.ts'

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

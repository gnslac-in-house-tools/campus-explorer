import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ARCHIVO_PROYECTO, ErrorSoloLectura } from '../io/carpeta.ts'
import { carpetaEnMemoria } from '../io/carpetaMemoria.ts'
import { cargarProyecto } from '../io/proyectoArchivo.ts'
import { escribirProyecto, proyectoVacio } from '../engine/datos/proyecto.ts'
import { useProyecto } from './proyecto.ts'
import { guardarAutor } from './guardado.ts'

const texto = async (c: ReturnType<typeof carpetaEnMemoria>, n: string) => new TextDecoder().decode(await c.leer(n))
const conCapa = (nombre: string) => (p: ReturnType<typeof proyectoVacio>) => ({
  ...p,
  capas: [...p.capas, { id: nombre, nombre, clase: 'caracteristicas' as const }],
})

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('store del proyecto', () => {
  it('abrir una carpeta vacía da un proyecto vacío; cambiar guarda a los 600 ms', async () => {
    const c = carpetaEnMemoria({})
    await useProyecto.getState().abrir(c)
    expect(useProyecto.getState().h.presente).toEqual(proyectoVacio())
    expect(useProyecto.getState().guardado).toBe('ok')
    useProyecto.getState().cambiar(conCapa('x'), 'Capa x')
    expect(await c.fecha(ARCHIVO_PROYECTO)).toBeNull()
    await vi.advanceTimersByTimeAsync(600)
    const g = await cargarProyecto(c)
    expect(g?.proyecto.capas.some((k) => k.id === 'x')).toBe(true)
    expect(g?.proyecto.revision.n).toBe(1)
    expect(useProyecto.getState().guardado).toBe('ok')
    expect(useProyecto.getState().fechaProyecto).toBe(g?.fecha)
  })

  it('si otra persona guardó, no sobrescribe y queda en cambio-externo', async () => {
    const c = carpetaEnMemoria({ [ARCHIVO_PROYECTO]: escribirProyecto(proyectoVacio()) })
    await useProyecto.getState().abrir(c)
    c.tocar(ARCHIVO_PROYECTO)
    const antes = await texto(c, ARCHIVO_PROYECTO)
    useProyecto.getState().cambiar(conCapa('x'), 'Capa x')
    await vi.advanceTimersByTimeAsync(600)
    expect(useProyecto.getState().guardado).toBe('cambio-externo')
    expect(await texto(c, ARCHIVO_PROYECTO)).toBe(antes)
    // mientras no se resuelva, no vuelve a intentar guardar
    useProyecto.getState().cambiar(conCapa('y'), 'Capa y')
    await vi.advanceTimersByTimeAsync(600)
    expect(useProyecto.getState().guardado).toBe('cambio-externo')
    expect(await texto(c, ARCHIVO_PROYECTO)).toBe(antes)
  })

  it('en una carpeta de solo lectura no escribe nada', async () => {
    const c = carpetaEnMemoria({}, false)
    await useProyecto.getState().abrir(c)
    expect(useProyecto.getState().guardado).toBe('solo-lectura')
    useProyecto.getState().cambiar(conCapa('x'), 'Capa x')
    await vi.advanceTimersByTimeAsync(600)
    expect(useProyecto.getState().guardado).toBe('solo-lectura')
    expect(await c.fecha(ARCHIVO_PROYECTO)).toBeNull()
  })

  it('si el sistema no deja escribir (carpeta abierta con permiso del navegador), pasa a solo lectura y no reintenta', async () => {
    const c = carpetaEnMemoria({})
    const escribir = vi.fn(async () => {
      throw new ErrorSoloLectura('El sistema no deja escribir en esta carpeta (solo lectura): los cambios se quedan en esta pestaña y no se guardan')
    })
    await useProyecto.getState().abrir({ ...c, escribible: true, escribir })
    expect(useProyecto.getState().guardado).toBe('ok')
    useProyecto.getState().cambiar(conCapa('x'), 'Capa x')
    await vi.advanceTimersByTimeAsync(600)
    expect(useProyecto.getState().guardado).toBe('solo-lectura')
    expect(useProyecto.getState().errorGuardado).toMatch(/^El sistema no deja escribir/)
    useProyecto.getState().cambiar(conCapa('y'), 'Capa y')
    await vi.advanceTimersByTimeAsync(600)
    expect(escribir).toHaveBeenCalledTimes(1)
    expect(useProyecto.getState().guardado).toBe('solo-lectura')
  })

  it('anotar el modelo leído al abrir no escribe el archivo ni agrega un paso de deshacer; va con el primer cambio', async () => {
    const c = carpetaEnMemoria({})
    await useProyecto.getState().abrir(c)
    useProyecto.getState().anotarModelo({ archivo: 'campus.3dm', huella: 'h1' })
    expect(useProyecto.getState().h.presente.modelo).toEqual({ archivo: 'campus.3dm', huella: 'h1' })
    expect(useProyecto.getState().h.pasado).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(600)
    expect(await c.fecha(ARCHIVO_PROYECTO)).toBeNull()
    useProyecto.getState().cambiar(conCapa('x'), 'Capa x')
    useProyecto.getState().deshacer()
    // deshacer quita la capa, no el modelo
    expect(useProyecto.getState().h.presente.modelo?.archivo).toBe('campus.3dm')
    await vi.advanceTimersByTimeAsync(600)
    expect((await cargarProyecto(c))?.proyecto.modelo).toEqual({ archivo: 'campus.3dm', huella: 'h1' })
  })

  it('guarda quién hizo el cambio en revision.autor (el nombre que se usó al aprobar en este navegador)', async () => {
    const c = carpetaEnMemoria({})
    await useProyecto.getState().abrir(c)
    guardarAutor('Ana')
    useProyecto.getState().cambiar(conCapa('x'), 'Capa x')
    await vi.advanceTimersByTimeAsync(600)
    expect((await cargarProyecto(c))?.proyecto.revision.autor).toBe('Ana')
  })

  it('deshacer restaura el proyecto anterior y programa un guardado', async () => {
    const c = carpetaEnMemoria({})
    await useProyecto.getState().abrir(c)
    useProyecto.getState().cambiar(conCapa('x'), 'Capa x')
    await vi.advanceTimersByTimeAsync(600)
    useProyecto.getState().deshacer()
    expect(useProyecto.getState().h.presente.capas.some((k) => k.id === 'x')).toBe(false)
    await vi.advanceTimersByTimeAsync(600)
    const g = await cargarProyecto(c)
    expect(g?.proyecto.capas.some((k) => k.id === 'x')).toBe(false)
    expect(g?.proyecto.revision.n).toBe(2)
    useProyecto.getState().rehacer()
    expect(useProyecto.getState().h.presente.capas.some((k) => k.id === 'x')).toBe(true)
  })

  it('guardar como copia escribe mi versión al lado y recarga la del equipo', async () => {
    const c = carpetaEnMemoria({ [ARCHIVO_PROYECTO]: escribirProyecto(proyectoVacio()) })
    await useProyecto.getState().abrir(c)
    c.tocar(ARCHIVO_PROYECTO)
    useProyecto.getState().cambiar(conCapa('mia'), 'Capa mía')
    await vi.advanceTimersByTimeAsync(600)
    expect(useProyecto.getState().guardado).toBe('cambio-externo')
    await useProyecto.getState().guardarComoCopia()
    const nombre = useProyecto.getState().ultimaCopia
    expect(nombre).toMatch(/^campus-explorer\.proyecto \(copia /)
    expect(await texto(c, nombre!)).toContain('"mia"')
    expect(useProyecto.getState().h.presente.capas.some((k) => k.id === 'mia')).toBe(false)
    expect(useProyecto.getState().guardado).toBe('ok')
  })
})

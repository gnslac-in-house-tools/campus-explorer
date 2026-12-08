// El proyecto abierto: la carpeta, el archivo de proyecto con su historial (deshacer/rehacer), las tablas de las
// madres y el guardado automático con retardo. Cada cambio pasa por `cambiar` y es deshacible.
import { create } from 'zustand'
import type { Carpeta } from '../io/carpeta.ts'
import { cargarProyecto, guardarCopia, guardarProyecto } from '../io/proyectoArchivo.ts'
import { MADRE_MODELO, proyectoVacio, type Proyecto } from '../engine/datos/proyecto.ts'
import { leerTabla, type Tabla } from '../engine/datos/tabla.ts'
import { deshacer, enTodos, hacer, historial, rehacer, type Historial } from '../engine/datos/historial.ts'
import { autorGuardado } from './guardado.ts'

export type EstadoGuardado = 'ok' | 'guardando' | 'cambio-externo' | 'solo-lectura' | 'error'

export interface EstadoProyecto {
  carpeta: Carpeta | null
  /** Fecha del archivo de proyecto cuando se leyó o se guardó por última vez; null si no existe todavía. */
  fechaProyecto: number | null
  h: Historial<Proyecto>
  /** Por madre.id */
  tablas: Record<string, Tabla>
  /** madre.id → mensaje, cuando no se pudo leer su Excel. */
  erroresTablas: Record<string, string>
  guardado: EstadoGuardado
  errorGuardado: string | null
  /** Nombre de la última copia guardada con «Guardar la mía como copia». */
  ultimaCopia: string | null
  /** Lo pone el asistente (Tarea 10): mientras está abierto, Ctrl+Z es suyo. */
  asistenteAbierto: boolean
  /** Revisión (n) del archivo según la última lectura o guardado; las revisiones guardadas siempre suben. */
  revisionArchivo: number
  abrir(c: Carpeta): Promise<void>
  cargarTabla(madreId: string, t: Tabla): void
  cambiar(fn: (p: Proyecto) => Proyecto, etiqueta: string): void
  /**
   * Anota el modelo que se leyó (archivo y huella) sin paso de deshacer y sin guardar: abrir una carpeta no escribe
   * el archivo de proyecto; el modelo va con el primer cambio real.
   */
  anotarModelo(modelo: Proyecto['modelo']): void
  deshacer(): void
  rehacer(): void
  recargarExterno(): Promise<void>
  guardarComoCopia(): Promise<void>
  setAsistente(abierto: boolean): void
}

const RETARDO_MS = 600

let temporizador: ReturnType<typeof setTimeout> | null = null
let guardando = false
let volverAGuardar = false
/** Cada `abrir` invalida los guardados y lecturas de la carpeta anterior. */
let generacion = 0

function cancelarGuardado() {
  if (temporizador !== null) clearTimeout(temporizador)
  temporizador = null
  volverAGuardar = false
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

export const useProyecto = create<EstadoProyecto>()((set, get) => {
  function programarGuardado() {
    const { carpeta, guardado } = get()
    // solo lectura: la carpeta o el sistema no dejan escribir; no se vuelve a intentar
    if (!carpeta || !carpeta.escribible || guardado === 'cambio-externo' || guardado === 'solo-lectura') return
    if (temporizador !== null) clearTimeout(temporizador)
    temporizador = setTimeout(() => {
      temporizador = null
      void guardar()
    }, RETARDO_MS)
  }

  async function guardar() {
    if (guardando) {
      volverAGuardar = true
      return
    }
    const { carpeta, h, fechaProyecto, revisionArchivo, guardado } = get()
    if (!carpeta || !carpeta.escribible || guardado === 'cambio-externo' || guardado === 'solo-lectura') return
    const gen = generacion
    guardando = true
    set({ guardado: 'guardando', errorGuardado: null })
    try {
      // La revisión que se escribe es siempre la del archivo + 1, aunque deshagamos a un estado más viejo. El autor es
      // el nombre que se usa al aprobar en este navegador ('' si nunca se escribió).
      const p: Proyecto = { ...h.presente, revision: { ...h.presente.revision, n: revisionArchivo, autor: autorGuardado() } }
      const r = await guardarProyecto(carpeta, p, fechaProyecto)
      if (gen !== generacion) return
      if (r.ok) set({ fechaProyecto: r.fecha, revisionArchivo: revisionArchivo + 1, guardado: 'ok' })
      else set({ guardado: r.motivo, errorGuardado: r.mensaje ?? null })
    } catch (e) {
      if (gen === generacion) set({ guardado: 'error', errorGuardado: mensaje(e) })
    } finally {
      guardando = false
      if (volverAGuardar && gen === generacion) {
        volverAGuardar = false
        programarGuardado()
      }
    }
  }

  return {
    carpeta: null,
    fechaProyecto: null,
    h: historial(proyectoVacio()),
    tablas: {},
    erroresTablas: {},
    guardado: 'ok',
    errorGuardado: null,
    ultimaCopia: null,
    asistenteAbierto: false,
    revisionArchivo: 0,

    async abrir(c) {
      cancelarGuardado()
      const gen = ++generacion
      const cargado = await cargarProyecto(c)
      const proyecto = cargado?.proyecto ?? proyectoVacio()
      const tablas: Record<string, Tabla> = {}
      const erroresTablas: Record<string, string> = {}
      for (const m of proyecto.madres) {
        // la del User Text del modelo se arma cuando se lee el modelo (store.cargarDesdeCarpeta)
        if (m.archivo === MADRE_MODELO) continue
        try {
          tablas[m.id] = leerTabla(await c.leer(m.archivo), m.hoja, m.filaEncabezados)
        } catch (e) {
          erroresTablas[m.id] = mensaje(e)
        }
      }
      if (gen !== generacion) return
      set({
        carpeta: c,
        fechaProyecto: cargado?.fecha ?? null,
        revisionArchivo: proyecto.revision.n,
        h: historial(proyecto),
        tablas,
        erroresTablas,
        guardado: c.escribible ? 'ok' : 'solo-lectura',
        errorGuardado: null,
      })
    },

    cargarTabla(madreId, t) {
      set((s) => {
        const { [madreId]: _quitado, ...errores } = s.erroresTablas
        return { tablas: { ...s.tablas, [madreId]: t }, erroresTablas: errores }
      })
    },

    cambiar(fn, etiqueta) {
      set((s) => ({ h: hacer(s.h, fn(s.h.presente), etiqueta) }))
      programarGuardado()
    },

    anotarModelo(modelo) {
      set((s) => ({ h: enTodos(s.h, (p) => ({ ...p, modelo })) }))
    },

    deshacer() {
      const h = deshacer(get().h)
      if (h === get().h) return
      set({ h })
      programarGuardado()
    },

    rehacer() {
      const h = rehacer(get().h)
      if (h === get().h) return
      set({ h })
      programarGuardado()
    },

    async recargarExterno() {
      const c = get().carpeta
      if (c) await get().abrir(c)
    },

    async guardarComoCopia() {
      const { carpeta, h } = get()
      if (!carpeta) return
      try {
        const nombre = await guardarCopia(carpeta, { ...h.presente, revision: { ...h.presente.revision, autor: autorGuardado() } }, new Date())
        await get().recargarExterno()
        set({ ultimaCopia: nombre })
      } catch (e) {
        set({ guardado: 'error', errorGuardado: mensaje(e) })
      }
    },

    setAsistente(abierto) {
      set({ asistenteAbierto: abierto })
    },
  }
})

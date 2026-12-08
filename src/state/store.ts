// Estado de la app: archivos cargados, parámetros de la calculadora, filtros, selección y vista.
import { create } from 'zustand'
import { DEFAULTS, cloneParams, type Params } from '../engine/params.ts'
import { dataset, fuenteDe, leerParte, type Fuente, type Partes } from '../io/load.ts'
import type { Dataset } from '../engine/types.ts'
import { archivosGuardados, guardarArchivo, guardarVista, vistaGuardada } from './guardado.ts'

export type Tab = 'modelo' | 'vicerrectorias' | 'escenarios'
export type ColorBy = 'categoria' | 'edificio' | 'vicerrectoria' | 'direccion' | 'validacion' | 'ppp'
/** dividida: plantas a la izquierda y 3D a la derecha. */
export type Vista = 'dividida' | '3d' | 'superior' | 'planta'
/** nivel: código de nivel (N1, NSO…), el mismo en todos los edificios; tipo: el Nombre del espacio (Oficina individual…). */
export type FiltroKey = 'edificio' | 'nivel' | 'categoria' | 'tipo' | 'vicerrectoria' | 'direccion' | 'grupo' | 'tipologia' | 'reservable' | 'validacion'
/** Jerarquías de los Stats: Categoría › Tipo de espacio, Vicerrectoría › Dirección, Edificio › Nivel. */
export type StatsDim = 'espacio' | 'organizacion' | 'edificio'
export type StatsGrafica = 'treemap' | 'donut' | 'barras'
export type StatsMedida = 'area' | 'personas'

const PARAMS_KEY = 'campus.params.v2'
const FUENTES: Fuente[] = ['modelo', 'bases', 'colaboradores']
const FILTROS_VACIOS: Record<FiltroKey, string[]> = { edificio: [], nivel: [], categoria: [], tipo: [], vicerrectoria: [], direccion: [], grupo: [], tipologia: [], reservable: [], validacion: [] }

/** El edificio en foco: hay exactamente un edificio en el filtro. Sin foco se ve el conjunto. */
export const edificioFoco = (f: Record<FiltroKey, string[]>): string | null => (f.edificio.length === 1 ? f.edificio[0] : null)

function paramsGuardados(): Params {
  try {
    const raw = localStorage.getItem(PARAMS_KEY)
    if (raw) return { ...cloneParams(DEFAULTS), ...(JSON.parse(raw) as Partial<Params>) }
  } catch {
    /* sin almacenamiento: los por defecto */
  }
  return cloneParams(DEFAULTS)
}

export interface Carga {
  fuente: Fuente
  estado: 'cargando' | 'ok' | 'error'
  nombre: string
  mensaje?: string
}

interface State {
  partes: Partes
  data: Dataset | null
  cargas: Partial<Record<Fuente, Carga>>
  params: Params
  filtros: Record<FiltroKey, string[]>
  busqueda: string
  soloVerificados: boolean
  seleccion: string | null
  /** Edificio y nivel de la planta 2D. */
  planta: { edificio: string | null; nivel: string | null }
  tab: Tab
  vista: Vista
  colorBy: ColorBy
  separar: number
  ocultar: boolean
  masKpis: boolean
  /** Stats: jerarquía, gráfica, medida del tamaño y «expandir al siguiente nivel» (todo el nivel 2 a la vez). */
  stats: { dim: StatsDim; grafica: StatsGrafica; medida: StatsMedida; expandir: boolean }
  calculadora: boolean
  fuentes: boolean

  cargarArchivo: (file: File) => Promise<void>
  cargarEntrada: () => Promise<void>
  setParams: (fn: (p: Params) => void) => void
  resetParams: () => void
  toggleFiltro: (k: FiltroKey, v: string) => void
  setFiltro: (k: FiltroKey, v: string[]) => void
  /** Enfoca un edificio (filtro de un solo edificio) o regresa al conjunto (null). */
  enfocar: (edificio: string | null) => void
  /** Aísla esos edificios (Shift + clic, ver multiEdificio.ts): con uno solo es como enfocar; sin ninguno, el conjunto. */
  aislar: (edificios: string[]) => void
  limpiarFiltros: () => void
  set: (s: Partial<State>) => void
}

export const useApp = create<State>((set, get) => {
  /** Lee un archivo y rearma el dataset. */
  async function cargar(f: Fuente, nombre: string, bytes: () => Promise<ArrayBuffer>): Promise<boolean> {
    set((s) => ({ cargas: { ...s.cargas, [f]: { fuente: f, estado: 'cargando', nombre } } }))
    try {
      const parte = await leerParte(f, nombre, await bytes())
      const partes = { ...get().partes, ...parte }
      set((s) => ({ partes, data: dataset(partes), cargas: { ...s.cargas, [f]: { fuente: f, estado: 'ok', nombre } } }))
      return true
    } catch (e) {
      set((s) => ({ cargas: { ...s.cargas, [f]: { fuente: f, estado: 'error', nombre, mensaje: e instanceof Error ? e.message : String(e) } } }))
      return false
    }
  }

  const v = vistaGuardada<State>()
  return {
    partes: {},
    data: null,
    cargas: {},
    params: paramsGuardados(),
    // el nivel antes era «edificio|nivel»: se queda solo el código
    filtros: { ...FILTROS_VACIOS, ...v.filtros, nivel: [...new Set((v.filtros?.nivel ?? []).map((n) => n.split('|').pop()!))] },
    busqueda: '',
    soloVerificados: v.soloVerificados ?? false,
    seleccion: null,
    planta: v.planta ?? { edificio: null, nivel: null },
    tab: v.tab ?? 'modelo',
    vista: v.vista ?? 'dividida',
    colorBy: v.colorBy ?? 'categoria',
    separar: v.separar ?? 0,
    ocultar: v.ocultar ?? false,
    masKpis: false,
    stats: { dim: 'espacio', grafica: 'treemap', medida: 'area', expandir: false, ...v.stats },
    calculadora: false,
    fuentes: false,

    async cargarArchivo(file) {
      const f = fuenteDe(file.name)
      if (!f) return
      const bytes = await file.arrayBuffer()
      // copia antes de leer: el lector puede quedarse con el buffer
      const copia = bytes.slice(0)
      if (await cargar(f, file.name, async () => bytes)) {
        await guardarArchivo(f, { nombre: file.name, bytes: copia })
      }
    },
    async cargarEntrada() {
      // lo que se cargó a mano en este navegador (IndexedDB); el modelo primero: fija el origen local de las bases
      const guardados = await archivosGuardados()
      for (const f of FUENTES) {
        const a = guardados[f]
        if (a) await cargar(f, a.nombre, async () => a.bytes)
      }
      // sin nada guardado, la app arranca vacía: se abre el diálogo de fuentes
      if (!get().data) set({ fuentes: true })
    },
    setParams(fn) {
      const p = cloneParams(get().params)
      fn(p)
      try {
        localStorage.setItem(PARAMS_KEY, JSON.stringify(p))
      } catch {
        /* sin almacenamiento */
      }
      set({ params: p })
    },
    resetParams() {
      try {
        localStorage.removeItem(PARAMS_KEY)
      } catch {
        /* sin almacenamiento */
      }
      set({ params: cloneParams(DEFAULTS) })
    },
    toggleFiltro(k, v) {
      const cur = get().filtros[k]
      set({ filtros: { ...get().filtros, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] } })
    },
    setFiltro(k, v) {
      set({ filtros: { ...get().filtros, [k]: v } })
    },
    enfocar(e) {
      const { filtros: f, planta } = get()
      const mismo = e === planta.edificio
      set({
        // otro edificio tiene otros niveles: el filtro de nivel se limpia
        filtros: { ...f, edificio: e ? [e] : [], nivel: mismo ? f.nivel : [] },
        planta: { edificio: e, nivel: mismo ? planta.nivel : null },
        // la ficha de un espacio de otro edificio ya no tiene sentido
        ...(e && !mismo ? { seleccion: null } : {}),
      })
    },
    aislar(ed) {
      if (ed.length <= 1) return get().enfocar(ed[0] ?? null)
      set({ filtros: { ...get().filtros, edificio: ed }, planta: { ...get().planta, edificio: null }, seleccion: null })
    },
    limpiarFiltros() {
      set({ filtros: FILTROS_VACIOS, busqueda: '' })
    },
    set: (s) => set(s),
  }
})

// la vista sigue igual al recargar (donde el navegador deja guardar; ver guardado.ts)
const VISTA_GUARDADA = ['tab', 'vista', 'colorBy', 'soloVerificados', 'filtros', 'planta', 'separar', 'ocultar', 'stats'] as const
useApp.subscribe((s, antes) => {
  if (VISTA_GUARDADA.some((k) => s[k] !== antes[k])) guardarVista(Object.fromEntries(VISTA_GUARDADA.map((k) => [k, s[k]])))
})

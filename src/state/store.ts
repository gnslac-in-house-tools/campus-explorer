// Estado de la app: la carpeta abierta y lo que se leyó de ella, parámetros de la calculadora (que viven en el
// archivo de proyecto), filtros, selección y vista.
import { create } from 'zustand'
import { DEFAULTS, PARAMS_RETIRADOS, cloneParams, type Params } from '../engine/params.ts'
import { dataset, huellaModelo, leerParte, modeloAUsar, type Partes } from '../io/load.ts'
import { clasificar, type Carpeta, type Clasificados } from '../io/carpeta.ts'
import { readBases } from '../io/readDrawing.ts'
import type { ArchivoContexto } from '../io/contexto.ts'
import { ARCHIVO_RECORRIDOS, leerRecorridos3dm, mismoRecorrido } from '../io/recorridos.ts'
import type { ArchivoRecorridos } from '../engine/recorridos.ts'
import { CARGA_DE_ENTRADAS } from '../io/embebido.ts'
import type { ArchivoPlantas } from '../io/plantas.ts'
import type { Dataset, Outline } from '../engine/types.ts'
import { MADRE_MODELO, limpiarRuta, type Entradas, type Proyecto, type RolEntrada } from '../engine/datos/proyecto.ts'
import { ENTRADAS, carpetaConEntradas } from '../io/entradas.ts'
import { resolverEntrada, type EstadoEntrada } from '../io/entradasNavegador.ts'
import { cargarProyecto } from '../io/proyectoArchivo.ts'
import { exportarUserText } from '../io/exportarUserText.ts'
import { leerTabla } from '../engine/datos/tabla.ts'
import { aplicarLigas, ligasDeCaracteristicas } from '../engine/datos/capas.ts'
import { entradasDePersonas, mismasPersonas, personasDelProyecto } from '../engine/datos/personas.ts'
import type { Tabla } from '../engine/datos/tabla.ts'
import { useProyecto } from './proyecto.ts'
import { guardarVista, vistaGuardada } from './guardado.ts'

export type Tab = 'modelo' | 'vicerrectorias' | 'empleados' | 'recorridos' | 'escenarios'
/** personas: las de la capa «Empleados» ubicadas en cada espacio, con el total del nivel en la planta y el 3D. */
export type ColorBy = 'categoria' | 'edificio' | 'vicerrectoria' | 'direccion' | 'grupo' | 'validacion' | 'ppp' | 'personas'
/** dividida: plantas a la izquierda y 3D a la derecha. */
export type Vista = 'dividida' | '3d' | 'planta'
/** nivel: código de nivel (N1, NSO…), el mismo en todos los edificios; tipo: el Nombre del espacio (Oficina individual…). */
/** grupo: personas del grupo en el nivel; grupoEsp y grupoTipo: el grupo de personal del espacio y «grupo|tipo» (Stats por grupo). */
export type FiltroKey = 'edificio' | 'nivel' | 'categoria' | 'tipo' | 'vicerrectoria' | 'direccion' | 'grupo' | 'grupoEsp' | 'grupoTipo' | 'tipologia' | 'reservable' | 'validacion'
/**
 * Jerarquías de los Stats: Categoría › Tipo de espacio, Vicerrectoría › Dirección, Edificio › Nivel, Grupo › Tipo de
 * espacio y, para los colores sin jerarquía propia (Persona : puesto, Personas, Validación), la leyenda del color › Tipo.
 */
export type StatsDim = 'espacio' | 'organizacion' | 'edificio' | 'grupo' | 'leyenda'

/** La jerarquía de los Stats que corresponde a cada «Color» (Dirección: Vicerrectoría › Dirección ya desplegada). */
export const STATS_DE_COLOR: Record<ColorBy, { dim: StatsDim; expandir: boolean }> = {
  categoria: { dim: 'espacio', expandir: false },
  edificio: { dim: 'edificio', expandir: false },
  vicerrectoria: { dim: 'organizacion', expandir: false },
  direccion: { dim: 'organizacion', expandir: true },
  grupo: { dim: 'grupo', expandir: false },
  ppp: { dim: 'leyenda', expandir: false },
  personas: { dim: 'leyenda', expandir: false },
  validacion: { dim: 'leyenda', expandir: false },
}
export type StatsGrafica = 'treemap' | 'donut' | 'barras'
export type StatsMedida = 'area' | 'personas'
/** Nodo elegido en el árbol de la ventana de datos. */
export type NodoDatos = { tipo: 'madre' | 'rama' | 'subrama'; id: string }

export const FILTROS_VACIOS: Record<FiltroKey, string[]> = { edificio: [], nivel: [], categoria: [], tipo: [], vicerrectoria: [], direccion: [], grupo: [], grupoEsp: [], grupoTipo: [], tipologia: [], reservable: [], validacion: [] }

/** El edificio en foco: hay exactamente un edificio en el filtro. Sin foco se ve el conjunto. */
export const edificioFoco = (f: Record<FiltroKey, string[]>): string | null => (f.edificio.length === 1 ? f.edificio[0] : null)

/**
 * Resaltado de la vista previa del asistente de liga (guids): verde ligados, rojo sin fila, gris el resto. En una liga
 * de conteo (`tipo: 'conteo'`) los ligados son los espacios de niveles con filas y no hay rojo.
 */
export interface Resaltado { ligados: Set<string>; sinFila: Set<string>; tipo?: 'id' | 'conteo' }

/** El asistente de liga abierto: para qué sub-rama y, si se revisa, qué liga. */
export interface AsistenteAbierto { subrama: string; liga: string | null }

/**
 * El dataset con las capas aprobadas del proyecto: las de características sobre los espacios (en su orden; gana la
 * posterior) y la de conteo («Empleados») como personas. Sin cambios, el mismo dataset.
 */
export function conCapas(d: Dataset | null, p: Proyecto, tablas: Record<string, Tabla>): Dataset | null {
  if (!d) return null
  const spaces = aplicarLigas(d.spaces, p.ligas, p.capas)
  const people = personasDelProyecto(p, tablas)
  const mismasPersonas = people.length === 0 && (d.people ?? []).length === 0
  if (spaces === d.spaces && mismasPersonas) return d
  return { ...d, spaces, people: mismasPersonas ? d.people : people }
}

/** El proyecto y las tablas con los que se calculan las capas. */
export interface EntradaCapas { p: Proyecto; tablas: Record<string, Tabla> }

const mismasRefs = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Como conCapas, pero a partir del `data` ya calculado con `antes`: los espacios se recalculan solo si cambian las
 * ligas aprobadas de características y las personas solo si cambia algo de lo que dependen (sus ligas, sub-ramas,
 * ramas, madres o tablas). Sin cambios, el mismo `data` (y las mismas listas): así `prepare` no vuelve a correr por
 * editar una receta que no toca las capas.
 */
export function recalcularCapas(data: Dataset | null, d: Dataset | null, antes: EntradaCapas, ahora: EntradaCapas): Dataset | null {
  if (!d) return null
  if (!data) return conCapas(d, ahora.p, ahora.tablas)
  const caracteristicas = (e: EntradaCapas) => ligasDeCaracteristicas(e.p.ligas, e.p.capas)
  const spaces = mismasRefs(caracteristicas(antes), caracteristicas(ahora)) ? data.spaces : aplicarLigas(d.spaces, ahora.p.ligas, ahora.p.capas)
  let people = data.people
  if (!mismasRefs(entradasDePersonas(antes.p, antes.tablas), entradasDePersonas(ahora.p, ahora.tablas))) {
    const nuevas = personasDelProyecto(ahora.p, ahora.tablas)
    if (!mismasPersonas(nuevas, data.people ?? [])) people = nuevas
  }
  if (spaces === data.spaces && people === data.people) return data
  if (spaces === d.spaces && people === d.people) return d
  return { ...d, spaces, people }
}

/** Lectura del modelo y lo demás de la carpeta. */
export interface Carga {
  estado: 'cargando' | 'ok' | 'error'
  mensaje: string
}

/** Lo que eligió (o se eligió solo) al abrir la carpeta. */
export interface Elegidos {
  modelo: string
  /** Planos .dwg/.dxf de bases de edificios (opcionales). */
  bases: string[]
}

export type EstadosEntradas = Record<RolEntrada, EstadoEntrada>
const SIN_ENTRADAS: EstadosEntradas = { modelo: { estado: 'sin-ruta' }, dataset: { estado: 'sin-ruta' }, distancias: { estado: 'sin-ruta' } }

/** Las rutas sin comillas ni espacios, sin las vacías. */
export function rutasLimpias(r: Entradas): Entradas {
  const out: Entradas = {}
  for (const d of ENTRADAS) {
    const v = limpiarRuta(r[d.rol] ?? '')
    if (v) out[d.rol] = v
  }
  return out
}
const mismasRutas = (a: Entradas, b: Entradas) => ENTRADAS.every((d) => (a[d.rol] ?? '') === (b[d.rol] ?? ''))

/** El estado de un casillero sin clic: en desarrollo, Vite lee la ruta; en el navegador, el archivo recordado. */
export async function resolverCasillero(base: Carpeta, rol: RolEntrada, ruta: string): Promise<EstadoEntrada> {
  const r = limpiarRuta(ruta)
  if (!r) return { estado: 'sin-ruta' }
  if (base.abrirRuta) {
    try {
      const archivo = await base.abrirRuta(r)
      return archivo ? { estado: 'ok', archivo } : { estado: 'error', mensaje: 'No se encontró el archivo en esa ruta.' }
    } catch (e) {
      return { estado: 'error', mensaje: mensaje(e) }
    }
  }
  return resolverEntrada(rol, r)
}

interface State {
  /** La carpeta del proyecto tal cual se eligió (sin los archivos de entrada). */
  carpetaBase: Carpeta | null
  /** Rutas de los casilleros mientras se editan (se guardan en el proyecto al continuar). */
  rutas: Entradas
  entradas: EstadosEntradas
  /** Panel de archivos de entrada (casilleros). */
  panelEntradas: boolean
  /** Cuántos .3dm trae la carpeta del proyecto (sin casilleros): sin ninguno, el casillero del modelo es obligatorio. */
  modelosCarpeta: number
  /** La carpeta del proyecto ya trae el archivo de proyecto. */
  hayProyecto: boolean
  partes: Partes
  /** Lo que se leyó de la carpeta, sin capas. */
  dataSinCapas: Dataset | null
  /** `dataSinCapas` con las capas aprobadas (características y personas): lo que leen el tablero, el 3D y la planta. */
  data: Dataset | null
  /** Huella del modelo leído (ver huellaModelo). */
  huellaModelo: string | null
  /** Estado de la lectura del modelo; null antes de abrir una carpeta. */
  carga: Carga | null
  /** Los archivos de la carpeta abierta, por clase. */
  clasificados: Clasificados | null
  /** Error al abrir la carpeta (p. ej. archivo de proyecto dañado). */
  errorCarpeta: string | null
  /** Abriendo una carpeta (antes de leer el modelo). */
  abriendo: boolean
  /** Varios .3dm sin uno guardado en el proyecto: hay que preguntar cuál. */
  preguntaModelo: string[] | null
  /** Diálogo para crear una tabla madre. */
  nuevaMadre: boolean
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
  /**
   * Filtro desde la leyenda: los colores elegidos de un «Color por». Deja solo esos espacios en el modelo y en las
   * cifras, como cualquier otro filtro; solo vale para el «Color por» en que se eligió.
   */
  leyendaFiltro: { colorBy: ColorBy; colores: string[] } | null
  separar: number
  ocultar: boolean
  masKpis: boolean
  /** Stats: jerarquía, gráfica, medida del tamaño y «expandir al siguiente nivel» (todo el nivel 2 a la vez). */
  stats: { dim: StatsDim; grafica: StatsGrafica; medida: StatsMedida; expandir: boolean }
  calculadora: boolean
  /** Ventana emergente de filtros (botón «Filtros» de la barra superior). */
  filtrosAbiertos: boolean
  /** Panel «Carpeta» (nombre, archivos usados, guardado, cambiar carpeta). */
  panelCarpeta: boolean
  /** Ventana de datos (pantalla completa). */
  datos: boolean
  nodoDatos: NodoDatos | null
  /** Asistente de liga abierto (o null). */
  asistente: AsistenteAbierto | null
  /** Vista previa del asistente en el 3D y la planta (o null: colores normales). */
  resaltado: Resaltado | null

  /**
   * Abre una carpeta: el archivo de proyecto y sus archivos de entrada (si falta alguno, abre el panel de casilleros y
   * espera), qué modelo usar, la tabla madre si falta, y lee el modelo.
   */
  usarCarpeta: (c: Carpeta) => Promise<void>
  /** «Continuar» del panel de casilleros: guarda las rutas en el proyecto y abre la carpeta con los conectados. */
  continuarEntradas: () => Promise<void>
  /** Respuesta a «¿qué modelo?» cuando hay varios. */
  elegirModelo: (archivo: string) => Promise<void>
  /** Lee el .3dm, plantas.json, contexto.json y las bases, y arma `data`. */
  cargarDesdeCarpeta: (c: Carpeta, elegidos: Elegidos) => Promise<void>
  setParams: (fn: (p: Params) => void) => void
  resetParams: () => void
  toggleFiltro: (k: FiltroKey, v: string) => void
  setFiltro: (k: FiltroKey, v: string[]) => void
  /** Enfoca un edificio (filtro de un solo edificio) o regresa al conjunto (null). */
  enfocar: (edificio: string | null) => void
  /** Aísla esos edificios (Shift + clic, ver multiEdificio.ts): con uno solo es como enfocar; sin ninguno, el conjunto. */
  aislar: (edificios: string[]) => void
  limpiarFiltros: () => void
  /** Esc sin nada abierto ni elegido: de regreso a todo el campus (sin filtros, búsqueda ni edificio en la planta). */
  alInicio: () => void
  set: (s: Partial<State>) => void
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Cambios de parámetros a menos de esto del anterior se juntan en un paso de deshacer. */
const JUNTAR_MS = 1000
let ultimoParametro = 0

/** Cada carpeta (o modelo) que se abre invalida las lecturas en curso de la anterior. */
let generacion = 0

async function leerJson<T>(c: Carpeta, nombre: string): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await c.leer(nombre))) as T
}

/**
 * Los parámetros del proyecto completados con los por defecto (un archivo viejo puede no traer todos). Las llaves
 * retiradas de un archivo viejo se ignoran.
 */
function paramsDe(p: Params | null): Params {
  if (!p) return cloneParams(DEFAULTS)
  const out: Params = { ...cloneParams(DEFAULTS), ...p }
  for (const k of PARAMS_RETIRADOS) delete (out as unknown as Record<string, unknown>)[k]
  return out
}

export const useApp = create<State>((set, get) => {
  /** Después de saber qué modelo usar: la madre si falta y la lectura del modelo. */
  async function continuar(c: Carpeta, cl: Clasificados, modelo: string | null) {
    const p = useProyecto.getState().h.presente
    if (!p.madres.length && cl.excels.length) set({ nuevaMadre: true })
    if (!modelo) {
      set({ carga: { estado: 'error', mensaje: 'La carpeta no tiene un modelo (.3dm).' } })
      return
    }
    await get().cargarDesdeCarpeta(c, { modelo, bases: cl.bases })
  }

  /** La carpeta del proyecto con los archivos de entrada conectados: el proyecto, qué modelo y la lectura. */
  async function abrirCompuesta(base: Carpeta, gen: number) {
    const { entradas, rutas } = get()
    const externos = ENTRADAS.flatMap((d) => {
      const e = entradas[d.rol]
      return d.enCarpeta && e.estado === 'ok' ? [e.archivo] : []
    })
    const c = carpetaConEntradas(base, externos)
    // lanza si el archivo de proyecto está dañado: no se toca, solo se avisa
    await useProyecto.getState().abrir(c)
    const cl = clasificar((await c.listar()).map((a) => a.nombre))
    if (gen !== generacion) return
    // las rutas nuevas o editadas van al proyecto (es un cambio real: se guarda y se puede deshacer)
    const pr = useProyecto.getState()
    const limpias = rutasLimpias(rutas)
    if (!mismasRutas(limpias, pr.h.presente.entradas ?? {})) pr.cambiar((p) => ({ ...p, entradas: limpias }), 'Archivos de entrada')
    set({
      abriendo: false,
      panelEntradas: false,
      clasificados: cl,
      partes: {},
      dataSinCapas: null,
      data: null,
      huellaModelo: null,
      asistente: null,
      resaltado: null,
      carga: null,
      preguntaModelo: null,
      nuevaMadre: false,
      nodoDatos: null,
      seleccion: null,
    })
    // el modelo del casillero manda; si no hay, el que guardó el proyecto o el único de la carpeta
    const delCasillero = entradas.modelo.estado === 'ok' ? entradas.modelo.archivo.nombre : null
    const guardado = delCasillero ?? useProyecto.getState().h.presente.modelo?.archivo ?? null
    const modelo = modeloAUsar(cl.modelos, guardado)
    if (!modelo && cl.modelos.length > 1) {
      set({ preguntaModelo: cl.modelos })
      return
    }
    await continuar(c, cl, modelo)
  }

  const v = vistaGuardada<State>()
  return {
    carpetaBase: null,
    rutas: {},
    entradas: SIN_ENTRADAS,
    panelEntradas: false,
    modelosCarpeta: 0,
    hayProyecto: false,
    partes: {},
    dataSinCapas: null,
    data: null,
    huellaModelo: null,
    carga: null,
    clasificados: null,
    errorCarpeta: null,
    abriendo: false,
    preguntaModelo: null,
    nuevaMadre: false,
    params: cloneParams(DEFAULTS),
    // el nivel antes era «edificio|nivel»: se queda solo el código
    filtros: { ...FILTROS_VACIOS, ...v.filtros, nivel: [...new Set((v.filtros?.nivel ?? []).map((n) => n.split('|').pop()!))] },
    busqueda: '',
    soloVerificados: v.soloVerificados ?? false,
    seleccion: null,
    planta: v.planta ?? { edificio: null, nivel: null },
    tab: v.tab ?? 'modelo',
    // siempre abre en 3D (no se recupera la vista de la última vez); «Superior» es ahora la cara «Planta» del cubito
    vista: '3d',
    colorBy: v.colorBy ?? 'categoria',
    leyendaFiltro: null,
    separar: v.separar ?? 0,
    ocultar: v.ocultar ?? false,
    masKpis: false,
    stats: { dim: 'espacio', grafica: 'treemap', medida: 'area', expandir: false, ...v.stats },
    calculadora: false,
    filtrosAbiertos: false,
    panelCarpeta: false,
    datos: false,
    nodoDatos: null,
    asistente: null,
    resaltado: null,

    async usarCarpeta(c) {
      const gen = ++generacion
      set({ abriendo: true, errorCarpeta: null, panelEntradas: false })
      try {
        // lanza si el archivo de proyecto está dañado: no se toca, solo se avisa
        const cargado = await cargarProyecto(c)
        const rutas = cargado?.proyecto.entradas ?? {}
        const estados = { ...SIN_ENTRADAS }
        for (const d of ENTRADAS) estados[d.rol] = await resolverCasillero(c, d.rol, rutas[d.rol] ?? '')
        const modelosPropios = clasificar((await c.listar()).map((a) => a.nombre)).modelos
        if (gen !== generacion) return
        set({ carpetaBase: c, rutas, entradas: estados, modelosCarpeta: modelosPropios.length, hayProyecto: cargado !== null })
        // falta un archivo que el resto de la app lee, o no hay ningún modelo: los casilleros primero
        const pendiente = ENTRADAS.some((d) => d.enCarpeta && rutas[d.rol] && estados[d.rol].estado !== 'ok')
        if (pendiente || (estados.modelo.estado !== 'ok' && !modelosPropios.length)) {
          set({ abriendo: false, panelEntradas: true })
          return
        }
        await abrirCompuesta(c, gen)
      } catch (e) {
        if (gen === generacion) set({ abriendo: false, errorCarpeta: mensaje(e) })
      }
    },

    async continuarEntradas() {
      const base = get().carpetaBase
      if (!base) return
      const gen = ++generacion
      set({ abriendo: true, errorCarpeta: null })
      try {
        await abrirCompuesta(base, gen)
      } catch (e) {
        if (gen === generacion) set({ abriendo: false, panelEntradas: false, errorCarpeta: mensaje(e) })
      }
    },

    async elegirModelo(archivo) {
      const c = useProyecto.getState().carpeta
      const cl = get().clasificados
      set({ preguntaModelo: null })
      if (c && cl) await continuar(c, cl, archivo)
    },

    async cargarDesdeCarpeta(c, elegidos) {
      const gen = ++generacion
      set({ carga: { estado: 'cargando', mensaje: `Leyendo ${elegidos.modelo}…` }, partes: {}, dataSinCapas: null, data: null, huellaModelo: null })
      try {
        // plantas.json y contexto.json como los clasifica `clasificar` (sin distinguir mayúsculas)
        const cl = clasificar((await c.listar()).map((a) => a.nombre))
        const modelo =
          c.modeloLeido?.(elegidos.modelo) ?? (await leerParte('modelo', elegidos.modelo, await c.leer(elegidos.modelo))).modelo!
        const avisos = [...modelo.avisos]
        // las bases, plantas y contexto son opcionales: si uno falla se avisa y se sigue
        const outlines: Outline[] = []
        for (const b of elegidos.bases) {
          try {
            outlines.push(...(await readBases(b, await c.leer(b))))
          } catch (e) {
            avisos.push(`${b}: ${mensaje(e)}`)
          }
        }
        let plantas: ArchivoPlantas | undefined
        let contexto: ArchivoContexto | undefined
        if (cl.plantas) {
          try {
            plantas = await leerJson<ArchivoPlantas>(c, cl.plantas)
          } catch (e) {
            avisos.push(`${cl.plantas}: ${mensaje(e)}`)
          }
        }
        if (cl.contexto) {
          try {
            contexto = await leerJson<ArchivoContexto>(c, cl.contexto)
          } catch (e) {
            avisos.push(`${cl.contexto}: ${mensaje(e)}`)
          }
        }
        // recorridos: en desarrollo, del modelo de distancias conectado (y se actualiza recorridos.json en la carpeta, que
        // es lo que viaja en el HTML); si no, de recorridos.json
        let recorridos: ArchivoRecorridos | undefined
        if (cl.recorridos) {
          try {
            recorridos = await leerJson<ArchivoRecorridos>(c, cl.recorridos)
          } catch (e) {
            avisos.push(`${cl.recorridos}: ${mensaje(e)}`)
          }
        }
        const distancias = get().entradas.distancias
        if (CARGA_DE_ENTRADAS && distancias.estado === 'ok') {
          try {
            const a = distancias.archivo
            const igual = recorridos?.archivo === a.nombre && recorridos.origen?.tamano === a.tamano && recorridos.origen?.fecha === a.fecha
            if (!igual) {
              if (gen === generacion) set({ carga: { estado: 'cargando', mensaje: `Leyendo ${a.nombre}…` } })
              const r = await leerRecorridos3dm(await a.leer(), a.nombre)
              r.archivo.origen = { tamano: a.tamano, fecha: a.fecha }
              avisos.push(...r.avisos)
              if (c.escribible && !mismoRecorrido(r.archivo, recorridos)) await c.escribir(ARCHIVO_RECORRIDOS, JSON.stringify(r.archivo))
              recorridos = r.archivo
            }
          } catch (e) {
            avisos.push(`${distancias.archivo.nombre}: ${mensaje(e)}`)
          }
        }
        // el área útil sale siempre del modelo (capa «Área útil»)
        const areaUtil: Partes['areaUtil'] = modelo.areaUtil?.length
          ? { nombre: `${elegidos.modelo}, capa «Área útil»`, filas: modelo.areaUtil }
          : undefined
        if (gen !== generacion) return
        // las madres que salen del User Text del modelo (sin archivo): su tabla se arma con el modelo recién leído
        const internas = useProyecto.getState().h.presente.madres.filter((m) => m.archivo === MADRE_MODELO)
        if (internas.length) {
          const bytes = exportarUserText(modelo.spaces)
          for (const m of internas) {
            try {
              useProyecto.getState().cargarTabla(m.id, leerTabla(bytes, 'Espacios', m.filaEncabezados))
            } catch (e) {
              avisos.push(`Tabla madre «${m.hoja}» del modelo: ${mensaje(e)}`)
            }
          }
        }
        const partes: Partes = {
          modelo: { ...modelo, avisos },
          bases: elegidos.bases.length ? { nombre: elegidos.bases.join(', '), outlines } : undefined,
          plantas,
          contexto,
          recorridos,
          areaUtil,
        }
        const huella = huellaModelo(modelo.spaces)
        const base = dataset(partes)
        set({
          partes,
          dataSinCapas: base,
          data: conCapas(base, useProyecto.getState().h.presente, useProyecto.getState().tablas),
          huellaModelo: huella,
          carga: { estado: 'ok', mensaje: elegidos.modelo },
        })
        const pr = useProyecto.getState()
        const m = pr.h.presente.modelo
        // se anota sin guardar ni paso de deshacer: abrir una carpeta no escribe el archivo de proyecto
        if (pr.carpeta === c && (!m || m.archivo !== elegidos.modelo || m.huella !== huella)) {
          pr.anotarModelo({ archivo: elegidos.modelo, huella })
        }
      } catch (e) {
        if (gen === generacion) set({ carga: { estado: 'error', mensaje: `${elegidos.modelo}: ${mensaje(e)}` } })
      }
    },

    setParams(fn) {
      const p = cloneParams(get().params)
      fn(p)
      // el proyecto es la fuente: la suscripción de abajo trae `params` de vuelta (y así también deshacer).
      // Cambios seguidos (teclear un número) cuentan como un solo paso de deshacer.
      const ahora = Date.now()
      const h = useProyecto.getState().h
      const juntar = ahora - ultimoParametro < JUNTAR_MS && h.pasado[h.pasado.length - 1]?.etiqueta === 'Parámetros' && !h.futuro.length
      ultimoParametro = ahora
      useProyecto.getState().cambiar((x) => ({ ...x, parametros: p }), 'Parámetros')
      if (juntar) useProyecto.setState((s) => ({ h: { ...s.h, pasado: s.h.pasado.slice(0, -1) } }))
    },
    resetParams() {
      useProyecto.getState().cambiar((x) => ({ ...x, parametros: null }), 'Restablecer parámetros')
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
      set({ filtros: FILTROS_VACIOS, busqueda: '', leyendaFiltro: null })
    },
    alInicio() {
      set({ filtros: FILTROS_VACIOS, busqueda: '', leyendaFiltro: null, planta: { edificio: null, nivel: null } })
    },
    // cambiar de «Color» lleva las Stats a su jerarquía (ver STATS_DE_COLOR)
    set: (s) => set((prev) => (s.colorBy && s.colorBy !== prev.colorBy ? { ...s, stats: { ...(s.stats ?? prev.stats), ...STATS_DE_COLOR[s.colorBy] } } : s)),
  }
})

// los parámetros y las capas siguen al proyecto: al abrir, al cambiar, al deshacer y al recargar la versión de otra
// persona. Las personas leen además las tablas (tipo de uso, vicerrectoría y dirección de cada fila).
useProyecto.subscribe((s, antes) => {
  const p = s.h.presente.parametros
  if (p !== antes.h.presente.parametros) useApp.setState({ params: paramsDe(p) })
  const a = s.h.presente
  const b = antes.h.presente
  if (a.ligas !== b.ligas || a.capas !== b.capas || a.subramas !== b.subramas || a.ramas !== b.ramas || a.madres !== b.madres || s.tablas !== antes.tablas) {
    const x = useApp.getState()
    const data = recalcularCapas(x.data, x.dataSinCapas, { p: b, tablas: antes.tablas }, { p: a, tablas: s.tablas })
    if (data !== x.data) useApp.setState({ data })
  }
})

// la vista sigue igual al recargar (donde el navegador deja guardar; ver guardado.ts)
const VISTA_GUARDADA = ['tab', 'colorBy', 'soloVerificados', 'filtros', 'planta', 'separar', 'ocultar', 'stats'] as const
useApp.subscribe((s, antes) => {
  if (VISTA_GUARDADA.some((k) => s[k] !== antes[k])) guardarVista(Object.fromEntries(VISTA_GUARDADA.map((k) => [k, s[k]])))
})

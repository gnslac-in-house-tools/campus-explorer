// Parámetros de la calculadora: todas las reglas y supuestos que mueven los KPIs.
// Los valores por defecto son genéricos: no traen reglas, correcciones ni tipologías de ningún campus.
import type { ReglaPuesto } from './types.ts'

export interface Referencia {
  nombre: string
  valor: number
}

export interface Correccion {
  id: string
  campos: Partial<Record<'Nombre' | 'Categoría' | 'Número de asientos' | 'Vicerrectoría' | 'Dirección' | 'CD Directivo' | 'Reservable', string>>
  tipologia?: string
  nota: string
  activa: boolean
}

export interface Params {
  /** Puestos por Nombre de espacio. Un Nombre que no está aquí da 0 puestos. */
  reglaPuesto: Record<string, ReglaPuesto>
  /** Nombres cuya capacidad (asientos) cuenta como asientos de colaboración o sociales. */
  capacidadNombres: string[]
  /** Subconjuntos para el desglose de colaboración. */
  salas: string[]
  booths: string[]
  touchdown: string[]
  /** Nombres que cuentan como asientos sociales (socialización). */
  comedores: string[]

  /** Categorías que son puesto de trabajo (workspace). */
  catWorkspace: string[]
  catColaboracion: string[]
  catSocial: string[]
  /** Categorías cuya área entra en la densidad total (reunión: workspace + colaboración + socialización). */
  catDensidadTotal: string[]
  /** Categorías que no suman al área programada ni a puestos. */
  catExcluidas: string[]
  /** IDs de zonas contenedoras: ni área ni asientos. */
  zonasContenedoras: string[]

  /** Valores de Alcance de la base que cuentan como personas (criterio: personas con espacio identificado). */
  alcanceIncluido: string[]
  /** Si una persona sin GUID válido se liga por ID de espacio + edificio (cuando el modelo se regeneró y los GUID cambiaron). */
  ligarPorId: boolean
  /** Espacios de varios equipos: completo en cada equipo, o repartido en partes iguales. */
  compartidos: 'completo' | 'repartido'

  /** Persona : puesto. Holgura desde 1 : holgura; presión por debajo de 1 : presion. */
  holgura: number
  presion: number

  /** Referencias (benchmarks). */
  refDensidad: Referencia[]
  refColaboracion: Referencia[]
  refSocial: Referencia[]
  refAsignacion: Referencia[]

  /** Regla de salas: salas sin dueño (Vicerrectoría/Dirección Por validar) heredan las unidades de su edificio y nivel. */
  salasLlenar: boolean
  salasLlenarNombres: string[]

  tipologia: Record<string, string>
  correcciones: Correccion[]
}

export const CATEGORIAS = [
  'Trabajo individual',
  'Atención',
  'Colaboración',
  'Social',
  'Bienestar',
  'Especializado',
  'Soporte',
  'Por validar',
  'Fuera de análisis',
] as const

const P1 = ['Oficina individual', 'Caseta', 'Consultorio', 'Enfermería']
const PA = ['Oficina doble', 'Oficina múltiple', 'Espacio abierto', 'Secretarial']
const PM = ['Módulo de atención', 'Recepción', 'Ventanilla']

export const DEFAULTS: Params = {
  reglaPuesto: {
    ...Object.fromEntries(P1.map((n) => [n, 'uno' as const])),
    ...Object.fromEntries(PA.map((n) => [n, 'asientos' as const])),
    ...Object.fromEntries(PM.map((n) => [n, 'asientosMin1' as const])),
  },
  capacidadNombres: [
    'Sala de juntas',
    'Sala de usos múltiples',
    'Booth',
    'Entrevistas',
    'Espacio polivalente',
    'Touchdown',
    'Comedor',
    'ChecLab',
    'Electroencefalograma',
    'Cabina producción',
  ],
  salas: ['Sala de juntas', 'Sala de usos múltiples', 'Entrevistas', 'Espacio polivalente'],
  booths: ['Booth'],
  touchdown: ['Touchdown'],
  comedores: ['Comedor'],

  catWorkspace: ['Trabajo individual', 'Atención'],
  catColaboracion: ['Colaboración'],
  catSocial: ['Social'],
  catDensidadTotal: ['Trabajo individual', 'Atención', 'Colaboración', 'Social'],
  catExcluidas: ['Fuera de análisis'],
  zonasContenedoras: [],

  alcanceIncluido: ['En alcance'],
  ligarPorId: true,
  compartidos: 'completo',

  holgura: 1.25,
  presion: 1.0,

  refDensidad: [
    { nombre: 'MIT', valor: 17 },
    { nombre: 'Wake Forest', valor: 27 },
  ],
  refColaboracion: [
    { nombre: 'Ibero', valor: 1.0 },
    { nombre: 'Harvard', valor: 1.5 },
    { nombre: 'Wake Forest', valor: 1.6 },
  ],
  refSocial: [{ nombre: 'GWS 2024', valor: 23 }],
  refAsignacion: [{ nombre: 'Brown', valor: 46 }],

  salasLlenar: true,
  salasLlenarNombres: ['Sala de juntas', 'Booth', 'Entrevistas', 'Sala de usos múltiples'],

  tipologia: {},
  correcciones: [],
}

/** Orden y etiqueta de los niveles por edificio (abajo → arriba). Vacío: todos los niveles usan el orden genérico N1, N2, N3… */
export const NIVELES: Record<string, [string, string][]> = {}

/** Orden global de los códigos de nivel (columnas de Edificio × nivel), de abajo hacia arriba. */
export const ORDEN_NIVELES = ['NC', 'NB', 'NSO', 'NA', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8']
/** Etiquetas de los códigos de nivel que no se muestran tal cual. El resto (N1, N2…) se muestra con su código. */
export const ETIQUETA_NIVEL: Record<string, string> = { NC: 'Nivel −2', NB: 'Nivel −1', NSO: 'Sótano', NA: 'Planta baja' }
export const ordenNivel = (n: string) => {
  const i = ORDEN_NIVELES.indexOf(n)
  return i < 0 ? 99 : i
}

/** Orden natural de los edificios en tablas y filtros: 2 < 10 < A. */
export const ordenEdificios = (a: string, b: string): number => a.localeCompare(b, 'es', { numeric: true })

/** Copia profunda de los parámetros (para editarlos sin tocar los por defecto). */
export const cloneParams = (p: Params): Params => JSON.parse(JSON.stringify(p)) as Params

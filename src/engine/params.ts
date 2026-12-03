// Parámetros de la calculadora: todas las reglas y supuestos que mueven los KPIs.
// Los valores por defecto son las decisiones registradas en docs/Discovery_y_decisiones.md (traspaso de Monserrat)
// y las de la reunión del 2026-12-02 (dos densidades, criterio de personas con espacio identificado).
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
  /** IDs de zonas contenedoras: ni área ni asientos (ES-A17). */
  zonasContenedoras: string[]

  /** Valores de Alcance de la base que cuentan como personas (criterio: personas con espacio identificado). */
  alcanceIncluido: string[]
  /** Si una persona sin GUID válido se liga por ID de espacio + edificio (el Edificio 11 tiene GUID nuevos en el .3dm). */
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
  zonasContenedoras: ['ES-A17'],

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

  tipologia: {
    A: 'Administrativo',
    '11': 'Administrativo',
    B: 'Administrativo',
    '8': 'Administrativo',
    Residencias: 'Administrativo',
    '2': 'Administrativo',
    '3': 'Administrativo',
    '4': 'Administrativo',
    '5': 'Base académica',
    '6': 'Base académica',
    '9': 'Mixto',
    C: 'Mixto',
  },
  correcciones: [
    { id: 'CR-225', campos: { Categoría: 'Trabajo individual', Nombre: 'Oficina individual', Reservable: 'No' }, nota: 'Es oficina (antes «Fuera de análisis»)', activa: true },
    { id: 'ES-A07', campos: { 'Número de asientos': '16' }, nota: '16 asientos (antes «Por validar»)', activa: true },
    { id: '4-202', campos: { 'Número de asientos': '22' }, nota: '22 asientos', activa: true },
    {
      id: 'R-201',
      campos: { Vicerrectoría: 'VIAC, VICSA', Dirección: 'Compartido', 'CD Directivo': 'Profesor de planta' },
      tipologia: 'Base académica',
      nota: 'Espacio flotante para profesores, para todas las direcciones',
      activa: true,
    },
  ],
}

/** Orden y etiqueta de los niveles por edificio (abajo → arriba). El resto: N1, N2, N3… */
export const NIVELES: Record<string, [string, string][]> = {
  '11': [['NSO', 'Sótano'], ['N1', 'N1'], ['N2', 'N2'], ['N3', 'N3'], ['N4', 'N4'], ['N5', 'N5']],
  A: [['NC', 'Nivel −2'], ['NB', 'Nivel −1'], ['NA', 'Planta baja'], ['N1', 'N1'], ['N2', 'N2'], ['N3', 'N3']],
  '8': [['NSO', 'Sótano'], ['N1', 'N1'], ['N2', 'N2'], ['N3', 'N3']],
}

/** Orden global de los códigos de nivel (columnas de Edificio × nivel), de abajo hacia arriba. */
export const ORDEN_NIVELES = ['NC', 'NB', 'NSO', 'NA', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8']
export const ordenNivel = (n: string) => {
  const i = ORDEN_NIVELES.indexOf(n)
  return i < 0 ? 99 : i
}

/** Orden de los edificios en tablas y filtros (claves anónimas: ver EDIFICIO_ALIAS). */
export const ORDEN_EDIFICIOS = ['2', '3', '4', '5', '6', '8', '9', '11', 'A', 'B', 'C', 'Residencias']

/**
 * Anonimización: en esta versión pública los datos ya vienen con las claves anónimas; la tabla traduce lo que quede de
 * los nombres originales al leer el modelo y la base de colaboradores, así que ninguna vista ni cálculo los ve. Los números coinciden con la carpeta de plantas (Edificio 8, Edificio 11);
 * los edificios sin número toman una letra. «A» se muestra como «Edificio A» (ver nombreEdificio).
 */
export const EDIFICIO_ALIAS: Record<string, string> = {
  'Sin Edificio (Residencias)': 'Residencias',
}

/** Copia profunda de los parámetros (para editarlos sin tocar los por defecto). */
export const cloneParams = (p: Params): Params => JSON.parse(JSON.stringify(p)) as Params

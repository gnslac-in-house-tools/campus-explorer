// Tipos del motor. El motor es puro: JSON entra, JSON sale. Sin React, sin DOM, sin store.
import type { Planta } from '../io/plantas.ts'
import type { Contexto } from '../io/contexto.ts'

/** Un espacio tal como sale del .3dm: geometría (huella en planta) + User Text, sin reglas aplicadas. */
export interface RawSpace {
  guid: string
  /** Capa de Rhino, p. ej. "11::N2". */
  layer: string
  /** User Text del objeto (ID, Nombre, Categoría, Número de asientos, Vicerrectoría, Dirección, …). */
  attrs: Record<string, string>
  /** Triángulos de la huella (caras inferiores horizontales) en coordenadas locales: [x0,y0,x1,y1,x2,y2,…]. */
  tris: number[]
  /** Contorno(s) de la huella: aristas que pertenecen a un solo triángulo, en coords locales [x0,y0,x1,y1,…] por arista. */
  edges: number[]
  /** Área de la huella (m²): Σ caras inferiores. Es la que usa el dashboard. */
  area: number
  /** Área de TODAS las caras de la malla (m²): solo para la validación de áreas de la reunión. */
  areaCaras: number
  z0: number
  h: number
  /** Sin malla de render en el .3dm o huella vacía. */
  sinGeometria: boolean
}

/** Una persona de la base de colaboradores (anonimizada). */
export interface RawPerson {
  persona: string
  grupo: string
  cdDirectivo: string
  vicerrectoria: string
  direccion: string
  departamento: string
  edificio: string
  nivel: string
  tipoEspacioBase: string
  tipoUso: string
  alcance: string
  motivoAlcance: string
  idEspacio: string
  guid: string
  metodo: string
  confianza: string
  flotante: boolean
  observacion: string
}

/** Polilínea cerrada de la base de un edificio (DWG/DXF), en coordenadas de MUNDO (las del .3dm). */
export interface Outline {
  layer: string
  /** [x0,y0,x1,y1,…] en metros, sin repetir el primer punto. */
  pts: number[]
  z: number
}

export interface Dataset {
  spaces: RawSpace[]
  people: RawPerson[]
  /** Contornos en coordenadas locales (ya trasladados al origen del modelo). */
  outlines: Outline[]
  /** Plantas arquitectónicas (muros, puertas…) por edificio y nivel, en coordenadas locales. */
  plantas: Planta[]
  /** Plano de conjunto simplificado (vialidades, banquetas, edificios vecinos…), en coordenadas locales. */
  contexto?: Contexto | null
  /** Origen local = centro de la caja de las huellas, en coordenadas de mundo. */
  origin: [number, number]
  fuentes: { modelo?: string; bases?: string; colaboradores?: string }
  avisos: string[]
}

export type ReglaPuesto = 'uno' | 'asientos' | 'asientosMin1' | 'cero'

/** Un espacio con las reglas aplicadas (lo que leen las vistas y las métricas). */
export interface Space {
  i: number
  guid: string
  id: string
  edificio: string
  nivel: string
  nivelOrden: number
  nivelEtiqueta: string
  nombre: string
  categoria: string
  asientosTxt: string
  asientos: number | null
  vicerrectoria: string
  direccion: string
  vrT: string[]
  dirT: string[]
  cdDirectivo: string
  reservable: string
  validacion: 'Completo' | 'Por validar'
  motivos: string[]
  notas: string[]
  tipologia: string
  zona: boolean
  /** Suma al área programada (no es zona contenedora ni categoría excluida). */
  cuentaArea: boolean
  area: number
  areaCaras: number
  z0: number
  h: number
  /** Rango del nivel dentro de su edificio (0 = el más bajo), para separar niveles. */
  rank: number
  puestos: number
  puestosPorValidar: boolean
  /** Capacidad (asientos) de espacios de colaboración / social; null si no aplica. */
  capacidad: number | null
  tris: number[]
  edges: number[]
  /** Personas del cuarto (sin errores de ubicación). */
  nCuarto: number
  /** Personas del cuarto con confianza Alta/Media. */
  nAM: number
  gente: Person[]
  texto: string
}

export interface Person extends RawPerson {
  sp: Space | null
  /** Cómo se ligó a su espacio: por GUID o por ID de espacio + edificio. */
  liga: 'guid' | 'id' | null
  errorUbicacion: boolean
  enAlcance: boolean
}

export interface Building {
  nombre: string
  outline: Outline | null
  /** Cota de la base y del tope de la envolvente: del más bajo al más alto de sus espacios. */
  z0: number
  z1: number
  espacios: number
}

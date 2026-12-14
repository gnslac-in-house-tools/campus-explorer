// Tipos del motor. El motor es puro: JSON entra, JSON sale. Sin React, sin DOM, sin store.
import type { FilaAreaUtil } from './areaUtil.ts'
import type { Planta } from '../io/plantas.ts'
import type { Contexto } from '../io/contexto.ts'
import type { ArchivoRecorridos } from './recorridos.ts'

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

/**
 * Una persona de la capa «Empleados» (una fila de conteo con nivel): de qué edificio y nivel es y, si se sabe, en
 * qué espacios está (granular). Sale del resultado aprobado de la liga de conteo (engine/datos/personas.ts).
 */
export interface RawPerson {
  /** Llave de fila del Excel. */
  llave: string
  /** Nombre de la sub-rama de la fila (si está en varias, la primera según el orden del proyecto). */
  grupo: string
  edificio: string
  nivel: string
  /**
   * Clave cruda del nivel en el resultado (valores de las llaves de la liga en su orden, unidos con '|'), solo de
   * referencia. El cruce con los espacios usa `edificio|nivel` (ver nivelDePersona en prepare.ts).
   */
  nivelClave: string
  flotante: boolean
  tipoUso: string
  vicerrectoria: string
  direccion: string
  /** guids de los espacios granulares (vacío: solo se sabe el nivel). */
  espacios: string[]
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
  /** Puntos y red peatonal de la pestaña «Recorridos», en coordenadas locales. */
  recorridos?: ArchivoRecorridos | null
  /** Origen local = centro de la caja de las huellas, en coordenadas de mundo. */
  origin: [number, number]
  fuentes: { modelo?: string; bases?: string }
  avisos: string[]
  /** Área útil por edificio y nivel (capa «Área útil» del modelo, ver engine/areaUtil.ts); sin ella, null o ausente. */
  areaUtil?: { fuente: string; filas: FilaAreaUtil[] } | null
}

export type ReglaPuesto = 'uno' | 'asientos' | 'asientosMin1' | 'cero'

/** Un espacio con las reglas aplicadas (lo que leen las vistas y las métricas). */
export interface Space {
  i: number
  guid: string
  id: string
  /** Edificio en la vista y en las métricas (con los unidos ya juntos, ver Params.edificiosUnidos). */
  edificio: string
  /** Edificio tal como lo trae el modelo (antes de unir): con este se ligan las personas por edificio y nivel. */
  edificioModelo: string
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
  /** Grupo de personal del espacio por su CD Directivo (ver grupoDeEspacio): el de «Color: Grupo» y las Stats por grupo. */
  grupoPersonal: string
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
  /** Clave de su nivel para la capa «Empleados»: «edificio|nivel» (el código crudo del nivel, no la etiqueta). */
  nivelClave: string
  /** Grupos (sub-ramas) con personas en su nivel: el filtro «grupo» deja los espacios de esos niveles. */
  gruposNivel: string[]
  /** Personas ubicadas en el espacio (granulares). */
  nCuarto: number
  /** Las personas ubicadas en el espacio (granulares). */
  gente: Person[]
  texto: string
}

export interface Person extends RawPerson {
  /** El primer espacio granular que existe en el modelo; null si es flotante o solo se sabe su nivel. */
  sp: Space | null
}

export interface Building {
  nombre: string
  outline: Outline | null
  /** Cota de la base y del tope de la envolvente: del más bajo al más alto de sus espacios. */
  z0: number
  z1: number
  espacios: number
}

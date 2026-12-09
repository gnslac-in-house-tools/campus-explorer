// La carpeta de datos del usuario: una abstracción mínima para poder probar sin navegador.
// La implementación real (showDirectoryPicker) vive aparte; aquí solo el contrato y la clasificación.
import { esArchivoAreaUtil } from '../engine/areaUtil.ts'

export interface ArchivoCarpeta {
  nombre: string
  tamano: number
  fecha: number
}

export interface Carpeta {
  nombre: string
  escribible: boolean
  /** Solo el primer nivel, sin subcarpetas. */
  listar(): Promise<ArchivoCarpeta[]>
  leer(nombre: string): Promise<ArrayBuffer>
  /** lastModified del archivo; null si no existe. */
  fecha(nombre: string): Promise<number | null>
  /**
   * Texto (el archivo de proyecto) o bytes (un .xlsx exportado). Lanza ErrorSoloLectura si !escribible o si el sistema
   * no deja escribir (p. ej. una carpeta de red de solo lectura abierta con permiso del navegador). Si la escritura
   * falla a medias, el archivo anterior se queda como estaba.
   */
  escribir(nombre: string, datos: string | ArrayBuffer): Promise<void>
  /**
   * Solo la carpeta de desarrollo: abre un archivo por su ruta completa (en el navegador eso no se puede; ahí los
   * casilleros usan el diálogo de archivos). null si no existe.
   */
  abrirRuta?(ruta: string): Promise<import('./entradas.ts').ArchivoExterno | null>
  /** Solo la carpeta del build de un solo archivo: el .3dm ya leído (sin rhino3dm). null si no lo trae. */
  modeloLeido?(nombre: string): NonNullable<import('./load.ts').Partes['modelo']> | null
}

export const MENSAJE_SOLO_LECTURA = 'La carpeta es de solo lectura'

/** La carpeta no deja escribir: por cómo se abrió o porque el sistema (permisos, red) no lo permite. */
export class ErrorSoloLectura extends Error {
  constructor(mensaje = MENSAJE_SOLO_LECTURA) {
    super(mensaje)
    this.name = 'ErrorSoloLectura'
  }
}

export interface Clasificados {
  modelos: string[]
  excels: string[]
  plantas: string | null
  contexto: string | null
  bases: string[]
  proyecto: string | null
  /** El Excel de área útil por edificio y nivel (por su nombre: ver esArchivoAreaUtil); no es una tabla madre. */
  areaUtil: string | null
}

export const ARCHIVO_PROYECTO = 'campus-explorer.proyecto.json'

/** Clasifica los nombres de archivo por extensión. Ignora los temporales de Excel (~$*.xlsx). */
export function clasificar(nombres: string[]): Clasificados {
  const r: Clasificados = { modelos: [], excels: [], plantas: null, contexto: null, bases: [], proyecto: null, areaUtil: null }
  for (const nombre of nombres) {
    const n = nombre.toLowerCase()
    if (n.startsWith('~$')) continue
    if (n === ARCHIVO_PROYECTO) r.proyecto = nombre
    else if (n === 'plantas.json') r.plantas = nombre
    else if (n === 'contexto.json') r.contexto = nombre
    else if (n.endsWith('.3dm')) r.modelos.push(nombre)
    else if (esArchivoAreaUtil(nombre) && !r.areaUtil) r.areaUtil = nombre
    else if (n.endsWith('.xlsx')) r.excels.push(nombre)
    else if (n.endsWith('.dxf') || n.endsWith('.dwg')) r.bases.push(nombre)
  }
  return r
}

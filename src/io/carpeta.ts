// La carpeta de datos del usuario: una abstracción mínima para poder probar sin navegador.
// La implementación real (showDirectoryPicker) vive aparte; aquí solo el contrato y la clasificación.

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
  /** Texto (el archivo de proyecto) o bytes (un .xlsx exportado). Lanza Error('La carpeta es de solo lectura') si !escribible. */
  escribir(nombre: string, datos: string | ArrayBuffer): Promise<void>
}

export interface Clasificados {
  modelos: string[]
  excels: string[]
  plantas: string | null
  contexto: string | null
  bases: string[]
  proyecto: string | null
}

export const ARCHIVO_PROYECTO = 'campus-explorer.proyecto.json'

/** Clasifica los nombres de archivo por extensión. Ignora los temporales de Excel (~$*.xlsx). */
export function clasificar(nombres: string[]): Clasificados {
  const r: Clasificados = { modelos: [], excels: [], plantas: null, contexto: null, bases: [], proyecto: null }
  for (const nombre of nombres) {
    const n = nombre.toLowerCase()
    if (n.startsWith('~$')) continue
    if (n === ARCHIVO_PROYECTO) r.proyecto = nombre
    else if (n === 'plantas.json') r.plantas = nombre
    else if (n === 'contexto.json') r.contexto = nombre
    else if (n.endsWith('.3dm')) r.modelos.push(nombre)
    else if (n.endsWith('.xlsx')) r.excels.push(nombre)
    else if (n.endsWith('.dxf') || n.endsWith('.dwg')) r.bases.push(nombre)
  }
  return r
}

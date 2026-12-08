// Archivos de entrada que viven fuera de la carpeta del proyecto (casilleros): qué es cada uno y cómo se juntan con
// la carpeta para que el resto de la app los vea como si estuvieran en ella.
import type { ArchivoCarpeta, Carpeta } from './carpeta.ts'
import type { RolEntrada } from '../engine/datos/proyecto.ts'

/** Un archivo ya conectado: un handle del navegador (o, en desarrollo, una ruta que lee Vite). */
export interface ArchivoExterno {
  nombre: string
  tamano: number
  fecha: number
  leer(): Promise<ArrayBuffer>
}

export interface DefEntrada {
  rol: RolEntrada
  titulo: string
  /** Para qué sirve, en una línea. */
  uso: string
  extension: '.3dm' | '.xlsx'
  /** Entra a la carpeta compuesta (lo ven el modelo y las madres). Distancias se guarda aparte para su análisis. */
  enCarpeta: boolean
}

export const ENTRADAS: DefEntrada[] = [
  { rol: 'modelo', titulo: 'Modelo 3D', uso: 'Geometría de los espacios con su User Text (ID, nombre, categoría…).', extension: '.3dm', enCarpeta: true },
  { rol: 'dataset', titulo: 'Dataset de colaboradores', uso: 'El Excel de personas: de aquí salen las madres, ramas y ligas.', extension: '.xlsx', enCarpeta: true },
  {
    rol: 'distancias',
    titulo: 'Distancias y circulación',
    uso: 'Modelo con los recorridos entre edificios y destinos, para el análisis de distancias.',
    extension: '.3dm',
    enCarpeta: false,
  },
]

/**
 * La carpeta del proyecto más los archivos de entrada conectados: se listan y se leen como si estuvieran en ella. Si
 * un archivo de entrada se llama igual que uno de la carpeta, gana el de entrada. Escribir siempre va a la carpeta.
 */
export function carpetaConEntradas(base: Carpeta, externos: ArchivoExterno[]): Carpeta {
  if (!externos.length) return base
  const porNombre = new Map(externos.map((a) => [a.nombre.toLowerCase(), a]))
  const externo = (nombre: string) => porNombre.get(nombre.toLowerCase())
  return {
    nombre: base.nombre,
    escribible: base.escribible,
    async listar(): Promise<ArchivoCarpeta[]> {
      const propios = (await base.listar()).filter((a) => !externo(a.nombre))
      return [...propios, ...externos.map(({ nombre, tamano, fecha }) => ({ nombre, tamano, fecha }))]
    },
    leer: (nombre) => externo(nombre)?.leer() ?? base.leer(nombre),
    async fecha(nombre) {
      const e = externo(nombre)
      return e ? e.fecha : base.fecha(nombre)
    },
    escribir: (nombre, datos) => base.escribir(nombre, datos),
  }
}

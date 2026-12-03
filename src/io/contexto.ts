// Contexto del campus: el plano de conjunto simplificado (edificios vecinos, vialidades, banquetas, áreas verdes y
// límite del predio) que se dibuja bajo las huellas. Lo genera scripts/plantas/contexto.ts; aquí solo se decodifica.
import { segmentos } from './plantas.ts'

export const CAPAS_CONTEXTO = ['edificios', 'vialidad', 'banquetas', 'verde', 'limite'] as const
export type CapaContexto = (typeof CAPAS_CONTEXTO)[number]

/** Lo que guarda _entrada/contexto.json (formato «campus-contexto/1»). */
export interface ArchivoContexto {
  formato: string
  generado?: string
  archivo?: string
  /** esquina del recorte en coordenadas de mundo (m) */
  x0: number
  y0: number
  /** unidades por metro de las coordenadas enteras (10 = decímetros) */
  escala: number
  /** por capa, polilíneas: [k, x1, y1, dx2, dy2, …, dxk, dyk] (como las plantas) */
  capas: Partial<Record<CapaContexto, number[]>>
}

/** Segmentos [x0, y0, x1, y1, …] por capa, en coordenadas locales. */
export type Contexto = Record<CapaContexto, Float32Array>

export const ARCHIVO_CONTEXTO = 'contexto.json'

/** Decodifica el contexto a coordenadas locales (restando el origen del modelo). */
export function contextoLocal(a: ArchivoContexto | undefined, origin: [number, number]): Contexto | null {
  if (!a?.capas || a.formato !== 'campus-contexto/1') return null
  const ox = a.x0 - origin[0], oy = a.y0 - origin[1]
  return Object.fromEntries(CAPAS_CONTEXTO.map((c) => [c, segmentos(a.capas[c], ox, oy, a.escala)])) as Contexto
}

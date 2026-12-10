// Estado de la pestaña «Recorridos»: los resultados (calculados una vez para el panel, el 3D y la planta) y qué base,
// población y destino están elegidos.
import { create } from 'zustand'
import { useApp } from './store.ts'
import { calcularRecorridos, recorridosDe, type ArchivoRecorridos, type ParamsRecorridos, type Poblacion, type ResultadoRecorridos } from '../engine/recorridos.ts'

let ultimo: { a: ArchivoRecorridos; p: ParamsRecorridos | undefined; r: ResultadoRecorridos } | null = null

function resultado(a: ArchivoRecorridos | null | undefined, p: ParamsRecorridos | undefined): ResultadoRecorridos | null {
  if (!a) return null
  if (ultimo && ultimo.a === a && ultimo.p === p) return ultimo.r
  const r = calcularRecorridos(a, recorridosDe(p))
  ultimo = { a, p, r }
  return r
}

/** Los recorridos del proyecto con sus parámetros (null: la carpeta no trae recorridos.json). */
export function useRecorridos(): ResultadoRecorridos | null {
  const a = useApp((s) => s.data?.recorridos)
  const p = useApp((s) => s.params.recorridos)
  return resultado(a, p)
}

interface SelRecorrido {
  poblacion: Poblacion
  /** RHINO_ID de la base elegida. */
  base: string | null
  /** Destino resaltado (su ruta se dibuja sola y más gruesa). */
  destino: string | null
  set: (s: Partial<Omit<SelRecorrido, 'set'>>) => void
}

export const useSelRecorrido = create<SelRecorrido>((set) => ({
  poblacion: 'FACULTY',
  base: null,
  destino: null,
  set: (s) => set(s),
}))

/**
 * Las rutas que se dibujan: con un destino elegido, solo la suya; si no, la más cercana de cada tipo desde la base
 * elegida. Las que son dentro del mismo edificio no tienen camino que dibujar.
 */
export function rutasAMostrar(res: ResultadoRecorridos, sel: Pick<SelRecorrido, 'base' | 'destino' | 'poblacion'>) {
  if (!sel.base) return []
  const rs = res.rutas.filter((r) => r.origen === sel.base && r.poblacion === sel.poblacion && r.camino.length >= 4)
  return sel.destino ? rs.filter((r) => r.destino === sel.destino) : rs.filter((r) => r.masCercano)
}

/** Las rutas agrupadas por su punto final (varios destinos en el mismo edificio comparten etiqueta). */
export function finalesDeRutas(res: ResultadoRecorridos, rutas: ReturnType<typeof rutasAMostrar>) {
  const out = new Map<string, { x: number; y: number; items: { destino: string; nombre: string; tipo: string; total: number | null }[] }>()
  for (const r of rutas) {
    const n = r.camino.length
    const x = r.camino[n - 2]
    const y = r.camino[n - 1]
    const k = `${x.toFixed(1)},${y.toFixed(1)}`
    let g = out.get(k)
    if (!g) out.set(k, (g = { x, y, items: [] }))
    g.items.push({ destino: r.destino, nombre: res.destinos.find((d) => d.id === r.destino)?.nombre ?? r.destino, tipo: r.tipo, total: r.total })
  }
  return [...out.values()]
}

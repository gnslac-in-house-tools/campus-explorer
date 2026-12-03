// Plantas arquitectónicas limpias (muros, columnas, cancelería, puertas y escaleras) ya alineadas con el modelo.
// Las genera scripts/plantas/armar.ts a partir de los DWG; aquí solo se decodifican a coordenadas locales.

export const CAPAS_PLANTA = ['muros', 'columnas', 'cancel', 'puertas', 'escaleras'] as const
export type CapaPlanta = (typeof CAPAS_PLANTA)[number]

/** Lo que guarda _entrada/plantas.json (formato «campus-plantas/2»). */
export interface ArchivoPlantas {
  formato: string
  generado?: string
  planos: {
    edificio: string
    nivel: string
    /** error medio de la alineación (m) */
    error: number
    /** esquina de la planta en coordenadas de mundo (m) */
    x0: number
    y0: number
    /** por capa, polilíneas en cm: [k, x1, y1, dx2, dy2, …, dxk, dyk]; el primer punto desde la esquina, los demás
     *  como diferencia con el anterior */
    capas: Partial<Record<CapaPlanta, number[]>>
  }[]
}

/** Una planta lista para dibujar: segmentos [x0, y0, x1, y1, …] por capa, en coordenadas locales. */
export interface Planta {
  edificio: string
  nivel: string
  capas: Record<CapaPlanta, Float32Array>
}

/** Polilíneas compactas → segmentos [x0, y0, x1, y1, …] en metros; `escala`: unidades por metro (100 = cm). */
export function segmentos(u: number[] | undefined, ox: number, oy: number, escala = 100): Float32Array {
  if (!u?.length) return new Float32Array(0)
  // primero se cuentan los segmentos para reservar de una vez
  let n = 0
  for (let i = 0; i < u.length; i += 1 + 2 * u[i]) n += Math.max(0, u[i] - 1)
  const out = new Float32Array(n * 4)
  let o = 0
  for (let i = 0; i < u.length; ) {
    const k = u[i++]
    let x = u[i], y = u[i + 1]
    for (let j = 1; j < k; j++) {
      const nx = x + u[i + 2 * j], ny = y + u[i + 2 * j + 1]
      out[o++] = x / escala + ox
      out[o++] = y / escala + oy
      out[o++] = nx / escala + ox
      out[o++] = ny / escala + oy
      x = nx
      y = ny
    }
    i += 2 * k
  }
  return out
}

/** Decodifica las plantas a coordenadas locales (restando el origen del modelo). */
export function plantasLocales(a: ArchivoPlantas | undefined, origin: [number, number]): Planta[] {
  if (!a?.planos || a.formato !== 'campus-plantas/2') return []
  return a.planos.map((p) => {
    const ox = p.x0 - origin[0], oy = p.y0 - origin[1]
    return { edificio: p.edificio, nivel: p.nivel, capas: Object.fromEntries(CAPAS_PLANTA.map((c) => [c, segmentos(p.capas[c], ox, oy)])) as Record<CapaPlanta, Float32Array> }
  })
}

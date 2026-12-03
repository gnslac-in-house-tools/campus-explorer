// Geometría pura: huella en planta a partir de una malla, contornos, punto en polígono.

export interface Footprint {
  /** Triángulos de la huella en planta [x0,y0,x1,y1,x2,y2,…] (coordenadas de la malla). */
  tris: number[]
  /** Área de la huella: Σ caras inferiores horizontales (m²). */
  area: number
  /** Área de todas las caras de la malla (m²): lo que daría sumar «el área» del sólido. */
  areaCaras: number
  z0: number
  z1: number
}

/**
 * La huella de un sólido: las caras horizontales que miran hacia abajo y están en la cota más baja.
 * Es la regla del script de traspaso (prep_campus.py) y responde a la reunión: el área es la de la base,
 * no la suma de todas las caras.
 * @param pos posiciones [x,y,z,…] con Z hacia arriba (Rhino)
 * @param idx índices de triángulos
 */
export function footprint(pos: ArrayLike<number>, idx: ArrayLike<number>): Footprint {
  let z0 = Infinity
  let z1 = -Infinity
  for (let i = 2; i < pos.length; i += 3) {
    if (pos[i] < z0) z0 = pos[i]
    if (pos[i] > z1) z1 = pos[i]
  }
  const tol = 1e-3
  const tris: number[] = []
  let area = 0
  let areaCaras = 0
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t] * 3
    const b = idx[t + 1] * 3
    const c = idx[t + 2] * 3
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2]
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz)
    if (len === 0) continue
    areaCaras += len / 2
    const abajo = nz < 0 && Math.abs(nz) / len > 0.999
    const enBase = Math.abs(pos[a + 2] - z0) < tol && Math.abs(pos[b + 2] - z0) < tol && Math.abs(pos[c + 2] - z0) < tol
    if (abajo && enBase) {
      area += len / 2
      tris.push(pos[a], pos[a + 1], pos[b], pos[b + 1], pos[c], pos[c + 1])
    }
  }
  return { tris, area, areaCaras, z0: isFinite(z0) ? z0 : 0, z1: isFinite(z1) ? z1 : 0 }
}

/** Aristas del contorno de una huella triangulada: las que pertenecen a un solo triángulo. [x0,y0,x1,y1,…] por arista. */
export function boundaryEdges(tris: number[], tol = 1e-3): number[] {
  const key = (x: number, y: number) => `${Math.round(x / tol)},${Math.round(y / tol)}`
  const count = new Map<string, { n: number; e: number[] }>()
  for (let i = 0; i + 5 < tris.length; i += 6) {
    const p = [
      [tris[i], tris[i + 1]],
      [tris[i + 2], tris[i + 3]],
      [tris[i + 4], tris[i + 5]],
    ]
    for (let k = 0; k < 3; k++) {
      const [ax, ay] = p[k]
      const [bx, by] = p[(k + 1) % 3]
      const ka = key(ax, ay)
      const kb = key(bx, by)
      if (ka === kb) continue
      const k2 = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
      const hit = count.get(k2)
      if (hit) hit.n++
      else count.set(k2, { n: 1, e: [ax, ay, bx, by] })
    }
  }
  const out: number[] = []
  for (const { n, e } of count.values()) if (n === 1) out.push(...e)
  return out
}

/** Área de triángulos planos [x0,y0,x1,y1,x2,y2,…]. */
export function trisArea(t: ArrayLike<number>): number {
  let a = 0
  for (let i = 0; i + 5 < t.length; i += 6) a += Math.abs((t[i + 2] - t[i]) * (t[i + 5] - t[i + 1]) - (t[i + 4] - t[i]) * (t[i + 3] - t[i + 1])) / 2
  return a
}

/** Centroide (ponderado por área) de una huella triangulada. */
export function trisCentroid(t: ArrayLike<number>): [number, number] {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i + 5 < t.length; i += 6) {
    const w = Math.abs((t[i + 2] - t[i]) * (t[i + 5] - t[i + 1]) - (t[i + 4] - t[i]) * (t[i + 3] - t[i + 1])) / 2
    a += w
    cx += (w * (t[i] + t[i + 2] + t[i + 4])) / 3
    cy += (w * (t[i + 1] + t[i + 3] + t[i + 5])) / 3
  }
  if (!a) return t.length >= 2 ? [t[0], t[1]] : [0, 0]
  return [cx / a, cy / a]
}

/** Punto en polígono (pares par/impar). pts = [x0,y0,x1,y1,…]. */
export function pointInPolygon(x: number, y: number, pts: ArrayLike<number>): boolean {
  let inside = false
  const n = pts.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[2 * i], yi = pts[2 * i + 1]
    const xj = pts[2 * j], yj = pts[2 * j + 1]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Área con signo de un polígono (positiva = antihorario). */
export function polygonArea(pts: ArrayLike<number>): number {
  let a = 0
  const n = pts.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) a += pts[2 * j] * pts[2 * i + 1] - pts[2 * i] * pts[2 * j + 1]
  return a / 2
}

/** Caja [minX, minY, maxX, maxY] de varios arreglos [x,y,…]. */
export function bbox(arrays: ArrayLike<number>[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const a of arrays)
    for (let i = 0; i + 1 < a.length; i += 2) {
      if (a[i] < x0) x0 = a[i]
      if (a[i] > x1) x1 = a[i]
      if (a[i + 1] < y0) y0 = a[i + 1]
      if (a[i + 1] > y1) y1 = a[i + 1]
    }
  return [x0, y0, x1, y1]
}

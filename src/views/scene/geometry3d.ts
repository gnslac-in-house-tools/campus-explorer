// Geometría de three.js a partir de los espacios y los edificios (sin React).
import * as THREE from 'three'
import { CAPAS_PLANTA, type Planta } from '../../io/plantas.ts'
import { CAPAS_CONTEXTO, type Contexto } from '../../io/contexto.ts'
import type { Building, Space } from '../../engine/types.ts'
import { nivelOrden } from '../../engine/prepare.ts'

/** Cota de un espacio con la separación de niveles aplicada. */
export const zDe = (s: Space, sep: number) => s.z0 + s.rank * sep

export interface MallaEspacios {
  geo: THREE.BufferGeometry
  /** Espacio (índice en spaces) de cada triángulo, para el clic. */
  triEspacio: Int32Array
  /** Aristas superiores de los espacios dibujados. */
  aristas: THREE.BufferGeometry
}

/**
 * Una sola malla con todos los espacios: tapa, base y muros a partir de la huella. Colores por vértice.
 * @param color color (rgb) de cada espacio; null = no se dibuja
 */
export function mallaEspacios(spaces: Space[], color: (s: Space) => THREE.Color | null, sep: number, alto = 0.94): MallaEspacios {
  const pos: number[] = []
  const col: number[] = []
  const tri: number[] = []
  const ar: number[] = []
  for (const s of spaces) {
    const c = color(s)
    if (!c || !s.tris.length) continue
    const z0 = zDe(s, sep) + 0.03
    // un poco más bajo que el piso a piso: se leen los niveles
    const z1 = zDe(s, sep) + Math.max(0.2, s.h * alto)
    const t = s.tris
    const push = (x: number, y: number, z: number, k = 1) => {
      pos.push(x, y, z)
      col.push(c.r * k, c.g * k, c.b * k)
    }
    for (let i = 0; i + 5 < t.length; i += 6) {
      // tapa mirando hacia arriba (antihoraria) y base hacia abajo, sea cual sea el giro de la huella
      const ccw = (t[i + 2] - t[i]) * (t[i + 5] - t[i + 1]) - (t[i + 4] - t[i]) * (t[i + 3] - t[i + 1]) > 0
      const [b, c] = ccw ? [2, 4] : [4, 2]
      push(t[i], t[i + 1], z1); push(t[i + b], t[i + b + 1], z1); push(t[i + c], t[i + c + 1], z1)
      push(t[i], t[i + 1], z0, 0.8); push(t[i + c], t[i + c + 1], z0, 0.8); push(t[i + b], t[i + b + 1], z0, 0.8)
      tri.push(s.i, s.i)
    }
    const e = s.edges
    for (let i = 0; i + 3 < e.length; i += 4) {
      const [ax, ay, bx, by] = [e[i], e[i + 1], e[i + 2], e[i + 3]]
      // muro: dos triángulos, un poco más oscuro que la tapa (el material es de dos caras y de sombreado plano)
      push(ax, ay, z0, 0.86); push(bx, by, z0, 0.86); push(bx, by, z1, 0.86)
      push(ax, ay, z0, 0.86); push(bx, by, z1, 0.86); push(ax, ay, z1, 0.86)
      tri.push(s.i, s.i)
      ar.push(ax, ay, z1, bx, by, z1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const aristas = new THREE.BufferGeometry()
  aristas.setAttribute('position', new THREE.Float32BufferAttribute(ar, 3))
  return { geo, triEspacio: Int32Array.from(tri), aristas }
}

/** Contorno resaltado de un espacio (base y tapa + aristas verticales). */
export function contornoEspacio(s: Space, sep: number, alto = 0.94): THREE.BufferGeometry {
  const z0 = zDe(s, sep) + 0.03
  const z1 = zDe(s, sep) + Math.max(0.2, s.h * alto)
  const p: number[] = []
  const e = s.edges
  for (let i = 0; i + 3 < e.length; i += 4) {
    p.push(e[i], e[i + 1], z1, e[i + 2], e[i + 3], z1)
    p.push(e[i], e[i + 1], z0, e[i + 2], e[i + 3], z0)
    p.push(e[i], e[i + 1], z0, e[i], e[i + 1], z1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  return g
}

/** Altura extra que agrega la separación de niveles a un edificio. */
export function extraSep(b: Building, spaces: Space[], sep: number): number {
  if (!sep) return 0
  const nombres = new Set(b.nombre.split(' · '))
  let r = 0
  for (const s of spaces) if (nombres.has(s.edificio)) r = Math.max(r, s.rank)
  return r * sep
}

/** Envolvente de un edificio: su base (polilínea cerrada) extruida de z0 a z1. */
export function envolvente(b: Building, z1extra: number): { solido: THREE.BufferGeometry; lineas: THREE.BufferGeometry } | null {
  if (!b.outline) return null
  const pts = b.outline.pts
  const shape = new THREE.Shape()
  shape.moveTo(pts[0], pts[1])
  for (let i = 2; i + 1 < pts.length; i += 2) shape.lineTo(pts[i], pts[i + 1])
  shape.closePath()
  const alto = Math.max(0.05, b.z1 + z1extra - b.z0)
  const solido = new THREE.ExtrudeGeometry(shape, { depth: alto, bevelEnabled: false, curveSegments: 1 })
  solido.translate(0, 0, b.z0)
  const l: number[] = []
  const n = pts.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    for (const z of [b.z0, b.z0 + alto]) l.push(pts[2 * i], pts[2 * i + 1], z, pts[2 * j], pts[2 * j + 1], z)
  }
  // aristas verticales solo en las esquinas marcadas (giro > 25°), para no rayar los tramos curvos
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n
    const c = (i + 1) % n
    const ux = pts[2 * i] - pts[2 * a], uy = pts[2 * i + 1] - pts[2 * a + 1]
    const vx = pts[2 * c] - pts[2 * i], vy = pts[2 * c + 1] - pts[2 * i + 1]
    const cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)
    if (cos < Math.cos((25 * Math.PI) / 180)) l.push(pts[2 * i], pts[2 * i + 1], b.z0, pts[2 * i], pts[2 * i + 1], b.z0 + alto)
  }
  const lineas = new THREE.BufferGeometry()
  lineas.setAttribute('position', new THREE.Float32BufferAttribute(l, 3))
  return { solido, lineas }
}

/** Una polilínea cerrada plana (contornos de contexto). */
export function lineaCerrada(pts: number[], z: number): THREE.BufferGeometry {
  const l: number[] = []
  const n = pts.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    l.push(pts[2 * i], pts[2 * i + 1], z, pts[2 * j], pts[2 * j + 1], z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(l, 3))
  return g
}

/**
 * Plantas arquitectónicas en 3D: los segmentos de cada planta, en el piso de su nivel (con la separación aplicada).
 * Solo las de `edificios` si hay (los aislados). Una sola geometría de líneas.
 */
export function lineasPlantas(plantas: Planta[], spaces: Space[], sep: number, edificios: string[]): THREE.BufferGeometry | null {
  const piso = new Map<string, number>()
  for (const s of spaces) {
    const k = `${s.edificio}|${s.nivel}`
    piso.set(k, Math.min(piso.get(k) ?? Infinity, zDe(s, sep)))
  }
  // niveles con planta pero sin espacios en el modelo: su cota se estima por su orden entre los niveles conocidos del
  // edificio (interpolando, o con ~4 m por piso hacia arriba o abajo); sin ningún nivel conocido, desde el suelo
  const conocidos = new Map<string, [number, number][]>()
  for (const s of spaces) {
    const l = conocidos.get(s.edificio) ?? []
    if (!l.some(([o]) => o === s.nivelOrden)) l.push([s.nivelOrden, piso.get(`${s.edificio}|${s.nivel}`)!])
    conocidos.set(s.edificio, l)
  }
  let suelo = Infinity
  for (const z of piso.values()) suelo = Math.min(suelo, z)
  if (!isFinite(suelo)) suelo = 0
  const PISO = 4 + sep
  for (const p of plantas) {
    const k = `${p.edificio}|${p.nivel}`
    if (piso.has(k)) continue
    const [ord] = nivelOrden(p.edificio, p.nivel)
    if (ord >= 99) continue
    const l = (conocidos.get(p.edificio) ?? []).sort((a, b) => a[0] - b[0])
    const abajo = l.filter(([o]) => o < ord).pop()
    const arriba = l.find(([o]) => o > ord)
    const z =
      abajo && arriba
        ? abajo[1] + ((arriba[1] - abajo[1]) * (ord - abajo[0])) / (arriba[0] - abajo[0])
        : abajo
        ? abajo[1] + (ord - abajo[0]) * PISO
        : arriba
        ? arriba[1] - (arriba[0] - ord) * PISO
        : suelo + Math.max(0, ord - 1) * PISO
    piso.set(k, z)
  }
  const sel = plantas.filter((p) => (!edificios.length || edificios.includes(p.edificio)) && piso.has(`${p.edificio}|${p.nivel}`))
  let n = 0
  for (const p of sel) for (const c of CAPAS_PLANTA) n += p.capas[c].length / 4
  if (!n) return null
  const pos = new Float32Array(n * 6)
  let o = 0
  for (const p of sel) {
    const z = piso.get(`${p.edificio}|${p.nivel}`)! + 0.05
    for (const c of CAPAS_PLANTA) {
      const v = p.capas[c]
      for (let i = 0; i < v.length; i += 4) {
        pos[o++] = v[i]
        pos[o++] = v[i + 1]
        pos[o++] = z
        pos[o++] = v[i + 2]
        pos[o++] = v[i + 3]
        pos[o++] = z
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  return g
}

/** El plano de conjunto simplificado en 3D: todas sus capas como una sola geometría de líneas a la cota `z`. */
export function lineasContexto(ctx: Contexto, z: number): THREE.BufferGeometry | null {
  let n = 0
  for (const c of CAPAS_CONTEXTO) n += ctx[c].length / 4
  if (!n) return null
  const pos = new Float32Array(n * 6)
  let o = 0
  for (const c of CAPAS_CONTEXTO) {
    const v = ctx[c]
    for (let i = 0; i < v.length; i += 4) {
      pos[o++] = v[i]
      pos[o++] = v[i + 1]
      pos[o++] = z
      pos[o++] = v[i + 2]
      pos[o++] = v[i + 3]
      pos[o++] = z
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  return g
}

// Árbol de dos niveles para los Stats (como el «drill» de Power BI): Categoría › Tipo de espacio,
// Vicerrectoría › Dirección y Edificio › Nivel. Cada nodo lleva área (m²), personas y puestos; el % se calcula en
// la vista contra el total de sus hermanos. Puro: espacios y personas entran, nodos salen.
import type { Person, Space } from './types.ts'

export type Dim = 'espacio' | 'organizacion' | 'edificio'

export const SIN_DATO = 'Sin dato'
/** Vicerrectorías y direcciones de un espacio para filtrar y agrupar («Sin dato» si el campo viene vacío). */
export const vrTok = (s: Space) => (s.vrT.length ? s.vrT : [SIN_DATO])
export const dirTok = (s: Space) => (s.dirT.length ? s.dirT : [SIN_DATO])

export interface Nodo {
  /** Padre: su nombre. Hijo: «padre|hijo» (la misma clave que el filtro). */
  key: string
  padre: string | null
  nombre: string
  area: number
  personas: number
  puestos: number
  hijos: Nodo[]
}

/** Hasta dónde se reparte un espacio entre padres e hijos: [padre, hijo, peso]. */
function partes(dim: Dim, s: Space): [string, string, number][] {
  if (dim === 'espacio') return [[s.categoria, s.nombre || SIN_DATO, 1]]
  if (dim === 'edificio') return [[s.edificio, s.nivel || SIN_DATO, 1]]
  // un espacio de varias vicerrectorías o direcciones se reparte en partes iguales: así el treemap suma el total
  const vs = vrTok(s)
  const ds = dirTok(s)
  const w = 1 / (vs.length * ds.length)
  return vs.flatMap((v) => ds.map((d) => [v, d, w] as [string, string, number]))
}

/**
 * Nodos de la jerarquía con sus hijos. `spaces` ya viene filtrado por todo lo demás (no por esta jerarquía);
 * `grupos` limita a las personas de esos grupos. En Vicerrectoría › Dirección las personas cuentan en la de la base
 * de colaboradores (su equipo); en las otras dos, donde está su espacio.
 */
export function arbol(dim: Dim, spaces: Space[], people: Person[], grupos?: Set<string>): Nodo[] {
  const P = new Map<string, Nodo & { m: Map<string, Nodo> }>()
  const nodo = (p: string, h: string) => {
    let a = P.get(p)
    if (!a) {
      a = { key: p, padre: null, nombre: p, area: 0, personas: 0, puestos: 0, hijos: [], m: new Map() }
      P.set(p, a)
    }
    let b = a.m.get(h)
    if (!b) {
      b = { key: `${p}|${h}`, padre: p, nombre: h, area: 0, personas: 0, puestos: 0, hijos: [] }
      a.m.set(h, b)
    }
    return [a, b] as const
  }
  const g = new Set<string>()
  for (const s of spaces) {
    g.add(s.guid)
    for (const [p, h, w] of partes(dim, s)) {
      const [a, b] = nodo(p, h)
      if (s.cuentaArea) {
        a.area += s.area * w
        b.area += s.area * w
      }
      a.puestos += s.puestos * w
      b.puestos += s.puestos * w
    }
  }
  for (const x of people) {
    if (!x.enAlcance || !x.sp || !g.has(x.sp.guid) || (grupos?.size && !grupos.has(x.grupo))) continue
    const [p, h] =
      dim === 'organizacion'
        ? [x.vicerrectoria || SIN_DATO, x.direccion || SIN_DATO]
        : dim === 'edificio'
        ? [x.sp.edificio, x.sp.nivel || SIN_DATO]
        : [x.sp.categoria, x.sp.nombre || SIN_DATO]
    const [a, b] = nodo(p, h)
    a.personas++
    b.personas++
  }
  return [...P.values()].map(({ m, ...a }) => ({ ...a, hijos: [...m.values()] }))
}

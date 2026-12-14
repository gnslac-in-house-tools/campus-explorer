// Árbol de dos niveles para los Stats (como el «drill» de Power BI): Categoría › Tipo de espacio,
// Vicerrectoría › Dirección, Edificio › Nivel y Grupo › Tipo de espacio. Cada nodo lleva área (m²), personas y puestos; el % se calcula en
// la vista contra el total de sus hermanos. Puro: espacios y personas entran, nodos salen.
import { nivelesVisibles, personasVisibles } from './metrics.ts'
import { nivelDePersona } from './prepare.ts'
import type { Person, Space } from './types.ts'

export type Dim = 'espacio' | 'organizacion' | 'edificio' | 'grupo'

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

/** Nombre de grupo comparable: sin acentos, mayúsculas ni plural («ADMINISTRATIVO» = «Administrativos»). */
const llaveGrupo = (g: string) =>
  g.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim().split(/\s+/).map((w) => w.replace(/(es|s)$/, '')).join(' ')

/** Hasta dónde se reparte un espacio entre padres e hijos: [padre, hijo, peso]. */
function partes(dim: Dim, s: Space): [string, string, number][] {
  if (dim === 'espacio') return [[s.categoria, s.nombre || SIN_DATO, 1]]
  if (dim === 'edificio') return [[s.edificio, s.nivel || SIN_DATO, 1]]
  if (dim === 'grupo') return [[s.grupoPersonal, s.nombre || SIN_DATO, 1]]
  // un espacio de varias vicerrectorías o direcciones se reparte en partes iguales: así el treemap suma el total
  const vs = vrTok(s)
  const ds = dirTok(s)
  const w = 1 / (vs.length * ds.length)
  return vs.flatMap((v) => ds.map((d) => [v, d, w] as [string, string, number]))
}

/**
 * Nodos de la jerarquía con sus hijos. `spaces` ya viene filtrado por todo lo demás (no por esta jerarquía);
 * `grupos` limita a las personas de esos grupos. Una persona cuenta si su nivel tiene espacios visibles. En
 * Vicerrectoría › Dirección cuenta en la de su fila de la capa «Empleados»; en Edificio › Nivel, en su nivel; en
 * Categoría › Tipo de espacio, en el de su espacio si se conoce (granular) y si no en «Sin dato»; en Grupo › Tipo de
 * espacio, en su grupo (la sub-rama de su fila) y en el tipo de su espacio si se conoce.
 */
export function arbol(dim: Dim, spaces: Space[], people: Person[], grupos?: Set<string>): Nodo[] {
  // el grupo de una persona (la sub-rama de su fila) se escribe a veces distinto que el del espacio: se junta con él
  const grupoEspacio = new Map<string, string>()
  if (dim === 'grupo') for (const s of spaces) grupoEspacio.set(llaveGrupo(s.grupoPersonal), s.grupoPersonal)
  return arbolPor(
    spaces,
    people,
    grupos,
    (s) => partes(dim, s),
    (x, s) =>
      dim === 'organizacion'
        ? [x.vicerrectoria || SIN_DATO, x.direccion || SIN_DATO]
        : dim === 'edificio'
        ? [s.edificio, s.nivel || SIN_DATO]
        : dim === 'grupo'
        ? [x.grupo ? (grupoEspacio.get(llaveGrupo(x.grupo)) ?? x.grupo) : SIN_DATO, x.sp?.nombre || SIN_DATO]
        : x.sp
        ? [x.sp.categoria, x.sp.nombre || SIN_DATO]
        : [SIN_DATO, SIN_DATO],
  )
}

/**
 * El árbol con cualquier clasificación: `deEspacio` reparte cada espacio entre [padre, hijo, peso]; `dePersona` pone a
 * cada persona (con el espacio de su nivel) en [padre, hijo]. Lo usan las jerarquías fijas y la de la leyenda del color.
 */
export function arbolPor(
  spaces: Space[],
  people: Person[],
  grupos: Set<string> | undefined,
  deEspacio: (s: Space) => [string, string, number][],
  dePersona: (x: Person, nivel: Space) => [string, string],
): Nodo[] {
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
  for (const s of spaces) {
    for (const [p, h, w] of deEspacio(s)) {
      const [a, b] = nodo(p, h)
      if (s.cuentaArea) {
        a.area += s.area * w
        b.area += s.area * w
      }
      a.puestos += s.puestos * w
      b.puestos += s.puestos * w
    }
  }
  // una persona cuenta si su nivel tiene espacios visibles (ver personasVisibles), una sola vez
  const niveles = nivelesVisibles(spaces)
  for (const x of personasVisibles(spaces, people, grupos, niveles)) {
    const [p, h] = dePersona(x, niveles.get(nivelDePersona(x))!)
    const [a, b] = nodo(p, h)
    a.personas++
    b.personas++
  }
  return [...P.values()].map(({ m, ...a }) => ({ ...a, hijos: [...m.values()] }))
}

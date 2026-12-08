// Capa «Empleados» por nivel: total del nivel, cuántas personas están en un espacio identificado (granular), flotantes,
// desglose por grupo (sub-rama) y puestos del nivel. La unidad es edificio + nivel: ahí todos suman. Lo usan la banda de
// la planta, la etiqueta del 3D, la ficha y el panel «Empleados». Puro: sin React ni store.
import { fmt } from './format.ts'
import { SIN_GRUPO } from './metrics.ts'
import { ordenEdificios } from './params.ts'
import { nivelDePersona } from './prepare.ts'
import type { Person, Space } from './types.ts'

export interface TotalesEmpleados {
  /** Personas (cada una una vez). */
  total: number
  /** Con al menos un espacio identificado en el modelo. */
  granular: number
  flotantes: number
  /** Σ puestos de los espacios. */
  puestos: number
  /** grupo (sub-rama; «Sin grupo» si no tiene) → personas */
  porGrupo: Record<string, number>
}

export interface ResumenNivel extends TotalesEmpleados {
  /** «edificio|nivel» (Space.nivelClave) */
  clave: string
  edificio: string
  nivel: string
  nivelEtiqueta: string
  nivelOrden: number
}

const vacio = (): TotalesEmpleados => ({ total: 0, granular: 0, flotantes: 0, puestos: 0, porGrupo: {} })

/** Personas por puesto (N/P); null sin puestos. */
export const porPuesto = (t: { total: number; puestos: number }): number | null => (t.puestos > 0 ? t.total / t.puestos : null)

/** N/P con un decimal; «—» sin puestos. */
export const textoPorPuesto = (t: { total: number; puestos: number }): string => {
  const r = porPuesto(t)
  return r === null ? '—' : fmt(r, 1)
}

/**
 * Un resumen por nivel («edificio|nivel»): todos los niveles del modelo (aunque no tengan personas) y los de las
 * personas cuyo nivel ya no está en el modelo. Los puestos son los de todos los espacios del nivel. Con `grupos`, solo
 * cuentan las personas de esos grupos.
 */
export function resumenNiveles(spaces: Space[], people: Person[], grupos?: Set<string>): Map<string, ResumenNivel> {
  const m = new Map<string, ResumenNivel>()
  for (const s of spaces) {
    let r = m.get(s.nivelClave)
    if (!r) {
      r = { clave: s.nivelClave, edificio: s.edificio, nivel: s.nivel, nivelEtiqueta: s.nivelEtiqueta, nivelOrden: s.nivelOrden, ...vacio() }
      m.set(s.nivelClave, r)
    }
    r.puestos += s.puestos
  }
  for (const p of people) {
    if (grupos?.size && !grupos.has(p.grupo)) continue
    const k = nivelDePersona(p)
    let r = m.get(k)
    if (!r) {
      r = { clave: k, edificio: p.edificio, nivel: p.nivel, nivelEtiqueta: p.nivel, nivelOrden: 99, ...vacio() }
      m.set(k, r)
    }
    r.total++
    if (p.sp) r.granular++
    if (p.flotante) r.flotantes++
    const g = p.grupo || SIN_GRUPO
    r.porGrupo[g] = (r.porGrupo[g] ?? 0) + 1
  }
  return m
}

function sumar(a: TotalesEmpleados, b: TotalesEmpleados) {
  a.total += b.total
  a.granular += b.granular
  a.flotantes += b.flotantes
  a.puestos += b.puestos
  for (const [g, n] of Object.entries(b.porGrupo)) a.porGrupo[g] = (a.porGrupo[g] ?? 0) + n
}

export interface TablaEmpleados {
  /** Columnas de grupo: de más a menos personas (empate: por nombre). */
  grupos: string[]
  edificios: { edificio: string; niveles: ResumenNivel[]; total: TotalesEmpleados }[]
  campus: TotalesEmpleados
}

/**
 * La tabla Edificio × Nivel con totales por edificio y del campus: cada total es la suma de sus niveles (cada persona
 * está en un solo nivel, así que no se duplica). `incluir`: solo esos niveles (p. ej. los que tienen espacios visibles).
 */
export function tablaEmpleados(niveles: Iterable<ResumenNivel>, incluir?: Set<string>): TablaEmpleados {
  const porEdificio = new Map<string, ResumenNivel[]>()
  for (const n of niveles) {
    if (incluir && !incluir.has(n.clave)) continue
    const l = porEdificio.get(n.edificio)
    if (l) l.push(n)
    else porEdificio.set(n.edificio, [n])
  }
  const campus = vacio()
  const edificios = [...porEdificio.entries()]
    .sort(([a], [b]) => ordenEdificios(a, b))
    .map(([edificio, ns]) => {
      ns.sort((a, b) => a.nivelOrden - b.nivelOrden || a.nivel.localeCompare(b.nivel, 'es', { numeric: true }))
      const total = vacio()
      for (const n of ns) sumar(total, n)
      sumar(campus, total)
      return { edificio, niveles: ns, total }
    })
  const grupos = Object.entries(campus.porGrupo)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .map(([g]) => g)
  return { grupos, edificios, campus }
}

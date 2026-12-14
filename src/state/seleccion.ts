// Selección en jerarquías de dos niveles (padre › hijo), compartida por los menús de filtros y por los Stats.
// El hijo se guarda como «padre|hijo»; elegir todos los hijos de un padre equivale a elegir el padre.
import type { Dim } from '../engine/jerarquia.ts'
import type { FiltroKey } from './store.ts'

type Filtros = Record<FiltroKey, string[]>

/** Filtros de cada jerarquía: [padre, hijo]. */
export const PAR: Record<Dim, [FiltroKey, FiltroKey]> = {
  espacio: ['categoria', 'tipo'],
  organizacion: ['vicerrectoria', 'direccion'],
  edificio: ['edificio', 'nivel'],
  grupo: ['grupoEsp', 'grupoTipo'],
}

const padreDe = (k: string) => k.slice(0, k.indexOf('|'))

/** Activa o quita un padre completo (y olvida sus hijos sueltos). */
export function togglePadre(f: Filtros, pk: FiltroKey, hk: FiltroKey, p: string): Filtros {
  const on = f[pk].includes(p)
  return { ...f, [pk]: on ? f[pk].filter((x) => x !== p) : [...f[pk], p], [hk]: f[hk].filter((h) => padreDe(h) !== p) }
}

/** Activa o quita un hijo («padre|hijo»). `hermanos`: todas las claves de hijo de ese padre. */
export function toggleHijo(f: Filtros, pk: FiltroKey, hk: FiltroKey, key: string, hermanos: string[]): Filtros {
  const p = padreDe(key)
  if (f[pk].includes(p))
    // el padre estaba completo: quedan todos sus hijos menos este
    return { ...f, [pk]: f[pk].filter((x) => x !== p), [hk]: [...f[hk], ...hermanos.filter((h) => h !== key)] }
  const hijos = f[hk].includes(key) ? f[hk].filter((h) => h !== key) : [...f[hk], key]
  // todos los hijos elegidos: se vuelve el padre completo
  if (hermanos.length > 1 && hermanos.every((h) => hijos.includes(h))) return { ...f, [pk]: [...f[pk], p], [hk]: hijos.filter((h) => padreDe(h) !== p) }
  return { ...f, [hk]: hijos }
}

/** Estado de un padre en el menú: completo, con algunos hijos o nada. */
export function estadoPadre(f: Filtros, pk: FiltroKey, hk: FiltroKey, p: string): 'on' | 'parcial' | 'off' {
  if (f[pk].includes(p)) return 'on'
  return f[hk].some((h) => padreDe(h) === p) ? 'parcial' : 'off'
}

export const hijoOn = (f: Filtros, pk: FiltroKey, hk: FiltroKey, key: string) => f[pk].includes(padreDe(key)) || f[hk].includes(key)

/** El padre en el que está «dentro» el drill: todo lo elegido cae en un solo padre. */
export function padreEnFoco(f: Filtros, pk: FiltroKey, hk: FiltroKey): string | null {
  const ps = new Set([...f[pk], ...f[hk].map(padreDe)])
  return ps.size === 1 ? [...ps][0] : null
}

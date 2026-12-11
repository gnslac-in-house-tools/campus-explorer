// Ocupación por grupo de personal: qué parte del área ocupa cada grupo y, dentro de él, cuántos m², espacios y personas
// hay en cada tipo de espacio («Nombre» del modelo). El grupo de un espacio sale de su «CD Directivo» (Params.gruposPorCd),
// igual que el color «Grupo»: dos grupos o más, o un tipo de uso común (Params.compartidosPorNombre), es «Compartidos».
// Las personas son las ubicadas en el espacio por la llave granular de la capa «Empleados». Puro: sin React ni store.
import type { Params } from './params.ts'
import { tokens } from './prepare.ts'
import type { Space } from './types.ts'

export const COMPARTIDOS = 'Compartidos'
/** CD Directivo que no está en Params.gruposPorCd. */
export const OTROS_CD = 'Otros'
export const CD_POR_VALIDAR = 'Por validar'
/** Sin CD Directivo de personal («No aplica» o vacío): el espacio no es de ningún grupo. */
export const CD_NO_APLICA = 'No aplica'

const ESPECIALES = new Set(['Por validar', 'No aplica', 'Compartido'])

/**
 * El grupo de personal del espacio: el nombre de un grupo de Params.gruposPorCd, COMPARTIDOS, OTROS_CD (un CD Directivo
 * sin grupo), CD_POR_VALIDAR o CD_NO_APLICA.
 */
export function grupoDeEspacio(s: Pick<Space, 'cdDirectivo' | 'nombre'>, p: Pick<Params, 'gruposPorCd' | 'compartidosPorNombre'>): string {
  if (p.compartidosPorNombre?.includes(s.nombre)) return COMPARTIDOS
  const todos = tokens(s.cdDirectivo)
  const t = todos.filter((x) => !ESPECIALES.has(x))
  if (!t.length) {
    if (todos.includes('Compartido')) return COMPARTIDOS
    return todos.includes('Por validar') ? CD_POR_VALIDAR : CD_NO_APLICA
  }
  const gs = new Set(t.map((x) => p.gruposPorCd?.[x] ?? OTROS_CD))
  return gs.size > 1 ? COMPARTIDOS : [...gs][0]
}

/** Etiqueta del bloque que junta OTROS_CD y CD_POR_VALIDAR en el desglose. */
export const SIN_GRUPO_IDENTIFICADO = 'Sin grupo identificado'

export interface Cifras {
  area: number
  espacios: number
  /** Personas ubicadas en los espacios (una persona en dos espacios cuenta en los dos). */
  personas: number
}

export interface FilaTipo extends Cifras {
  tipo: string
}

export interface BloqueGrupo extends Cifras {
  grupo: string
  /** Fracción del área del desglose (0–1). */
  parte: number
  /** De más a menos m² (empate: por nombre). */
  tipos: FilaTipo[]
}

export interface Ocupacion {
  /** Los grupos de más a menos m²; luego Compartidos y al final Sin grupo identificado. */
  bloques: BloqueGrupo[]
  total: Cifras
}

const vacias = (): Cifras => ({ area: 0, espacios: 0, personas: 0 })

/**
 * El desglose de los espacios dados (los visibles): entran los que suman al área programada y tienen grupo, son
 * compartidos o tienen un CD Directivo por validar o sin grupo (estos dos, en «Sin grupo identificado»). Quedan fuera
 * los de CD «No aplica» (no son de personal). Con `grupos`, solo cuentan las personas de esas sub-ramas.
 */
export function ocupacionPorGrupo(spaces: Space[], p: Pick<Params, 'gruposPorCd' | 'compartidosPorNombre'>, grupos?: Set<string>): Ocupacion {
  const porGrupo = new Map<string, Map<string, FilaTipo>>()
  for (const s of spaces) {
    if (!s.cuentaArea) continue
    let g = grupoDeEspacio(s, p)
    if (g === CD_NO_APLICA) continue
    if (g === OTROS_CD || g === CD_POR_VALIDAR) g = SIN_GRUPO_IDENTIFICADO
    let tipos = porGrupo.get(g)
    if (!tipos) porGrupo.set(g, (tipos = new Map()))
    const tipo = s.nombre || '(sin nombre)'
    let f = tipos.get(tipo)
    if (!f) tipos.set(tipo, (f = { tipo, ...vacias() }))
    f.area += s.area
    f.espacios++
    f.personas += grupos?.size ? s.gente.filter((x) => grupos.has(x.grupo)).length : s.gente.length
  }
  const total = vacias()
  const bloques: BloqueGrupo[] = [...porGrupo.entries()].map(([grupo, m]) => {
    const tipos = [...m.values()].sort((a, b) => b.area - a.area || a.tipo.localeCompare(b.tipo, 'es'))
    const c = vacias()
    for (const f of tipos) {
      c.area += f.area
      c.espacios += f.espacios
      c.personas += f.personas
    }
    total.area += c.area
    total.espacios += c.espacios
    total.personas += c.personas
    return { grupo, ...c, parte: 0, tipos }
  })
  for (const b of bloques) b.parte = total.area > 0 ? b.area / total.area : 0
  const rango = (g: string) => (g === SIN_GRUPO_IDENTIFICADO ? 2 : g === COMPARTIDOS ? 1 : 0)
  bloques.sort((a, b) => rango(a.grupo) - rango(b.grupo) || b.area - a.area || a.grupo.localeCompare(b.grupo, 'es'))
  return { bloques, total }
}

// Capas de características (la «Espacios»): el resultado aprobado de una liga por ID se escribe sobre el User Text
// de los espacios, guardando lo que traía el .3dm. También el estado de una liga (sin, pendiente, aprobada,
// desactualizada). Motor puro: sin React ni store.
import type { RawSpace, Space } from '../types.ts'
import { esCampoDelModelo, type EspacioLiga, type ResultadoId } from './ligaId.ts'
import type { EspacioConteo } from './ligaConteo.ts'
import type { Capa, Liga } from './proyecto.ts'
import type { Vista } from './recetas.ts'
import { huella } from './tabla.ts'

/** Llave interna con lo que traía el .3dm (JSON campo → valor) de los campos que cambió una capa. */
export const ANTERIOR = '__anterior'

/** Las llaves que empiezan con `__` son internas: no son User Text, no se filtran, no se exportan ni se muestran. */
export const esInterna = (k: string): boolean => k.startsWith('__')

/** Lo que traía el .3dm en los campos que cambió una capa ({} si nada). */
export function anteriorDe(attrs: Record<string, string>): Record<string, string> {
  const t = attrs[ANTERIOR]
  if (!t) return {}
  try {
    const o: unknown = JSON.parse(t)
    return typeof o === 'object' && o !== null && !Array.isArray(o) ? (o as Record<string, string>) : {}
  } catch {
    return {}
  }
}

/**
 * attrs = { ...attrs del .3dm, ...r.asignados[guid] }. Los valores viejos de los campos que cambian van a `__anterior`
 * (JSON; '' si el campo no existía). Si ya había `__anterior` (otra capa antes), se queda el valor del .3dm; si un
 * campo vuelve a su valor del .3dm, sale de `__anterior`. Nunca escribe `ID`, `Edificio` ni `Nivel` (ver
 * CAMPOS_DEL_MODELO; un archivo viejo puede traerlos en su resultado) ni llaves internas. No muta la
 * entrada: los espacios sin cambios son los mismos objetos. Sin resultado, la misma lista.
 */
export function aplicarCapaEspacios(spaces: RawSpace[], r: ResultadoId | null): RawSpace[] {
  if (!r) return spaces
  return spaces.map((s) => {
    const nuevos = r.asignados[s.guid]
    if (!nuevos) return s
    let attrs: Record<string, string> | null = null
    let anterior: Record<string, string> = {}
    for (const [k, v] of Object.entries(nuevos)) {
      if (esCampoDelModelo(k) || esInterna(k)) continue
      const viejo = (attrs ?? s.attrs)[k] ?? ''
      if (viejo === v) continue
      if (!attrs) {
        attrs = { ...s.attrs }
        anterior = anteriorDe(s.attrs)
      }
      if (!(k in anterior)) anterior[k] = viejo
      if (anterior[k] === v) delete anterior[k]
      attrs[k] = v
    }
    if (!attrs) return s
    if (Object.keys(anterior).length) attrs[ANTERIOR] = JSON.stringify(anterior)
    else delete attrs[ANTERIOR]
    return { ...s, attrs }
  })
}

const esResultadoId = (r: unknown): r is ResultadoId => typeof r === 'object' && r !== null && 'asignados' in r

/** Las ligas aprobadas a capas de características, en el orden del proyecto (`excepto`: una que se deja fuera). */
export function ligasDeCaracteristicas(ligas: Liga[], capas: Capa[], excepto?: string): (Liga & { aprobada: { resultado: ResultadoId } })[] {
  const clase = new Map(capas.map((c) => [c.id, c.clase]))
  return ligas.filter(
    (l): l is Liga & { aprobada: { resultado: ResultadoId } } =>
      l.id !== excepto && l.tipo === 'id' && clase.get(l.capa) === 'caracteristicas' && !!l.aprobada && esResultadoId(l.aprobada.resultado),
  )
}

/**
 * Aplica, en el orden de `ligas`, las aprobadas cuya capa es de características (si dos asignan el mismo campo, gana
 * la posterior). Una liga desactualizada sigue aplicando su resultado guardado. Sin ligas que aplicar, la misma lista.
 */
export function aplicarLigas(spaces: RawSpace[], ligas: Liga[], capas: Capa[], excepto?: string): RawSpace[] {
  let out = spaces
  for (const l of ligasDeCaracteristicas(ligas, capas, excepto)) out = aplicarCapaEspacios(out, l.aprobada.resultado)
  return out
}

/** Los espacios como los ve la liga por ID: su ID (User Text «ID») y lo anterior (sin `ID` ni llaves internas). */
export function espaciosDeLiga(spaces: RawSpace[]): EspacioLiga[] {
  return spaces.map((s) => {
    const anterior: Record<string, string> = {}
    for (const [k, v] of Object.entries(s.attrs)) if (k !== 'ID' && !esInterna(k)) anterior[k] = v
    return { guid: s.guid, id: s.attrs['ID'] ?? '', anterior }
  })
}

/**
 * Los espacios como los ve la liga de conteo: `props` = su User Text (con la capa «Espacios» aplicada, sin llaves
 * internas) y encima `Edificio`, `Nivel` e `ID` efectivos (los de `prepare`, los mismos de `Space.nivelClave`: así las
 * personas se cruzan con los espacios por los mismos valores con que se ligaron).
 */
export function espaciosDeConteo(spaces: (Pick<Space, 'guid' | 'id' | 'edificio' | 'nivel'> & { edificioModelo?: string })[], raws: RawSpace[]): EspacioConteo[] {
  const attrs = new Map(raws.map((r) => [r.guid, r.attrs]))
  return spaces.map((s) => {
    const props: Record<string, string> = {}
    for (const [k, v] of Object.entries(attrs.get(s.guid) ?? {})) if (!esInterna(k)) props[k] = v
    // el edificio del modelo, no el unido: las personas se ligan por los edificios como vienen
    return { guid: s.guid, id: s.id, props: { ...props, Edificio: s.edificioModelo ?? s.edificio, Nivel: s.nivel, ID: s.id } }
  })
}

const PRIMERAS = ['Edificio', 'Nivel', 'ID']

/** Las propiedades del modelo que puede usar una llave: Edificio, Nivel e ID primero; luego las demás (alfabético). */
export function propiedadesModelo(espacios: EspacioConteo[]): string[] {
  const otras = new Set<string>()
  for (const e of espacios) for (const k of Object.keys(e.props)) if (!PRIMERAS.includes(k)) otras.add(k)
  return [...PRIMERAS, ...[...otras].sort((a, b) => a.localeCompare(b, 'es'))]
}

/** Los valores distintos (no vacíos) de una propiedad en el modelo, ordenados. */
export function valoresDePropiedad(espacios: EspacioConteo[], propiedad: string): string[] {
  const vs = new Set<string>()
  for (const e of espacios) {
    const v = (e.props[propiedad] ?? '').trim()
    if (v) vs.add(v)
  }
  return [...vs].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
}

export interface Caracteristica {
  campo: string
  valor: string
  /** Lo que traía el .3dm si difiere ('' = no traía el campo); null si es igual. */
  anterior: string | null
}

/** Los campos que la capa de características le da a un espacio (en orden alfabético), con lo anterior del .3dm. */
export function caracteristicasDe(guid: string, attrs: Record<string, string>, ligas: Liga[], capas: Capa[]): Caracteristica[] {
  const campos = new Set<string>()
  for (const l of ligasDeCaracteristicas(ligas, capas)) {
    for (const k of Object.keys(l.aprobada.resultado.asignados[guid] ?? {})) if (!esCampoDelModelo(k) && !esInterna(k)) campos.add(k)
  }
  const ant = anteriorDe(attrs)
  return [...campos]
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map((campo) => ({ campo, valor: attrs[campo] ?? '', anterior: campo in ant ? ant[campo] : null }))
}

export type EstadoLiga = 'sin' | 'pendiente' | 'aprobada' | 'desactualizada'

/** Huella de los datos de una liga: la de la tabla de su sub-rama más la del modelo. */
export const huellaDatos = (v: Vista, huellaModelo: string): string => huella(v.tabla) + huellaModelo

/**
 * Estado de la liga de una sub-rama. Desactualizada: la huella guardada al aprobar ya no es la de la tabla actual
 * de la sub-rama más el modelo. Sin vista (el Excel no se pudo leer) o sin huella del modelo (todavía no se lee)
 * no se puede comparar: no se marca como desactualizada por eso. `capaDesajustada`: la liga es de una capa de conteo
 * cuyo conteo vigente ya no cuadra con sus fuentes o con el modelo (ver desajusteConteo): desactualizada.
 */
export function estadoLiga(l: Liga | undefined, vistaActual: Vista | null, huellaModelo: string | null, capaDesajustada = false): EstadoLiga {
  if (!l) return 'sin'
  if (!l.aprobada) return 'pendiente'
  if (capaDesajustada) return 'desactualizada'
  if (vistaActual && huellaModelo !== null && l.aprobada.huellaDatos !== huellaDatos(vistaActual, huellaModelo)) return 'desactualizada'
  return 'aprobada'
}

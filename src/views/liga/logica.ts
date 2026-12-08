// Lógica pura del asistente de liga por ID (sin React): roles por columna, la liga en borrador, conflictos por campo,
// decisiones previas que ya no aplican, la liga aprobada y el texto del aviso de «el Excel cambió».
import { CAMPO_DE_ROL, ligarPorId, type Conflicto, type EspacioLiga } from '../../engine/datos/ligaId.ts'
import { nuevoId, type Decision, type Liga, type Proyecto, type Rol } from '../../engine/datos/proyecto.ts'
import { huellaDatos } from '../../engine/datos/capas.ts'
import type { Vista } from '../../engine/datos/recetas.ts'

export type Roles = Partial<Record<Rol, string>>

/** Los roles en el orden en que se ofrecen en el selector. */
export const ROLES: Rol[] = [
  'id', 'nombre', 'categoria', 'asientos', 'vicerrectoria', 'direccion', 'cdDirectivo', 'reservable', 'validacion',
  'edificio', 'nivel', 'numEspacio', 'tipoUso', 'perfil',
]

const plegar = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()

/** Rol de cada columna cuyo nombre es el del campo del modelo (sin acentos ni mayúsculas). */
export function proponerRoles(columnas: string[]): Roles {
  const r: Roles = {}
  for (const rol of ROLES) {
    const c = columnas.find((x) => plegar(x) === plegar(CAMPO_DE_ROL[rol]))
    if (c !== undefined && !Object.values(r).includes(c)) r[rol] = c
  }
  return r
}

/** Da `rol` a `columna` (o se lo quita, con null). Un rol es de una sola columna y una columna tiene un solo rol. */
export function asignarRol(roles: Roles, columna: string, rol: Rol | null): Roles {
  const r: Roles = {}
  for (const [k, c] of Object.entries(roles) as [Rol, string][]) if (c !== columna && k !== rol) r[k] = c
  if (rol) r[rol] = columna
  return r
}

export interface Borrador {
  subrama: string
  capa: string
  roles: Roles
  normalizacion: Record<string, string>
  decisiones: Decision[]
}

/** La normalización sin pares de origen o destino vacío (recortados). */
export function limpiarNormalizacion(n: Record<string, string>): Record<string, string> {
  const r: Record<string, string> = {}
  for (const [k, v] of Object.entries(n)) if (k.trim() && v.trim()) r[k.trim()] = v.trim()
  return r
}

/**
 * La liga por ID que arma el asistente (sin aprobar). La columna con rol `id` es la llave. `previa`: la liga que se
 * revisa (o solo el id ya elegido para una nueva, para que no cambie entre cálculos); null = id nuevo.
 */
export function ligaBorrador(previa: (Pick<Liga, 'id'> & Partial<Pick<Liga, 'multiEspacio'>>) | null, b: Borrador): Liga {
  return {
    id: previa?.id ?? nuevoId('liga'),
    subrama: b.subrama,
    capa: b.capa,
    tipo: 'id',
    llaves: b.roles.id ? [{ columna: b.roles.id, propiedad: 'ID', normalizacion: limpiarNormalizacion(b.normalizacion) }] : [],
    llaveGranular: null,
    roles: b.roles,
    valorFlotante: null,
    decisiones: b.decisiones,
    multiEspacio: previa?.multiEspacio ?? {},
    aprobada: null,
  }
}

const SEP = '\u0000'
/** Llave de una decisión en el estado del asistente: id de espacio + campo. */
export const clave = (id: string, campo: string): string => `${id}${SEP}${campo}`

/** Conflictos agrupados por campo (en orden alfabético). */
export function agruparPorCampo(c: Conflicto[]): { campo: string; conflictos: Conflicto[] }[] {
  const g = new Map<string, Conflicto[]>()
  for (const x of c) {
    const l = g.get(x.campo)
    if (l) l.push(x)
    else g.set(x.campo, [x])
  }
  return [...g.entries()].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([campo, conflictos]) => ({ campo, conflictos }))
}

const elegible = (c: Conflicto, valor: string | undefined): boolean => valor !== undefined && c.opciones.some((o) => o.valor === valor)

/** Cuántos conflictos no tienen todavía una decisión válida. */
export function sinDecidir(c: Conflicto[], elegidas: Record<string, string>): number {
  return c.filter((x) => !elegible(x, elegidas[clave(x.id, x.campo)])).length
}

/** Las decisiones a guardar: solo las de conflictos que existen, con un valor de sus opciones. */
export function decisionesDe(c: Conflicto[], elegidas: Record<string, string>): Decision[] {
  const out: Decision[] = []
  for (const x of c) {
    const valor = elegidas[clave(x.id, x.campo)]
    if (elegible(x, valor)) out.push({ id: x.id, campo: x.campo, valor: valor! })
  }
  return out
}

export interface DecisionARevisar {
  decision: Decision
  /** sinOpcion: su valor ya no es una opción del conflicto; sinConflicto: ese campo ya no tiene conflicto. */
  motivo: 'sinOpcion' | 'sinConflicto'
}

/**
 * Las decisiones de una liga que se revisa contra los conflictos de hoy (calculados sin decisiones): las que siguen
 * valiendo arrancan elegidas; las demás se marcan «decisión anterior, revisar» y no se guardan.
 */
export function repasarDecisiones(previas: Decision[], c: Conflicto[]): { vigentes: Record<string, string>; revisar: DecisionARevisar[] } {
  const porClave = new Map(c.map((x) => [clave(x.id, x.campo), x]))
  const vigentes: Record<string, string> = {}
  const revisar: DecisionARevisar[] = []
  for (const d of previas) {
    const x = porClave.get(clave(d.id, d.campo))
    if (!x) revisar.push({ decision: d, motivo: 'sinConflicto' })
    else if (!elegible(x, d.valor)) revisar.push({ decision: d, motivo: 'sinOpcion' })
    else vigentes[clave(d.id, d.campo)] = d.valor
  }
  return { vigentes, revisar }
}

/** La liga con su aprobación: el resultado se recalcula con sus decisiones. */
export function ligaAprobada(borrador: Liga, vista: Vista, espacios: EspacioLiga[], huellaModelo: string, autor: string, fecha: string): Liga {
  const resultado = ligarPorId(vista, borrador, espacios)
  return {
    ...borrador,
    aprobada: { fecha, autor, huellaDatos: huellaDatos(vista, huellaModelo), llavesFilas: [...vista.llaves], resultado },
  }
}

/** Agrega la liga al proyecto o reemplaza la que tiene su id. */
export function aprobarEnProyecto(p: Proyecto, l: Liga): Proyecto {
  const hay = p.ligas.some((x) => x.id === l.id)
  return { ...p, ligas: hay ? p.ligas.map((x) => (x.id === l.id ? l : x)) : [...p.ligas, l] }
}

/** «El Excel cambió: N filas nuevas, M que ya no están» (sin diferencias de filas: cambió algún valor o el modelo). */
export function textoCambioExcel(d: { nuevas: string[]; idas: string[] }): string {
  const n = d.nuevas.length
  const m = d.idas.length
  if (!n && !m) return 'Cambiaron los valores del Excel o el modelo'
  return `El Excel cambió: ${n} ${n === 1 ? 'fila nueva' : 'filas nuevas'}, ${m} que ya no ${m === 1 ? 'está' : 'están'}`
}

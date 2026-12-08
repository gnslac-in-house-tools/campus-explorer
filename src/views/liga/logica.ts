// Lógica pura del asistente de liga (sin React). Por ID: roles por columna, la liga en borrador, conflictos por campo,
// decisiones previas que ya no aplican y la liga aprobada. Por propiedades (conteo): llaves y roles propuestos, la liga
// en borrador, el resumen de la vista previa y la liga aprobada con toda su capa. Y el texto del aviso de «el Excel
// cambió».
import { CAMPO_DE_ROL, esCampoDelModelo, ligarPorId, type Conflicto, type EspacioLiga } from '../../engine/datos/ligaId.ts'
import { ligarPorPropiedades, type EspacioConteo, type FuenteConteo, type ResultadoConteo } from '../../engine/datos/ligaConteo.ts'
import { nuevoId, type Decision, type Liga, type Llave, type Proyecto, type Rol } from '../../engine/datos/proyecto.ts'
import { huellaDatos, valoresDePropiedad } from '../../engine/datos/capas.ts'
import { normalizar, proponerNormalizacion } from '../../engine/datos/normalizar.ts'
import { valoresDistintos, type Vista } from '../../engine/datos/recetas.ts'

export type Roles = Partial<Record<Rol, string>>

/** Cuántos valores distintos (no vacíos) de la columna, ya normalizados, están entre los del modelo. */
export function coincidencias(vista: Vista, columna: string, normalizacion: Record<string, string>, modelo: Set<string>): { coinciden: number; total: number } {
  const distintos = valoresDistintos(vista, columna).filter((v) => v.valor.trim() !== '')
  return { coinciden: distintos.filter((v) => modelo.has(normalizar(v.valor, normalizacion))).length, total: distintos.length }
}

/** Los roles en el orden en que se ofrecen en el selector. */
export const ROLES: Rol[] = [
  'id', 'nombre', 'categoria', 'asientos', 'vicerrectoria', 'direccion', 'cdDirectivo', 'reservable', 'validacion',
  'edificio', 'nivel', 'numEspacio', 'tipoUso', 'perfil',
]

const plegar = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()

/** La columna que se llama como `nombre` (sin acentos ni mayúsculas). */
export const columnaPorNombre = (columnas: string[], nombre: string): string | undefined =>
  columnas.find((x) => plegar(x) === plegar(nombre))

/**
 * Los roles de la liga por ID: sin Edificio ni Nivel, que la capa «Espacios» nunca escribe (ver CAMPOS_DEL_MODELO);
 * el ID sí, porque es la llave.
 */
export const ROLES_ID: Rol[] = ROLES.filter((r) => r === 'id' || !esCampoDelModelo(CAMPO_DE_ROL[r]))

/** Rol de cada columna cuyo nombre es el del campo del modelo (sin acentos ni mayúsculas), entre `roles`. */
export function proponerRoles(columnas: string[], roles: Rol[] = ROLES): Roles {
  const r: Roles = {}
  for (const rol of roles) {
    const c = columnaPorNombre(columnas, CAMPO_DE_ROL[rol])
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
export function ligaBorrador(previa: Pick<Liga, 'id'> | null, b: Borrador): Liga {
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
    // solo de las ligas de conteo: una liga de conteo que se cambia a ID no lo arrastra
    multiEspacio: {},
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

/* ---------------- Liga por propiedades (capa de conteo) ---------------- */

/** Los roles que usa una liga de conteo: el tipo de uso (para el flotante), la vicerrectoría y la dirección. */
export const ROLES_CONTEO: Rol[] = ['tipoUso', 'vicerrectoria', 'direccion']

/** Los roles de conteo de las columnas que se llaman como su campo. */
export function rolesConteoPropuestos(columnas: string[]): Roles {
  const todos = proponerRoles(columnas)
  const r: Roles = {}
  for (const rol of ROLES_CONTEO) if (todos[rol] !== undefined) r[rol] = todos[rol]
  return r
}

/** El tipo de liga que se propone para una sub-rama nueva: por propiedades si trae Edificio y Nivel pero no ID. */
export function tipoPropuesto(columnas: string[]): 'id' | 'propiedades' {
  const hay = (n: string) => columnaPorNombre(columnas, n) !== undefined
  return !hay('ID') && hay('Edificio') && hay('Nivel') ? 'propiedades' : 'id'
}

/** Una llave columna ↔ propiedad con la normalización que propone la app (valores del Excel → del modelo). */
export function proponerLlave(vista: Vista, columna: string, espacios: EspacioConteo[], propiedad: string): Llave {
  const normalizacion = columna && propiedad
    ? proponerNormalizacion(valoresDistintos(vista, columna).map((v) => v.valor), valoresDePropiedad(espacios, propiedad))
    : {}
  return { columna, propiedad, normalizacion }
}

/** Las llaves por defecto: Edificio y Nivel, cada una con la columna del mismo nombre ('' si no hay). */
export function llavesPropuestas(vista: Vista, espacios: EspacioConteo[]): Llave[] {
  return ['Edificio', 'Nivel'].map((prop) => proponerLlave(vista, columnaPorNombre(vista.tabla.columnas, prop) ?? '', espacios, prop))
}

/**
 * ¿Las llaves incluyen Edificio y Nivel? Las personas del tablero se cruzan con los espacios por esas dos propiedades;
 * con otras, la capa cuenta pero el tablero no las liga bien.
 */
export const porEdificioYNivel = (llaves: Llave[]): boolean =>
  llaves.some((l) => l.propiedad === 'Edificio') && llaves.some((l) => l.propiedad === 'Nivel')

export interface BorradorConteo {
  subrama: string
  capa: string
  llaves: Llave[]
  /** La llave granular (columna ↔ ID); null o sin columna = sin granular. */
  granular: Llave | null
  roles: Roles
  valorFlotante: string | null
  /** llave de fila → guids elegidos a mano */
  multiEspacio: Record<string, string[]>
}

const limpiarLlave = (l: Llave): Llave => ({ columna: l.columna, propiedad: l.propiedad, normalizacion: limpiarNormalizacion(l.normalizacion) })

/**
 * La liga por propiedades que arma el asistente (sin aprobar): solo las llaves con columna y propiedad, sin pares de
 * normalización vacíos ni roles vacíos. Una asignación a mano vacía se conserva: esa fila queda sin espacio. El valor
 * flotante solo vale con rol de tipo de uso. `previa`: la liga que se revisa (o el id ya elegido para una nueva); null = id nuevo.
 */
export function ligaConteoBorrador(previa: Pick<Liga, 'id'> | null, b: BorradorConteo): Liga {
  const roles: Roles = {}
  for (const [k, c] of Object.entries(b.roles) as [Rol, string | undefined][]) if (c) roles[k] = c
  // una lista vacía es «a mano, en ningún espacio»: se guarda (el motor no le busca espacio granular)
  const multiEspacio: Record<string, string[]> = {}
  for (const [k, gs] of Object.entries(b.multiEspacio)) multiEspacio[k] = [...gs]
  return {
    id: previa?.id ?? nuevoId('liga'),
    subrama: b.subrama,
    capa: b.capa,
    tipo: 'propiedades',
    llaves: b.llaves.filter((l) => l.columna && l.propiedad).map(limpiarLlave),
    llaveGranular: b.granular?.columna ? limpiarLlave(b.granular) : null,
    roles,
    valorFlotante: roles.tipoUso && b.valorFlotante ? b.valorFlotante : null,
    decisiones: [],
    multiEspacio,
    aprobada: null,
  }
}

/**
 * La liga de conteo con su aprobación. El resultado es el de TODAS las fuentes de la capa (las demás ligas aprobadas y
 * esta, ver fuentesDeCapa): así la aprobación más reciente siempre trae la capa completa. La huella y las llaves de
 * fila son las de la vista de ESTA sub-rama.
 */
export function ligaConteoAprobada(borrador: Liga, fuentes: FuenteConteo[], vista: Vista, espacios: EspacioConteo[], huellaModelo: string, autor: string, fecha: string): Liga {
  const resultado = ligarPorPropiedades(fuentes, espacios)
  return {
    ...borrador,
    aprobada: { fecha, autor, huellaDatos: huellaDatos(vista, huellaModelo), llavesFilas: [...vista.llaves], resultado },
  }
}

export interface ResumenConteo {
  /** filas distintas (por llave de fila) */
  filas: number
  /** filas con nivel */
  ligadas: number
  flotantes: number
  conGranular: number
  sinValor: number
  sinNormalizar: number
  nivelSinGeometria: number
}

/**
 * Los conteos de la vista previa: ligadas + sinValor + sinNormalizar + nivelSinGeometria = filas. Una fila que no
 * resuelve en ninguna fuente cuenta una vez, con el motivo de su primera falla.
 */
export function resumenConteo(r: ResultadoConteo): ResumenConteo {
  const out: ResumenConteo = { filas: 0, ligadas: 0, flotantes: 0, conGranular: 0, sinValor: 0, sinNormalizar: 0, nivelSinGeometria: 0 }
  for (const f of Object.values(r.filas)) {
    out.filas++
    if (f.nivel !== null) out.ligadas++
  }
  for (const n of Object.values(r.niveles)) {
    out.flotantes += n.flotantes
    out.conGranular += n.conGranular
  }
  for (const f of faltantesUnicos(r)) out[f.motivo]++
  return out
}

/** Las filas sin nivel en ninguna fuente, una vez cada una, con su primera falla (sub-rama y motivo). */
export function faltantesUnicos(r: ResultadoConteo): ResultadoConteo['faltantes'] {
  const vistas = new Set<string>()
  return r.faltantes.filter((f) => {
    if (vistas.has(f.llave) || r.filas[f.llave]?.nivel !== null) return false
    vistas.add(f.llave)
    return true
  })
}

/** Los espacios de los niveles con filas (para pintarlos en la vista previa). Cada nivel trae sus propiedades. */
export function guidsConDatos(r: ResultadoConteo, espacios: EspacioConteo[]): Set<string> {
  // las claves por juego de propiedades (dos ligas de la capa pueden usar propiedades distintas)
  const porJuego = new Map<string, { props: string[]; claves: Set<string> }>()
  for (const n of Object.values(r.niveles)) {
    const props = Object.keys(n.valores).sort()
    const firma = props.join(SEP)
    let j = porJuego.get(firma)
    if (!j) porJuego.set(firma, (j = { props, claves: new Set() }))
    j.claves.add(props.map((k) => n.valores[k]).join(SEP))
  }
  const out = new Set<string>()
  for (const e of espacios) {
    for (const j of porJuego.values()) {
      if (j.claves.has(j.props.map((k) => e.props[k] ?? '').join(SEP))) {
        out.add(e.guid)
        break
      }
    }
  }
  return out
}

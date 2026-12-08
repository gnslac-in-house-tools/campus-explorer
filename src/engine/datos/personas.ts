// Personas de la capa de conteo («Empleados»): una por fila del resultado aprobado que tiene nivel. El tablero usa el
// resultado APROBADO (como la capa «Espacios»), no un recálculo en vivo; de las vistas actuales solo se leen el tipo de
// uso, la vicerrectoría y la dirección de cada fila. Motor puro: sin React ni store.
import type { RawPerson } from '../types.ts'
import { fuentesDelResultado, nivelesSinGeometria, type EspacioConteo, type FuenteConteo, type ResultadoConteo } from './ligaConteo.ts'
import type { Liga, Proyecto } from './proyecto.ts'
import { vistaDe, type Vista } from './recetas.ts'
import type { Tabla } from './tabla.ts'
import { estadoLiga, huellaDatos } from './capas.ts'

const SEP = '|'

/** Valores de una columna de rol por llave de fila, en la vista de una fuente. */
function columnaPorLlave(f: FuenteConteo, columna: string | undefined): Map<string, string> {
  const m = new Map<string, string>()
  if (columna === undefined) return m
  const j = f.vista.tabla.columnas.indexOf(columna)
  if (j < 0) return m
  f.vista.tabla.filas.forEach((fila, i) => {
    const llave = f.vista.llaves[i]
    if (!m.has(llave)) m.set(llave, (fila[j] ?? '').trim())
  })
  return m
}

/**
 * Una persona por `r.filas[llave]` con nivel. Edificio y nivel: los valores de las propiedades «Edificio» y «Nivel»
 * del nivel; si la liga usa otros nombres de propiedad, la 1.ª llave es el edificio y la 2.ª el nivel (en el orden de
 * la clave). Grupo: el nombre de la primera sub-rama de la fila en el orden de `fuentes`. Una fila que solo venía de
 * sub-ramas que ya no están en `fuentes` (se borraron o se quitó su liga) no cuenta: la capa se marca desactualizada
 * (ver desajusteConteo). Tipo de uso, vicerrectoría y dirección: los de la fila en la vista de esa fuente, según los
 * roles de su liga ('' si no hay rol o la fila ya no está en la vista).
 */
export function personasDeConteo(r: ResultadoConteo, fuentes: FuenteConteo[]): RawPerson[] {
  const roles = fuentes.map((f) => ({
    tipoUso: columnaPorLlave(f, f.liga.roles.tipoUso),
    vicerrectoria: columnaPorLlave(f, f.liga.roles.vicerrectoria),
    direccion: columnaPorLlave(f, f.liga.roles.direccion),
  }))
  const out: RawPerson[] = []
  for (const [llave, fila] of Object.entries(r.filas)) {
    if (fila.nivel === null) continue
    const valores = r.niveles[fila.nivel]?.valores ?? {}
    const partes = fila.nivel.split(SEP)
    const conNombres = 'Edificio' in valores && 'Nivel' in valores
    const k = fuentes.findIndex((f) => fila.subramas.includes(f.subrama))
    if (k < 0) continue
    const rol = roles[k]
    out.push({
      llave,
      grupo: fuentes[k].nombre,
      edificio: conNombres ? valores.Edificio : (partes[0] ?? ''),
      nivel: conNombres ? valores.Nivel : (partes[1] ?? ''),
      nivelClave: fila.nivel,
      flotante: fila.flotante,
      tipoUso: rol.tipoUso.get(llave) ?? '',
      vicerrectoria: rol.vicerrectoria.get(llave) ?? '',
      direccion: rol.direccion.get(llave) ?? '',
      espacios: [...fila.espacios],
    })
  }
  return out
}

const esResultadoConteo = (r: unknown): r is ResultadoConteo =>
  typeof r === 'object' && r !== null && 'filas' in r && 'niveles' in r

type LigaConteoAprobada = Liga & { aprobada: { fecha: string; resultado: ResultadoConteo } }

/** La capa de conteo del proyecto: la primera de clase «conteo» («Empleados»). */
const capaConteo = (p: Proyecto): string | null => p.capas.find((c) => c.clase === 'conteo')?.id ?? null

/** El id de la capa de conteo del proyecto (null si no tiene). */
export const capaDeConteo = capaConteo

/**
 * Las ligas aprobadas a la capa de conteo, en el orden del proyecto: las fuentes de la capa. Una liga cuya sub-rama
 * ya no existe no es fuente.
 */
function ligasDeConteo(p: Proyecto): LigaConteoAprobada[] {
  const capa = capaConteo(p)
  if (capa === null) return []
  const subramas = new Set(p.subramas.map((s) => s.id))
  return p.ligas.filter(
    (l): l is LigaConteoAprobada => l.capa === capa && !!l.aprobada && esResultadoConteo(l.aprobada.resultado) && subramas.has(l.subrama),
  )
}

const VISTA_VACIA: Vista = { tabla: { columnas: [], filas: [] }, llaves: [], faltantes: [] }

/** Lo que usa cada fuente de la capa de conteo: la liga, su sub-rama, rama, madre y tabla. */
function partesDeFuente(p: Proyecto, tablas: Record<string, Tabla>, liga: LigaConteoAprobada) {
  const sub = p.subramas.find((s) => s.id === liga.subrama)
  const rama = sub && p.ramas.find((r) => r.id === sub.rama)
  const madre = rama && p.madres.find((m) => m.id === rama.madre)
  return { liga, sub, rama, madre, tabla: madre ? tablas[madre.id] : undefined }
}

/**
 * Las fuentes de la capa de conteo: una por liga aprobada, con la vista actual de su sub-rama. Si la vista no se
 * puede armar (tabla sin leer, receta rota), la fuente queda con una vista vacía: conserva el nombre de su sub-rama
 * (el grupo) y sus filas quedan sin roles.
 */
export function fuentesDeConteo(p: Proyecto, tablas: Record<string, Tabla>): FuenteConteo[] {
  return ligasDeConteo(p).map((liga) => {
    let vista = VISTA_VACIA
    try {
      vista = vistaDe(p, tablas, { subrama: liga.subrama })
    } catch {
      // sin vista: las filas cuentan igual (están en el resultado aprobado), con su grupo y sin roles
    }
    return fuenteDeLiga(p, liga, vista)
  })
}

/** La fuente de una liga con la vista dada, con el nombre de su sub-rama. */
export function fuenteDeLiga(p: Proyecto, liga: Liga, vista: Vista): FuenteConteo {
  const sub = p.subramas.find((s) => s.id === liga.subrama)
  return { subrama: liga.subrama, nombre: sub?.nombre ?? liga.subrama, vista, liga }
}

/**
 * Las fuentes con que se recalcula una capa de conteo al aprobar (o ver en vista previa) una de sus ligas: las demás
 * ligas aprobadas por propiedades a la misma capa, en el orden del proyecto, con la que se edita en su lugar (al final
 * si es nueva; si se revisa, reemplaza a su versión aprobada). Las que no pueden armar su vista se omiten: sin filas no
 * se pueden volver a contar (`omitidas`: los nombres de sus sub-ramas, para avisar).
 */
export function fuentesDeCapa(p: Proyecto, tablas: Record<string, Tabla>, liga: Liga, vista: Vista): { fuentes: FuenteConteo[]; omitidas: string[] } {
  const fuentes: FuenteConteo[] = []
  const omitidas: string[] = []
  let puesta = false
  for (const l of p.ligas) {
    if (l.id === liga.id) {
      fuentes.push(fuenteDeLiga(p, liga, vista))
      puesta = true
      continue
    }
    if (l.capa !== liga.capa || l.tipo !== 'propiedades' || !l.aprobada || !esResultadoConteo(l.aprobada.resultado)) continue
    try {
      fuentes.push(fuenteDeLiga(p, l, vistaDe(p, tablas, { subrama: l.subrama })))
    } catch {
      omitidas.push(p.subramas.find((s) => s.id === l.subrama)?.nombre ?? l.subrama)
    }
  }
  if (!puesta) fuentes.push(fuenteDeLiga(p, liga, vista))
  return { fuentes, omitidas }
}

/** Una fuente aprobada de la capa cuya tabla (o el modelo) cambió desde su aprobación, con su huella y llaves de hoy. */
export interface HermanaDesactualizada { liga: string; subrama: string; nombre: string; huellaDatos: string; llavesFilas: string[] }

/**
 * Las OTRAS fuentes aprobadas de la capa de `liga` que están desactualizadas: al aprobar `liga`, la capa se vuelve a
 * contar con su tabla actual (sin que nadie la haya revisado), así que hay que decirlo y pedir confirmación. Las que
 * no pueden armar su vista no están aquí (son las `omitidas` de fuentesDeCapa).
 */
export function hermanasDesactualizadas(p: Proyecto, tablas: Record<string, Tabla>, liga: Liga, huellaModelo: string): HermanaDesactualizada[] {
  const out: HermanaDesactualizada[] = []
  for (const l of p.ligas) {
    if (l.id === liga.id || l.capa !== liga.capa || l.tipo !== 'propiedades' || !l.aprobada || !esResultadoConteo(l.aprobada.resultado)) continue
    let vista: Vista
    try {
      vista = vistaDe(p, tablas, { subrama: l.subrama })
    } catch {
      continue
    }
    if (estadoLiga(l, vista, huellaModelo) !== 'desactualizada') continue
    out.push({
      liga: l.id,
      subrama: l.subrama,
      nombre: p.subramas.find((s) => s.id === l.subrama)?.nombre ?? l.subrama,
      huellaDatos: huellaDatos(vista, huellaModelo),
      llavesFilas: [...vista.llaves],
    })
  }
  return out
}

/**
 * Después de confirmar que las hermanas desactualizadas se cuentan con su tabla de hoy: su huella y sus llaves de fila
 * pasan a las de hoy, para que su aviso no siga diciendo que algo cambió, y guardan `resultado`, el de la capa recién
 * contada (el mismo que guarda la liga aprobada). Así, si después se borra la liga más reciente, el tablero cae en un
 * conteo que ya las incluye y que nombra a la borrada (se marca desactualizado), no en uno viejo sin aviso. Su fecha y
 * su autor se quedan.
 */
export function refrescarHermanas(p: Proyecto, hermanas: HermanaDesactualizada[], resultado: ResultadoConteo): Proyecto {
  if (!hermanas.length) return p
  const por = new Map(hermanas.map((h) => [h.liga, h]))
  return {
    ...p,
    ligas: p.ligas.map((l) => {
      const h = por.get(l.id)
      return h && l.aprobada
        ? ({ ...l, aprobada: { ...l.aprobada, huellaDatos: h.huellaDatos, llavesFilas: [...h.llavesFilas], resultado } } as Liga)
        : l
    }),
  }
}

/**
 * Todo aquello de lo que dependen las personas del proyecto, como lista de referencias: si ninguna cambió (mismos
 * objetos, en el mismo orden), las personas no pueden haber cambiado y no hace falta recalcularlas.
 */
export function entradasDePersonas(p: Proyecto, tablas: Record<string, Tabla>): unknown[] {
  return ligasDeConteo(p).flatMap((liga) => {
    const { sub, rama, madre, tabla } = partesDeFuente(p, tablas, liga)
    return [liga, sub, rama, madre, tabla]
  })
}

/** ¿Dos listas de personas dicen lo mismo? (para conservar la misma lista cuando un recálculo no cambia nada) */
export function mismasPersonas(a: RawPerson[], b: RawPerson[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  return a.every((x, i) => {
    const y = b[i]
    return x.llave === y.llave && x.grupo === y.grupo && x.edificio === y.edificio && x.nivel === y.nivel
      && x.nivelClave === y.nivelClave && x.flotante === y.flotante && x.tipoUso === y.tipoUso
      && x.vicerrectoria === y.vicerrectoria && x.direccion === y.direccion
      && x.espacios.length === y.espacios.length && x.espacios.every((g, j) => g === y.espacios[j])
  })
}

/** El resultado de la capa de conteo: el de la aprobación más reciente (por fecha; empate: la posterior en el proyecto). */
export function resultadoDeConteo(p: Proyecto): ResultadoConteo | null {
  let mejor: LigaConteoAprobada | null = null
  for (const l of ligasDeConteo(p)) if (!mejor || l.aprobada.fecha >= mejor.aprobada.fecha) mejor = l
  return mejor?.aprobada.resultado ?? null
}

/** Por qué el conteo vigente de la capa ya no cuadra con sus fuentes o con el modelo. */
export interface DesajusteConteo {
  /** sub-ramas (id) con que se contó que ya no son fuente (se borraron o se quitó su liga) */
  idas: string[]
  /** filas del conteo que solo venían de esas sub-ramas: ya no cuentan en el tablero */
  filasSinFuente: number
  /** fuentes aprobadas (id de sub-rama) que no entraron al conteo vigente */
  faltan: string[]
  /** niveles (clave) del conteo sin espacios en el modelo actual: sus personas no se pueden ubicar */
  nivelesSinGeometria: string[]
}

/**
 * El desajuste de la capa de conteo (null si cuadra o no hay conteo): todas sus ligas se ven desactualizadas y, al
 * volver a aprobar cualquiera, la capa se vuelve a contar. `espacios`: los del modelo actual con Edificio y Nivel
 * efectivos (null si todavía no se lee: los niveles no se revisan).
 */
export function desajusteConteo(p: Proyecto, espacios: EspacioConteo[] | null): DesajusteConteo | null {
  const r = resultadoDeConteo(p)
  if (!r) return null
  const actuales = new Set(ligasDeConteo(p).map((l) => l.subrama))
  const contadas = fuentesDelResultado(r)
  const idas = contadas.filter((s) => !actuales.has(s))
  const faltan = [...actuales].filter((s) => !contadas.includes(s))
  let filasSinFuente = 0
  if (idas.length) {
    for (const f of Object.values(r.filas)) if (f.nivel !== null && !f.subramas.some((s) => actuales.has(s))) filasSinFuente++
  }
  const sinGeo = espacios ? nivelesSinGeometria(r, espacios) : []
  if (!idas.length && !faltan.length && !sinGeo.length) return null
  return { idas, filasSinFuente, faltan, nivelesSinGeometria: sinGeo }
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** El motivo, en una línea: «Se quitó una sub-rama de la capa: 3 personas ya no cuentan; …». */
export function textoDesajuste(d: DesajusteConteo, nombres: Map<string, string>): string {
  const partes: string[] = []
  if (d.idas.length) {
    const quien = d.idas.length === 1 ? 'una sub-rama' : `${d.idas.length} sub-ramas`
    partes.push(
      `Se quitó ${quien} de la capa${d.filasSinFuente ? `: ${plural(d.filasSinFuente, 'persona ya no cuenta', 'personas ya no cuentan')}` : ''}`,
    )
  }
  if (d.faltan.length) {
    partes.push(`${d.faltan.length === 1 ? 'No entra' : 'No entran'} al conteo vigente: ${d.faltan.map((s) => `«${nombres.get(s) ?? s}»`).join(', ')}`)
  }
  if (d.nivelesSinGeometria.length) {
    const n = d.nivelesSinGeometria.length
    partes.push(`${plural(n, 'nivel', 'niveles')} del conteo ya no ${n === 1 ? 'existe' : 'existen'} en el modelo`)
  }
  return partes.join('; ')
}

/** Las personas de la capa de conteo del proyecto ([] sin ligas aprobadas). */
export function personasDelProyecto(p: Proyecto, tablas: Record<string, Tabla>): RawPerson[] {
  const r = resultadoDeConteo(p)
  return r ? personasDeConteo(r, fuentesDeConteo(p, tablas)) : []
}

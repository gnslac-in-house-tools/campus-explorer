// Personas de la capa de conteo («Empleados»): una por fila del resultado aprobado que tiene nivel. El tablero usa el
// resultado APROBADO (como la capa «Espacios»), no un recálculo en vivo; de las vistas actuales solo se leen el tipo de
// uso, la vicerrectoría y la dirección de cada fila. Motor puro: sin React ni store.
import type { RawPerson } from '../types.ts'
import type { FuenteConteo, ResultadoConteo } from './ligaConteo.ts'
import type { Liga, Proyecto } from './proyecto.ts'
import { vistaDe, type Vista } from './recetas.ts'
import type { Tabla } from './tabla.ts'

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
 * la clave). Grupo: el nombre de la primera sub-rama de la fila en el orden de `fuentes` ('' si ninguna está). Tipo de
 * uso, vicerrectoría y dirección: los de la fila en la vista de esa fuente, según los roles de su liga ('' si no hay
 * rol o la fila ya no está en la vista).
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
    const rol = k >= 0 ? roles[k] : null
    out.push({
      llave,
      grupo: k >= 0 ? fuentes[k].nombre : '',
      edificio: conNombres ? valores.Edificio : (partes[0] ?? ''),
      nivel: conNombres ? valores.Nivel : (partes[1] ?? ''),
      nivelClave: fila.nivel,
      flotante: fila.flotante,
      tipoUso: rol?.tipoUso.get(llave) ?? '',
      vicerrectoria: rol?.vicerrectoria.get(llave) ?? '',
      direccion: rol?.direccion.get(llave) ?? '',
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

/** Las ligas aprobadas a la capa de conteo, en el orden del proyecto. */
function ligasDeConteo(p: Proyecto): LigaConteoAprobada[] {
  const capa = capaConteo(p)
  if (capa === null) return []
  return p.ligas.filter(
    (l): l is LigaConteoAprobada => l.capa === capa && !!l.aprobada && esResultadoConteo(l.aprobada.resultado),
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

/** La fuente de una liga con la vista dada: nombre de su sub-rama y columna llave de fila de su madre. */
export function fuenteDeLiga(p: Proyecto, liga: Liga, vista: Vista): FuenteConteo {
  const sub = p.subramas.find((s) => s.id === liga.subrama)
  const rama = sub && p.ramas.find((r) => r.id === sub.rama)
  const madre = rama && p.madres.find((m) => m.id === rama.madre)
  return { subrama: liga.subrama, nombre: sub?.nombre ?? liga.subrama, vista, liga, columnaLlaveFila: madre?.llaveFila ?? undefined }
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

/** Las personas de la capa de conteo del proyecto ([] sin ligas aprobadas). */
export function personasDelProyecto(p: Proyecto, tablas: Record<string, Tabla>): RawPerson[] {
  const r = resultadoDeConteo(p)
  return r ? personasDeConteo(r, fuentesDeConteo(p, tablas)) : []
}

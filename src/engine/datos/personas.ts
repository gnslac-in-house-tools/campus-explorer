// Personas de la capa de conteo («Empleados»): una por fila del resultado aprobado que tiene nivel. El tablero usa el
// resultado APROBADO (como la capa «Espacios»), no un recálculo en vivo; de las vistas actuales solo se leen el tipo de
// uso, la vicerrectoría y la dirección de cada fila. Motor puro: sin React ni store.
import type { RawPerson } from '../types.ts'
import type { FuenteConteo, ResultadoConteo } from './ligaConteo.ts'
import type { Liga, Proyecto } from './proyecto.ts'
import { vistaDe } from './recetas.ts'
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

/**
 * Las fuentes de la capa de conteo: una por liga aprobada, con la vista actual de su sub-rama. Una vista que no se
 * puede armar (tabla sin leer, receta rota) se omite.
 */
export function fuentesDeConteo(p: Proyecto, tablas: Record<string, Tabla>): FuenteConteo[] {
  const out: FuenteConteo[] = []
  for (const liga of ligasDeConteo(p)) {
    const sub = p.subramas.find((s) => s.id === liga.subrama)
    const rama = sub && p.ramas.find((r) => r.id === sub.rama)
    const madre = rama && p.madres.find((m) => m.id === rama.madre)
    try {
      const vista = vistaDe(p, tablas, { subrama: liga.subrama })
      out.push({ subrama: liga.subrama, nombre: sub?.nombre ?? liga.subrama, vista, liga, columnaLlaveFila: madre?.llaveFila ?? undefined })
    } catch {
      // la fuente se omite: sus filas cuentan igual (están en el resultado aprobado), sin grupo ni roles
    }
  }
  return out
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

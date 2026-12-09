// Área útil por edificio y nivel (un Excel en la carpeta, p. ej. el resumen que sale de la capa «Área útil» de Rhino)
// y la densidad que la usa: m² de área útil ÷ puestos. El área útil solo existe por nivel completo: no se reparte por
// categoría ni por equipo. Motor puro.
import { proponerNormalizacion } from './datos/normalizar.ts'

export interface FilaAreaUtil {
  edificio: string
  nivel: string
  area: number
}

const plegar = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** ¿El nombre de archivo es el del área útil? («…Area_util.xlsx», «área útil.xlsx», «area-util.xlsx»). */
export const esArchivoAreaUtil = (nombre: string): boolean =>
  /\.xlsx$/i.test(nombre) && /area[\s_-]*util/.test(plegar(nombre))

/** La hoja preferida si el libro la trae; si no, la primera cuyos encabezados sirvan (ver `filasAreaUtil`). */
export const HOJA_AREA_UTIL = 'Resumen por nivel'

const numero = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const t = String(v ?? '').trim().replace(/,/g, '')
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null
  return parseFloat(t)
}

/**
 * Filas de una hoja (la primera fila con «Edificio» y «Nivel» son los encabezados; el área es la primera columna cuyo
 * encabezado dice «área»). Las filas de total («TOTAL GENERAL») y las vacías no cuentan; un mismo edificio y nivel
 * repetido se suma. null si la hoja no tiene esos encabezados.
 */
export function filasAreaUtil(hoja: unknown[][]): FilaAreaUtil[] | null {
  const i = hoja.findIndex((f) => {
    const h = f.map((c) => plegar(String(c ?? '')))
    return h.includes('edificio') && h.includes('nivel') && h.some((x) => x.startsWith('area'))
  })
  if (i < 0) return null
  const h = hoja[i].map((c) => plegar(String(c ?? '')))
  const cE = h.indexOf('edificio')
  const cN = h.indexOf('nivel')
  const cA = h.findIndex((x) => x.startsWith('area'))
  const suma = new Map<string, FilaAreaUtil>()
  for (const f of hoja.slice(i + 1)) {
    const edificio = String(f[cE] ?? '').trim()
    const nivel = String(f[cN] ?? '').trim()
    const area = numero(f[cA])
    if (!edificio || !nivel || area === null || plegar(edificio).startsWith('total')) continue
    const k = `${edificio}|${nivel}`
    const x = suma.get(k)
    if (x) x.area += area
    else suma.set(k, { edificio, nivel, area })
  }
  return [...suma.values()]
}

export interface AreaUtilLigada {
  fuente: string
  /** nivelClave del modelo («edificio|nivel») → m² de área útil. */
  porNivel: Map<string, number>
  /** Filas del Excel cuyo edificio y nivel no están en el modelo. */
  sinPareja: FilaAreaUtil[]
}

/** Liga las filas con los niveles del modelo; los nombres se normalizan como en la liga de personas («Edificio 6» → «6», 3 → N3). */
export function ligarAreaUtil(fuente: string, filas: FilaAreaUtil[], espacios: { edificio: string; nivel: string }[]): AreaUtilLigada {
  const claves = new Set(espacios.map((s) => `${s.edificio}|${s.nivel}`))
  const nE = proponerNormalizacion(filas.map((f) => f.edificio), espacios.map((s) => s.edificio))
  const nN = proponerNormalizacion(filas.map((f) => f.nivel), espacios.map((s) => s.nivel))
  const porNivel = new Map<string, number>()
  const sinPareja: FilaAreaUtil[] = []
  for (const f of filas) {
    const k = `${nE[f.edificio] ?? f.edificio}|${nN[f.nivel] ?? f.nivel}`
    if (claves.has(k)) porNivel.set(k, (porNivel.get(k) ?? 0) + f.area)
    else sinPareja.push(f)
  }
  return { fuente, porNivel, sinPareja }
}

export interface DensidadUtil {
  /** m² de área útil de los niveles visibles. */
  areaUtil: number
  /** Puestos visibles en niveles con área útil (el divisor). */
  puestos: number
  /** Puestos visibles en niveles sin área útil: no entran a la cuenta. */
  puestosSinUtil: number
  /** Niveles visibles con puestos y sin área útil («edificio|nivel»). */
  nivelesSinUtil: string[]
  /** Algún nivel visible no está completo (filtro de categoría, equipo, búsqueda…): el área útil no se puede repartir. */
  parcial: boolean
}

/** La densidad con área útil sobre los espacios visibles; `todos` = todos los espacios del modelo (para saber si un nivel está completo). */
export function densidadUtil(
  vis: { nivelClave: string; puestos: number }[],
  todos: { nivelClave: string }[],
  porNivel: Map<string, number>,
): DensidadUtil {
  const nVis = new Map<string, number>()
  for (const s of vis) nVis.set(s.nivelClave, (nVis.get(s.nivelClave) ?? 0) + 1)
  const nTodos = new Map<string, number>()
  for (const s of todos) nTodos.set(s.nivelClave, (nTodos.get(s.nivelClave) ?? 0) + 1)
  let areaUtil = 0
  let parcial = false
  for (const [k, n] of nVis) {
    areaUtil += porNivel.get(k) ?? 0
    if (n < (nTodos.get(k) ?? 0)) parcial = true
  }
  let puestos = 0
  let puestosSinUtil = 0
  const sin = new Set<string>()
  for (const s of vis) {
    if (porNivel.has(s.nivelClave)) puestos += s.puestos
    else if (s.puestos) {
      puestosSinUtil += s.puestos
      sin.add(s.nivelClave)
    }
  }
  return { areaUtil, puestos, puestosSinUtil, nivelesSinUtil: [...sin].sort(), parcial }
}

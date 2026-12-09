// Área útil por edificio y nivel (siempre del modelo: las curvas de la capa «Área útil» del .3dm) y la densidad que la
// usa: m² de área útil ÷ puestos. El área útil solo existe por nivel completo: no se reparte por
// categoría ni por equipo. Motor puro.
import { proponerNormalizacion } from './datos/normalizar.ts'

export interface FilaAreaUtil {
  edificio: string
  nivel: string
  area: number
}

const plegar = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/**
 * ¿Es una curva de área útil? Por su User Text «Tipo» = «Área útil» o por su capa (la capa o la última parte de su ruta).
 * Va por Tipo además de la capa porque en los modelos hay curvas de área útil que quedaron en otra capa.
 */
export function esCurvaAreaUtil(capa: string, tipo: string | undefined): boolean {
  const util = (x: string) => /^area[\s_-]*util$/.test(plegar(x))
  return util(tipo ?? '') || util(capa.split('::').pop() ?? '')
}

/** Une las filas de un mismo edificio y nivel (sumando su área). */
export function sumarFilas(filas: FilaAreaUtil[]): FilaAreaUtil[] {
  const suma = new Map<string, FilaAreaUtil>()
  for (const f of filas) {
    const k = `${f.edificio}|${f.nivel}`
    const x = suma.get(k)
    if (x) x.area += f.area
    else suma.set(k, { ...f })
  }
  return [...suma.values()]
}

export interface AreaUtilLigada {
  fuente: string
  /** nivelClave del modelo («edificio|nivel») → m² de área útil. */
  porNivel: Map<string, number>
  /** Filas cuyo edificio y nivel no están en el modelo. */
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

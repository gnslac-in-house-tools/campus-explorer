// Qué cambió entre la versión activa de una entrada (el .3dm o el Excel de una madre) y la que acaba de llegar: lo que
// lee el reporte de scripts/llegada.ts antes de reemplazar nada. Motor puro: sin archivos ni React.
import type { RawSpace } from '../types.ts'
import type { FilaAreaUtil } from '../areaUtil.ts'
import type { Tabla } from './tabla.ts'

/** Campos del User Text cuyo reparto de valores se reporta (cuántos espacios hay con cada valor, antes y después). */
export const CAMPOS_CONTEO = ['Categoría', 'Vicerrectoría', 'Dirección', 'CD Directivo', 'Reservable', 'Validación']

const VACIO = '(vacío)'
const MAX_EJEMPLOS = 5
const TOLERANCIA_M2 = 0.01

export interface EspacioRef { guid: string; id: string }
export interface Ejemplo { id: string; antes: string; despues: string }
export interface Conteo { valor: string; antes: number; despues: number }

export interface DifModelo {
  espacios: { antes: number; despues: number }
  /** guid nuevo con un ID que no estaba */
  agregados: EspacioRef[]
  /** guid que ya no está y cuyo ID tampoco */
  quitados: EspacioRef[]
  /** guid nuevo con un ID que ya estaba (el objeto se rehízo en Rhino): pierde lo que estaba ligado a su guid */
  rehechos: EspacioRef[]
  /** espacios con el mismo guid y algún cambio (User Text o geometría) */
  cambiados: number
  /** campo → espacios (mismo guid) en los que cambió */
  porCampo: Record<string, number>
  ejemplos: Record<string, Ejemplo[]>
  /** espacios (mismo guid) cuya área o altura cambió */
  geometria: number
  /** campo de CAMPOS_CONTEO → los valores cuyo conteo cambió */
  conteos: Record<string, Conteo[]>
  /** espacios con «Por validar» en su ID */
  porValidar: { antes: number; despues: number }
  idsDuplicados: { antes: number; despues: number }
  sinGeometria: { antes: number; despues: number }
  areaUtil: { antes: number; despues: number; niveles: { clave: string; antes: number; despues: number }[] }
}

const idDe = (s: RawSpace) => s.attrs['ID'] ?? ''
const visibles = (attrs: Record<string, string>) => Object.keys(attrs).filter((k) => !k.startsWith('__'))
const r2 = (x: number) => Math.round(x * 100) / 100

function duplicados(spaces: RawSpace[]): number {
  const n = new Map<string, number>()
  for (const s of spaces) if (idDe(s)) n.set(idDe(s), (n.get(idDe(s)) ?? 0) + 1)
  let k = 0
  for (const v of n.values()) if (v > 1) k += v
  return k
}

function reparto(spaces: RawSpace[], campo: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of spaces) {
    const v = s.attrs[campo] || VACIO
    m.set(v, (m.get(v) ?? 0) + 1)
  }
  return m
}

function areaPorNivel(filas: FilaAreaUtil[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const f of filas) m.set(`${f.edificio}|${f.nivel}`, (m.get(`${f.edificio}|${f.nivel}`) ?? 0) + f.area)
  return m
}

export function difModelo(antes: RawSpace[], despues: RawSpace[], areaAntes: FilaAreaUtil[] = [], areaDespues: FilaAreaUtil[] = []): DifModelo {
  const porGuidAntes = new Map(antes.map((s) => [s.guid, s]))
  const porGuidDespues = new Map(despues.map((s) => [s.guid, s]))
  const nuevos = despues.filter((s) => !porGuidAntes.has(s.guid))
  const idos = antes.filter((s) => !porGuidDespues.has(s.guid))
  const idsIdos = new Set(idos.map(idDe))
  const idsNuevos = new Set(nuevos.map(idDe))
  const ref = (s: RawSpace): EspacioRef => ({ guid: s.guid, id: idDe(s) })

  const porCampo: Record<string, number> = {}
  const ejemplos: Record<string, Ejemplo[]> = {}
  let cambiados = 0
  let geometria = 0
  for (const d of despues) {
    const a = porGuidAntes.get(d.guid)
    if (!a) continue
    let cambio = false
    for (const k of new Set([...visibles(a.attrs), ...visibles(d.attrs)])) {
      const va = a.attrs[k] ?? ''
      const vd = d.attrs[k] ?? ''
      if (va === vd) continue
      cambio = true
      porCampo[k] = (porCampo[k] ?? 0) + 1
      const lista = (ejemplos[k] ??= [])
      if (lista.length < MAX_EJEMPLOS) lista.push({ id: idDe(d) || idDe(a), antes: va, despues: vd })
    }
    if (Math.abs(a.area - d.area) > TOLERANCIA_M2 || Math.abs(a.h - d.h) > TOLERANCIA_M2 || Math.abs(a.z0 - d.z0) > TOLERANCIA_M2) {
      cambio = true
      geometria++
    }
    if (cambio) cambiados++
  }

  const conteos: Record<string, Conteo[]> = {}
  for (const campo of CAMPOS_CONTEO) {
    const ra = reparto(antes, campo)
    const rd = reparto(despues, campo)
    const lista: Conteo[] = []
    for (const valor of new Set([...ra.keys(), ...rd.keys()])) {
      const x = ra.get(valor) ?? 0
      const y = rd.get(valor) ?? 0
      if (x !== y) lista.push({ valor, antes: x, despues: y })
    }
    if (lista.length) conteos[campo] = lista.sort((p, q) => Math.abs(q.despues - q.antes) - Math.abs(p.despues - p.antes))
  }

  const ua = areaPorNivel(areaAntes)
  const ud = areaPorNivel(areaDespues)
  const niveles: DifModelo['areaUtil']['niveles'] = []
  for (const clave of new Set([...ua.keys(), ...ud.keys()])) {
    const x = r2(ua.get(clave) ?? 0)
    const y = r2(ud.get(clave) ?? 0)
    if (Math.abs(x - y) > TOLERANCIA_M2) niveles.push({ clave, antes: x, despues: y })
  }
  const suma = (m: Map<string, number>) => r2([...m.values()].reduce((s, v) => s + v, 0))
  const porValidar = (xs: RawSpace[]) => xs.filter((s) => /por\s*validar/i.test(idDe(s))).length

  return {
    espacios: { antes: antes.length, despues: despues.length },
    agregados: nuevos.filter((s) => !idsIdos.has(idDe(s))).map(ref),
    quitados: idos.filter((s) => !idsNuevos.has(idDe(s))).map(ref),
    rehechos: nuevos.filter((s) => idsIdos.has(idDe(s))).map(ref),
    cambiados,
    porCampo,
    ejemplos,
    geometria,
    conteos,
    porValidar: { antes: porValidar(antes), despues: porValidar(despues) },
    idsDuplicados: { antes: duplicados(antes), despues: duplicados(despues) },
    sinGeometria: { antes: antes.filter((s) => s.sinGeometria).length, despues: despues.filter((s) => s.sinGeometria).length },
    areaUtil: { antes: suma(ua), despues: suma(ud), niveles },
  }
}

export interface DifTabla {
  columnasNuevas: string[]
  columnasQuitadas: string[]
  filas: { antes: number; despues: number }
  /** por llave de fila */
  agregadas: number
  quitadas: number
  cambiadas: number
  /** columna (de las que siguen) → filas en que cambió */
  porColumna: Record<string, number>
  /** filas de la versión nueva cuya llave se repite (cuentan todas las repetidas menos una) */
  llavesDuplicadas: number
}

/** Compara dos versiones de una tabla por su columna llave (la primera fila con cada llave). */
export function difTabla(antes: Tabla, despues: Tabla, llave: string): DifTabla {
  const indice = (t: Tabla) => {
    const j = t.columnas.indexOf(llave)
    if (j < 0) throw new Error(`La tabla no tiene la columna llave «${llave}»`)
    const m = new Map<string, string[]>()
    let dup = 0
    for (const f of t.filas) {
      const k = f[j] ?? ''
      if (m.has(k)) dup++
      else m.set(k, f)
    }
    return { m, dup }
  }
  const a = indice(antes)
  const d = indice(despues)
  const comunes = despues.columnas.filter((c) => antes.columnas.includes(c) && c !== llave)
  const porColumna: Record<string, number> = {}
  let cambiadas = 0
  for (const [k, fd] of d.m) {
    const fa = a.m.get(k)
    if (!fa) continue
    let cambio = false
    for (const c of comunes) {
      if ((fa[antes.columnas.indexOf(c)] ?? '') === (fd[despues.columnas.indexOf(c)] ?? '')) continue
      porColumna[c] = (porColumna[c] ?? 0) + 1
      cambio = true
    }
    if (cambio) cambiadas++
  }
  return {
    columnasNuevas: despues.columnas.filter((c) => !antes.columnas.includes(c)),
    columnasQuitadas: antes.columnas.filter((c) => !despues.columnas.includes(c)),
    filas: { antes: antes.filas.length, despues: despues.filas.length },
    agregadas: [...d.m.keys()].filter((k) => !a.m.has(k)).length,
    quitadas: [...a.m.keys()].filter((k) => !d.m.has(k)).length,
    cambiadas,
    porColumna,
    llavesDuplicadas: d.dup,
  }
}

export interface CorreccionPerdida { guid: string; id: string; campo: string; nuestro: string; llega: string }

/**
 * Las correcciones que hicimos sobre el original del cliente (lo que el activo cambió respecto a `original`, por guid)
 * y que la entrega nueva no trae: hay que volver a aplicarlas o pedir que las incorporen en su archivo.
 */
export function correccionesPerdidas(original: RawSpace[], activo: RawSpace[], llegada: RawSpace[]): CorreccionPerdida[] {
  const orig = new Map(original.map((s) => [s.guid, s]))
  const nueva = new Map(llegada.map((s) => [s.guid, s]))
  const out: CorreccionPerdida[] = []
  for (const s of activo) {
    const o = orig.get(s.guid)
    if (!o) continue
    for (const k of visibles(s.attrs)) {
      const nuestro = s.attrs[k] ?? ''
      if ((o.attrs[k] ?? '') === nuestro) continue
      const llega = nueva.get(s.guid)?.attrs[k] ?? ''
      if (llega !== nuestro) out.push({ guid: s.guid, id: idDe(s), campo: k, nuestro, llega })
    }
  }
  return out
}

// Recetas: madre → rama (columnas) → sub-rama (filas). Funciones puras; la madre nunca se modifica.
import type { FiltroColumna, Proyecto, Rama, Subrama } from './proyecto.ts'
import type { Tabla } from './tabla.ts'

export interface Vista {
  tabla: Tabla
  /** Valor de llaveFila por fila (o índice 1-based como texto). */
  llaves: string[]
  /** Columnas pedidas por una receta que ya no existen en el Excel. */
  faltantes: string[]
}

const sinRepetir = (a: string[], b: string[]): string[] => [...new Set([...a, ...b])]

export function vistaMadre(t: Tabla, llaveFila: string | null): Vista {
  const i = llaveFila === null ? -1 : t.columnas.indexOf(llaveFila)
  const llaves = i >= 0 ? t.filas.map((f) => f[i]) : t.filas.map((_, k) => String(k + 1))
  const faltantes = llaveFila !== null && i < 0 ? [llaveFila] : []
  return { tabla: t, llaves, faltantes }
}

export function aplicarRama(v: Vista, r: Rama): Vista {
  const idx: number[] = []
  const faltantes: string[] = []
  for (const c of r.columnas) {
    const i = v.tabla.columnas.indexOf(c)
    if (i >= 0) idx.push(i)
    else faltantes.push(c)
  }
  const tabla: Tabla = {
    columnas: idx.map((i) => v.tabla.columnas[i]),
    filas: v.tabla.filas.map((f) => idx.map((i) => f[i])),
  }
  return { tabla, llaves: v.llaves, faltantes: sinRepetir(v.faltantes, faltantes) }
}

const filtra = (f: FiltroColumna): boolean => f.valores.length > 0 || f.vacias

export function aplicarSubrama(v: Vista, s: Subrama): Vista {
  const activos: { i: number; valores: Set<string>; vacias: boolean }[] = []
  const faltantes: string[] = []
  for (const [col, f] of Object.entries(s.filtros)) {
    const i = v.tabla.columnas.indexOf(col)
    if (i < 0) faltantes.push(col)
    else if (filtra(f)) activos.push({ i, valores: new Set(f.valores), vacias: f.vacias })
  }
  const ocultas = new Set(s.filasOcultas)
  const filas: string[][] = []
  const llaves: string[] = []
  v.tabla.filas.forEach((fila, k) => {
    if (ocultas.has(v.llaves[k])) return
    const pasa = activos.every(({ i, valores, vacias }) => (fila[i] === '' ? vacias : valores.has(fila[i])))
    if (!pasa) return
    filas.push(fila)
    llaves.push(v.llaves[k])
  })
  return { tabla: { columnas: v.tabla.columnas, filas }, llaves, faltantes: sinRepetir(v.faltantes, faltantes) }
}

export function vistaDe(
  p: Proyecto,
  tablas: Record<string, Tabla>,
  nodo: { madre?: string; rama?: string; subrama?: string },
): Vista {
  let sub: Subrama | undefined
  let rama: Rama | undefined
  let madreId: string | undefined = nodo.madre
  if (nodo.subrama !== undefined) {
    sub = p.subramas.find((x) => x.id === nodo.subrama)
    if (!sub) throw new Error(`No existe la sub-rama «${nodo.subrama}» en el proyecto`)
    rama = p.ramas.find((x) => x.id === sub!.rama)
    if (!rama) throw new Error(`No existe la rama «${sub.rama}» de la sub-rama «${sub.nombre}»`)
  } else if (nodo.rama !== undefined) {
    rama = p.ramas.find((x) => x.id === nodo.rama)
    if (!rama) throw new Error(`No existe la rama «${nodo.rama}» en el proyecto`)
  }
  if (rama) madreId = rama.madre
  if (madreId === undefined) throw new Error('Falta indicar la madre, la rama o la sub-rama')
  const madre = p.madres.find((x) => x.id === madreId)
  if (!madre) throw new Error(`No existe la tabla madre «${madreId}» en el proyecto`)
  const tabla = tablas[madre.id]
  if (!tabla) throw new Error(`La tabla madre «${madre.id}» (${madre.archivo}, hoja «${madre.hoja}») no está cargada`)
  let v = vistaMadre(tabla, madre.llaveFila)
  if (rama) v = aplicarRama(v, rama)
  if (sub) v = aplicarSubrama(v, sub)
  return v
}

export function valoresDistintos(v: Vista, columna: string): { valor: string; n: number }[] {
  const i = v.tabla.columnas.indexOf(columna)
  if (i < 0) return []
  const cuenta = new Map<string, number>()
  for (const f of v.tabla.filas) cuenta.set(f[i], (cuenta.get(f[i]) ?? 0) + 1)
  return [...cuenta.entries()]
    .map(([valor, n]) => ({ valor, n }))
    .sort((a, b) => b.n - a.n || (a.valor < b.valor ? -1 : a.valor > b.valor ? 1 : 0))
}

export function vaciasPorColumna(v: Vista): Record<string, number> {
  const r: Record<string, number> = {}
  v.tabla.columnas.forEach((c, i) => {
    r[c] = v.tabla.filas.filter((f) => f[i] === '').length
  })
  return r
}

export function diffLlaves(antes: string[], ahora: string[]): { nuevas: string[]; idas: string[] } {
  const a = new Set(antes)
  const b = new Set(ahora)
  return { nuevas: ahora.filter((k) => !a.has(k)), idas: antes.filter((k) => !b.has(k)) }
}

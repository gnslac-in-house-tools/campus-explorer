// Filtros puestos en las hojas de un Excel (filtros de tabla y autofiltros de hoja), para copiarlos a sub-ramas.
// Solo se leen los filtros: las filas de esas hojas no se usan, y la madre se sigue leyendo completa, sin filtrar.
// Motor puro: sin React ni DOM (el XML se lee con expresiones simples, porque Node no tiene DOMParser).
import * as XLSX from 'xlsx'
import type { FiltroColumna } from './proyecto.ts'
import type { Vista } from './recetas.ts'

/** Filtro de lista de valores de una columna (lo único que se copia). */
export interface FiltroHoja { columna: string; valores: string[]; vacias: boolean }
/** Un filtro que la app no maneja: «mayor que», «contiene», por color, por fecha, los 10 mejores… */
export interface FiltroNoSoportado { columna: string; tipo: string }
export interface HojaConFiltros {
  hoja: string
  /** Nombre de la tabla de Excel; null si es el autofiltro de la hoja. */
  tabla: string | null
  filtros: FiltroHoja[]
  noSoportados: FiltroNoSoportado[]
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const desescapar = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTIDADES[e.toLowerCase()],
  )
const atributo = (etiqueta: string, nombre: string): string | null => {
  const m = new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)
  return m ? desescapar(m[1]) : null
}
/** Junta «xl/worksheets/» con «../tables/table1.xml» → «xl/tables/table1.xml». */
const resolver = (base: string, destino: string): string => {
  if (destino.startsWith('/')) return destino.slice(1)
  const partes = base.split('/').slice(0, -1)
  for (const p of destino.split('/')) {
    if (p === '..') partes.pop()
    else if (p !== '.') partes.push(p)
  }
  return partes.join('/')
}
const relaciones = (xml: string | null): Map<string, string> => {
  const m = new Map<string, string>()
  for (const r of xml?.match(/<Relationship\b[^>]*>/g) ?? []) {
    const id = atributo(r, 'Id')
    const t = atributo(r, 'Target')
    if (id && t) m.set(id, t)
  }
  return m
}
const rels = (ruta: string): string => {
  const i = ruta.lastIndexOf('/')
  return `${ruta.slice(0, i)}/_rels/${ruta.slice(i + 1)}.rels`
}

/** Los filterColumn de un <autoFilter>, con el nombre de su columna. */
function leerAutoFiltro(xml: string, nombreColumna: (colId: number) => string): Pick<HojaConFiltros, 'filtros' | 'noSoportados'> {
  const filtros: FiltroHoja[] = []
  const noSoportados: FiltroNoSoportado[] = []
  const af = /<autoFilter\b[^>]*?(?:\/>|>([\s\S]*?)<\/autoFilter>)/.exec(xml)
  for (const m of (af?.[1] ?? '').matchAll(/<filterColumn\b([^>]*?)(?:\/>|>([\s\S]*?)<\/filterColumn>)/g)) {
    const columna = nombreColumna(Number(atributo(m[1], 'colId') ?? -1))
    const cuerpo = m[2] ?? ''
    const lista = /<filters\b([^>]*?)(?:\/>|>([\s\S]*?)<\/filters>)/.exec(cuerpo)
    if (!lista) {
      const tipo = /<(\w+)/.exec(cuerpo)?.[1] ?? 'desconocido'
      noSoportados.push({ columna, tipo })
      continue
    }
    if (/<dateGroupItem\b/.test(lista[2] ?? '')) {
      noSoportados.push({ columna, tipo: 'dateGroupItem' })
      continue
    }
    const valores = [...(lista[2] ?? '').matchAll(/<filter\b([^>]*)\/?>/g)].map((f) => (atributo(f[0], 'val') ?? '').trim())
    const vacias = atributo(`<x${lista[1]}>`, 'blank') === '1' || atributo(`<x${lista[1]}>`, 'blank') === 'true'
    filtros.push({ columna, valores: [...new Set(valores.filter((v) => v !== ''))], vacias })
  }
  return { filtros, noSoportados }
}

/**
 * Lee los filtros de las hojas a partir de los archivos internos del libro (rutas como «xl/workbook.xml»).
 * `celda(hoja, fila, columna)` da el texto de una celda (0-based): sirve para el encabezado de un autofiltro de hoja.
 */
export function filtrosDeArchivos(
  leer: (ruta: string) => string | null,
  celda: (hoja: string, fila: number, columna: number) => string,
): HojaConFiltros[] {
  const libro = leer('xl/workbook.xml')
  if (!libro) return []
  const relLibro = relaciones(leer('xl/_rels/workbook.xml.rels'))
  const out: HojaConFiltros[] = []
  for (const s of libro.match(/<sheet\b[^>]*>/g) ?? []) {
    const hoja = atributo(s, 'name')
    const destino = relLibro.get(atributo(s, 'r:id') ?? '')
    if (!hoja || !destino) continue
    const ruta = resolver('xl/workbook.xml', destino)
    const xml = leer(ruta)
    if (!xml) continue

    // filtros de tabla (una hoja puede tener varias tablas)
    const relHoja = relaciones(leer(rels(ruta)))
    for (const tp of xml.match(/<tablePart\b[^>]*>/g) ?? []) {
      const dt = relHoja.get(atributo(tp, 'r:id') ?? '')
      const tx = dt ? leer(resolver(ruta, dt)) : null
      if (!tx) continue
      const columnas = (tx.match(/<tableColumn\b[^>]*>/g) ?? []).map((c) => (atributo(c, 'name') ?? '').trim())
      const r = leerAutoFiltro(tx, (i) => columnas[i] ?? `Columna ${i + 1}`)
      if (r.filtros.length || r.noSoportados.length) out.push({ hoja, tabla: atributo(/<table\b[^>]*>/.exec(tx)?.[0] ?? '', 'displayName'), ...r })
    }

    // autofiltro de la hoja (fuera de una tabla): el encabezado es la primera fila de su rango
    const af = /<autoFilter\b[^>]*>/.exec(xml)?.[0]
    const ref = af ? atributo(af, 'ref') : null
    if (ref) {
      const inicio = XLSX.utils.decode_range(ref).s
      const r = leerAutoFiltro(xml, (i) => celda(hoja, inicio.r, inicio.c + i).trim() || `Columna ${inicio.c + i + 1}`)
      if (r.filtros.length || r.noSoportados.length) out.push({ hoja, tabla: null, ...r })
    }
  }
  return out
}

/** Los filtros de las hojas de un .xlsx (bytes del archivo). */
export function filtrosDeLibro(bytes: ArrayBuffer): HojaConFiltros[] {
  const wb = XLSX.read(new Uint8Array(bytes), { type: 'array', bookFiles: true })
  const archivos = (wb as unknown as { files?: Record<string, { content?: Uint8Array }> }).files ?? {}
  const dec = new TextDecoder()
  const leer = (ruta: string) => {
    const f = archivos[ruta] ?? archivos[`/${ruta}`]
    return f?.content ? dec.decode(f.content) : null
  }
  return filtrosDeArchivos(leer, (hoja, fila, col) => {
    const c = wb.Sheets[hoja]?.[XLSX.utils.encode_cell({ r: fila, c: col })] as XLSX.CellObject | undefined
    return c ? String(c.w ?? c.v ?? '') : ''
  })
}

export interface SubramaDeHoja {
  filtros: Record<string, FiltroColumna>
  /** Columnas filtradas en la hoja que la rama no tiene: esos filtros no se copian. */
  sinColumna: string[]
  /** Valores del filtro que no aparecen en esa columna de la rama. */
  sinCoincidir: { columna: string; valores: string[] }[]
  noSoportados: FiltroNoSoportado[]
}

/**
 * Pasa los filtros de una hoja a filtros de sub-rama sobre la vista de una rama. Como en Excel, el valor se compara
 * sin distinguir mayúsculas ni espacios de los extremos, y se guarda con el texto que tiene la rama.
 */
export function aSubrama(h: HojaConFiltros, rama: Vista): SubramaDeHoja {
  const filtros: Record<string, FiltroColumna> = {}
  const sinColumna: string[] = []
  const sinCoincidir: SubramaDeHoja['sinCoincidir'] = []
  const norm = (s: string) => s.trim().toLocaleLowerCase('es')
  for (const f of h.filtros) {
    const i = rama.tabla.columnas.findIndex((c) => norm(c) === norm(f.columna))
    if (i < 0) {
      sinColumna.push(f.columna)
      continue
    }
    const presentes = new Map<string, string>()
    for (const fila of rama.tabla.filas) if (fila[i] !== '' && !presentes.has(norm(fila[i]))) presentes.set(norm(fila[i]), fila[i])
    const valores: string[] = []
    const faltan: string[] = []
    for (const v of f.valores) {
      const real = presentes.get(norm(v))
      if (real !== undefined) valores.push(real)
      else faltan.push(v)
    }
    // los que no aparecen se quedan como vienen (no dejan pasar nada): así un filtro nunca queda vacío por error,
    // que dejaría pasar todas las filas
    filtros[rama.tabla.columnas[i]] = { valores: [...new Set([...valores, ...faltan])], vacias: f.vacias }
    if (faltan.length) sinCoincidir.push({ columna: rama.tabla.columnas[i], valores: faltan })
  }
  return { filtros, sinColumna, sinCoincidir, noSoportados: h.noSoportados }
}

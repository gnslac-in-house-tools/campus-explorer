// Lectura de una hoja de Excel como texto mostrado. Motor puro: sin React ni DOM.
import * as XLSX from 'xlsx'

export interface Tabla { columnas: string[]; filas: string[][] }

// El mismo ArrayBuffer se lee una sola vez (elegir hoja, fila de encabezados y llave relee el mismo archivo).
const libros = new WeakMap<ArrayBuffer, XLSX.WorkBook>()
function leer(bytes: ArrayBuffer): XLSX.WorkBook {
  let wb = libros.get(bytes)
  if (!wb) {
    wb = XLSX.read(new Uint8Array(bytes), { type: 'array' })
    libros.set(bytes, wb)
  }
  return wb
}
const texto = (v: unknown): string => String(v ?? '').trim()

export function hojasDe(bytes: ArrayBuffer): string[] {
  return leer(bytes).SheetNames
}

/** Las primeras `n` filas de la hoja tal cual (texto mostrado, sin quitar filas vacías): para elegir la fila de encabezados. */
export function filasCrudas(bytes: ArrayBuffer, hoja: string, n: number): string[][] {
  const ws = leer(bytes).Sheets[hoja]
  if (!ws) throw new Error(`La hoja «${hoja}» no existe en el archivo`)
  const crudo = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '', blankrows: true })
  return crudo.slice(0, n).map((f) => f.map(texto))
}

/** filaEncabezados: 1 = primera fila de la hoja. Todo se lee como texto mostrado y recortado. */
export function leerTabla(bytes: ArrayBuffer, hoja: string, filaEncabezados: number): Tabla {
  const wb = leer(bytes)
  const ws = wb.Sheets[hoja]
  if (!ws) throw new Error(`La hoja «${hoja}» no existe en el archivo`)
  const crudo = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '' })
  const filasTexto = crudo.map((f) => f.map(texto))
  const encabezados = filasTexto[Math.max(0, filaEncabezados - 1)] ?? []
  const datos = filasTexto.slice(Math.max(0, filaEncabezados)).filter((f) => f.some((c) => c !== ''))

  // Columnas de relleno al final (encabezado vacío y sin datos) no cuentan.
  let n = encabezados.length
  while (n > 0 && encabezados[n - 1] === '' && datos.every((f) => (f[n - 1] ?? '') === '')) n--

  const usados = new Set<string>()
  const columnas: string[] = []
  for (let i = 0; i < n; i++) {
    const base = encabezados[i] || `Columna ${i + 1}`
    let nombre = base
    for (let k = 2; usados.has(nombre); k++) nombre = `${base} (${k})`
    usados.add(nombre)
    columnas.push(nombre)
  }
  const filas = datos.map((f) => Array.from({ length: n }, (_, i) => f[i] ?? ''))
  return { columnas, filas }
}

/** FNV-1a de 32 bits sobre los bytes UTF-8 del texto, en hex de 8 caracteres. */
export function fnv1a(s: string): string {
  const bytes = new TextEncoder().encode(s)
  let h = 0x811c9dc5
  for (const b of bytes) {
    h ^= b
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/** FNV-1a de 32 bits, en hex de 8 caracteres, sobre columnas y filas. */
export function huella(t: Tabla): string {
  return fnv1a(JSON.stringify([t.columnas, t.filas]))
}

// El User Text del .3dm a un Excel: una fila por objeto, para usarlo como madre (o revisarlo) sin abrir Rhino.
import * as XLSX from 'xlsx'
import type { RawSpace } from '../engine/types.ts'
import { esInterna } from '../engine/datos/capas.ts'

export const ARCHIVO_USER_TEXT = 'espacios-desde-3dm.xlsx'

/** xlsx con la hoja «Espacios»: `ID` y luego las demás llaves de User Text en orden alfabético (sin las internas, `__…`). Todo como texto. */
export function exportarUserText(spaces: RawSpace[]): ArrayBuffer {
  const llaves = new Set<string>()
  for (const s of spaces) for (const k of Object.keys(s.attrs)) if (k !== 'ID' && !esInterna(k)) llaves.add(k)
  const columnas = ['ID', ...[...llaves].sort((a, b) => a.localeCompare(b, 'es'))]
  const filas = spaces.map((s) => columnas.map((c) => s.attrs[c] ?? ''))
  const ws = XLSX.utils.aoa_to_sheet([columnas, ...filas])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Espacios')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

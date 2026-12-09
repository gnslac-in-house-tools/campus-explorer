// Lee el Excel de área útil (engine/areaUtil.ts): la hoja «Resumen por nivel» si la trae; si no, la primera hoja con
// columnas Edificio, Nivel y Área.
import * as XLSX from 'xlsx'
import { HOJA_AREA_UTIL, filasAreaUtil, type FilaAreaUtil } from '../engine/areaUtil.ts'

export function leerAreaUtil(bytes: ArrayBuffer): FilaAreaUtil[] {
  const wb = XLSX.read(new Uint8Array(bytes), { type: 'array' })
  const orden = [HOJA_AREA_UTIL, ...wb.SheetNames.filter((n) => n !== HOJA_AREA_UTIL)]
  for (const n of orden) {
    const ws = wb.Sheets[n]
    if (!ws) continue
    const filas = filasAreaUtil(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' }))
    if (filas) return filas
  }
  throw new Error('ninguna hoja tiene columnas Edificio, Nivel y Área')
}

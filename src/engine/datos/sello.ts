// Sello de versión de los datos que se ven: de cuándo es el modelo, el Excel de las madres y la última aprobación.
// Así quien abre el tablero sabe qué versión está viendo. Motor puro.
import type { ArchivoCarpeta } from '../../io/carpeta.ts'
import type { Proyecto } from './proyecto.ts'

export interface Sello {
  /** fecha (ms) del archivo del modelo */
  modelo: number | null
  /** fecha (ms) del Excel más reciente que usa una madre */
  excel: number | null
  /** fecha (ms) de la aprobación de liga más reciente */
  aprobado: number | null
}

export function selloDatos(p: Proyecto, archivos: ArchivoCarpeta[]): Sello {
  const fecha = new Map(archivos.map((a) => [a.nombre.toLowerCase(), a.fecha]))
  const modelo = p.modelo ? (fecha.get(p.modelo.archivo.toLowerCase()) ?? null) : null
  const excels = p.madres.map((m) => fecha.get(m.archivo.toLowerCase())).filter((f): f is number => f !== undefined)
  const aprobadas = p.ligas.map((l) => (l.aprobada ? Date.parse(l.aprobada.fecha) : NaN)).filter((f) => !Number.isNaN(f))
  return {
    modelo,
    excel: excels.length ? Math.max(...excels) : null,
    aprobado: aprobadas.length ? Math.max(...aprobadas) : null,
  }
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const corta = (ms: number) => {
  const d = new Date(ms)
  return `${d.getDate()} ${MESES[d.getMonth()]}`
}

/** «Modelo 10 dic · Excel 9 dic · aprobado 10 dic 2026» (sin las partes que no hay; '' si no hay ninguna). */
export function textoSello(s: Sello): string {
  const partes: string[] = []
  if (s.modelo !== null) partes.push(`Modelo ${corta(s.modelo)}`)
  if (s.excel !== null) partes.push(`Excel ${corta(s.excel)}`)
  if (s.aprobado !== null) partes.push(`aprobado ${corta(s.aprobado)}`)
  if (!partes.length) return ''
  const ultima = Math.max(...[s.modelo, s.excel, s.aprobado].filter((x): x is number => x !== null))
  return `${partes.join(' · ')} ${new Date(ultima).getFullYear()}`
}

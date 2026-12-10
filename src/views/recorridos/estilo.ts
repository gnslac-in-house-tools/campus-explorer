// Colores de la pestaña «Recorridos»: cada propósito de viaje con su color (como en el reporte de movilidad) y las
// bandas de minutos sobre la escala verde → rojo de la app.
import { banda } from '../../engine/recorridos.ts'

const POR_TIPO: Record<string, string> = {
  PARKING: 'var(--cat-1)',
  TEACHING: 'var(--cat-7)',
  CAFE: 'var(--cat-2)',
  RESTAURANT: 'var(--cat-2)',
  DINING: 'var(--cat-2)',
  HEALTH: 'var(--status-over)',
  INFIRMARY: 'var(--status-over)',
  ACCESS: 'var(--cat-6)',
}

/** Color del propósito de un tipo de destino (llegada, docencia, alimentos, salud, accesos). */
export const colorTipo = (tipo: string): string => POR_TIPO[tipo] ?? 'var(--ink-secondary)'

/** Fondo de una celda según su banda de minutos. */
export const colorBanda = (min: number): string => `var(--slope-${banda(min)})`

export const BANDAS: { etiqueta: string; min: number }[] = [
  { etiqueta: '0–2', min: 1 },
  { etiqueta: '>2–4', min: 3 },
  { etiqueta: '>4–6', min: 5 },
  { etiqueta: '>6–8', min: 7 },
  { etiqueta: '>8', min: 9 },
]

export const minutos = (x: number | null): string => (x === null ? '—' : x.toFixed(1))

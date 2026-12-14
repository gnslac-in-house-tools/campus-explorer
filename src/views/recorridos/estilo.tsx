// Colores y glifos de la pestaña «Recorridos»: la escala de tiempo (verde → lima → amarillo → coral → frambuesa) solo
// significa minutos, en la red, en los iconos y en las tablas. Los glifos son trazos simples en una caja de 24.
import type { ReactNode } from 'react'
import { bandaT, medio, type Glifo } from '../../engine/accesibilidad.ts'

/** Relleno de cada banda (1…5); 0 = sin datos. */
export const BANDA = ['var(--fill)', '#177A53', '#A6C94C', '#F3D65C', '#EE8F83', '#C84D63']
/** Tinta legible sobre cada banda. */
export const TINTA = ['var(--ink-secondary)', '#ffffff', '#17210a', '#2a2200', '#2d0f0b', '#ffffff']
/** Lo que queda fuera del umbral en «Hasta el umbral». */
export const GRIS = 'var(--fill)'
/** Servicios propuestos (oportunidades). */
export const NUEVO = '#3E63DD'
export const NUEVO_BORDE = '#1D3A9E'

export const BANDAS: { etiqueta: string; k: number }[] = [
  { etiqueta: '0–2 min', k: 1 },
  { etiqueta: '>2–4 min', k: 2 },
  { etiqueta: '>4–6 min', k: 3 },
  { etiqueta: '>6–8 min', k: 4 },
  { etiqueta: '> 8 min', k: 5 },
]

export const GLIFOS: Record<Glifo, string> = {
  CAFE: 'M5 9h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M12 3.5v2.5',
  RESTAURANT: 'M7 3v7M5 3v4a2 2 0 0 0 4 0V3M7 10v11M17 3c-2.5 2-2.5 7 0 9v9',
  DINING: 'M3 15a9 9 0 0 1 18 0zM2 18.5h20M12 6V4',
  INF: 'M12 5v14M5 12h14',
  HC: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM12 9.5v5M9.5 12h5',
  PARKING: 'M8 20V4h5a4 4 0 0 1 0 8H8',
  ACCESS: 'M11 4h7v16h-7M3 12h10M10 8.5l3.5 3.5-3.5 3.5',
  TEACHING: 'M3 5.5h6a3 3 0 0 1 3 3V20a2.5 2.5 0 0 0-2.5-2.5H3zM21 5.5h-6a3 3 0 0 0-3 3V20a2.5 2.5 0 0 1 2.5-2.5H21z',
  NEW: 'M12 5v14M5 12h14',
}

export function GlifoSvg({ g, color = 'currentColor', size = 16 }: { g: Glifo; color?: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className="inline-block shrink-0 align-[-2px]">
      <path d={GLIFOS[g]} fill="none" stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Glifo en un círculo del color de su banda (b = 0: fuera del umbral; −1: sin datos). */
export function Insignia({ g, b, size = 30 }: { g: Glifo; b: number; size?: number }) {
  const fondo = b > 0 ? BANDA[b] : b === 0 ? GRIS : 'var(--panel-sunken)'
  const tinta = b > 0 ? TINTA[b] : 'var(--ink-secondary)'
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-pill"
      style={{ width: size, height: size, background: fondo, border: b < 0 ? '1px dashed var(--separator)' : '1px solid rgba(0,0,0,.2)' }}
    >
      <GlifoSvg g={g} color={tinta} size={Math.round(size * 0.58)} />
    </span>
  )
}

/** Minutos con el color de su banda; «en sitio» si es en el mismo edificio. */
export function ChipMin({ t, enSitio, children }: { t: number | null | undefined; enSitio?: boolean; children?: ReactNode }) {
  if (t == null || !Number.isFinite(t))
    return <span className="inline-block min-w-[42px] whitespace-nowrap rounded-[5px] border border-dashed border-separator px-1.5 py-0.5 text-center text-[11.5px] font-semibold text-ink-secondary">Sin datos</span>
  const b = bandaT(t)
  return (
    <span className="num inline-block min-w-[42px] whitespace-nowrap rounded-[5px] px-1.5 py-0.5 text-center text-[11.5px] font-semibold" style={{ background: BANDA[b], color: TINTA[b] }}>
      {enSitio ? 'en sitio · ' : ''}
      {min1(t)} min{children}
    </span>
  )
}

/** Minutos redondeados a medio minuto, con un decimal. */
export const min1 = (t: number): string => medio(t).toLocaleString('es-MX', { minimumFractionDigits: 1 })
export const min2 = (t: number): string => (Math.round(t * 100) / 100).toLocaleString('es-MX')
export const metros = (d: number): string => Math.round(d).toLocaleString('es-MX')

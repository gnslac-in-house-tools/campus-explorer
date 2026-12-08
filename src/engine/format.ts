// Formato de cifras en español de México: miles con coma, decimales con punto.

const nf = new Map<number, Intl.NumberFormat>()
export function fmt(v: number | null | undefined, dec = 0): string {
  if (v == null || !isFinite(v)) return '—'
  let f = nf.get(dec)
  if (!f) {
    f = new Intl.NumberFormat('es-MX', { minimumFractionDigits: dec, maximumFractionDigits: dec })
    nf.set(dec, f)
  }
  return f.format(v)
}

/** Porcentaje a/b. */
export const pct = (a: number, b: number, dec = 0) => (b ? `${fmt((100 * a) / b, dec)} %` : '—')

/** Razón «1 : n» normalizada al primer término. */
export const ratio = (a: number, b: number, dec = 2) => (a ? `1 : ${fmt(b / a, dec)}` : '—')

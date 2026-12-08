// Normalización de valores del Excel hacia los del modelo (p. ej. «3» → «N3»). Motor puro.

const plegar = (s: string): string => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const PREFIJO = /^(?:edificio|edif\.)\s+/i

/** Propone qué valor del modelo corresponde a cada valor del dataset. Solo entran los que tienen pareja y cambian. */
export function proponerNormalizacion(valoresDataset: string[], valores3dm: string[]): Record<string, string> {
  const modelo = new Set(valores3dm)
  const porPlegado = new Map<string, string>()
  for (const v of valores3dm) if (!porPlegado.has(plegar(v))) porPlegado.set(plegar(v), v)

  const igualOPlegado = (v: string): string | undefined => (modelo.has(v) ? v : porPlegado.get(plegar(v)))

  const destinoDe = (v: string): string | undefined => {
    const directo = igualOPlegado(v)
    if (directo !== undefined) return directo
    if (PREFIJO.test(v)) {
      const resto = v.replace(PREFIJO, '').trim()
      const d = igualOPlegado(resto)
      if (d !== undefined) return d
    }
    if (/^\d+$/.test(v) && modelo.has(`N${v}`)) return `N${v}`
    if (/^[A-Za-z]$/.test(v) && modelo.has(`N${v.toUpperCase()}`)) return `N${v.toUpperCase()}`
    if (plegar(v) === 'sotano' && modelo.has('NSO')) return 'NSO'
    return undefined
  }

  const salida: Record<string, string> = {}
  for (const crudo of new Set(valoresDataset)) {
    const v = crudo.trim()
    if (v === '' || v in salida) continue
    const d = destinoDe(v)
    if (d !== undefined && d !== v) salida[v] = d
  }
  return salida
}

export function normalizar(valor: string, n: Record<string, string>): string {
  const v = valor.trim()
  return n[v] ?? v
}

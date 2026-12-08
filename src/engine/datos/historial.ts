// Historial genérico para deshacer y rehacer: guarda estados completos (inmutables), no operaciones.
export interface Paso<T> { estado: T; etiqueta: string }
export interface Historial<T> { pasado: Paso<T>[]; presente: T; futuro: Paso<T>[] }

export function historial<T>(inicial: T): Historial<T> {
  return { pasado: [], presente: inicial, futuro: [] }
}

/**
 * Registra `siguiente` como nuevo presente y vacía el futuro. La etiqueta describe el cambio que lleva del
 * presente anterior a `siguiente` (es lo que se muestra en «Deshacer: …»). Conserva a lo más `limite` pasados.
 */
export function hacer<T>(h: Historial<T>, siguiente: T, etiqueta: string, limite = 200): Historial<T> {
  const pasado = [...h.pasado, { estado: h.presente, etiqueta }]
  return { pasado: pasado.slice(Math.max(0, pasado.length - limite)), presente: siguiente, futuro: [] }
}

export function deshacer<T>(h: Historial<T>): Historial<T> {
  const ultimo = h.pasado[h.pasado.length - 1]
  if (!ultimo) return h
  return {
    pasado: h.pasado.slice(0, -1),
    presente: ultimo.estado,
    futuro: [{ estado: h.presente, etiqueta: ultimo.etiqueta }, ...h.futuro],
  }
}

export function rehacer<T>(h: Historial<T>): Historial<T> {
  const [primero, ...resto] = h.futuro
  if (!primero) return h
  return {
    pasado: [...h.pasado, { estado: h.presente, etiqueta: primero.etiqueta }],
    presente: primero.estado,
    futuro: resto,
  }
}

/**
 * Aplica `fn` al presente y a cada estado del pasado y del futuro, sin agregar un paso: para datos que no son una
 * edición de quien usa la app (p. ej. qué modelo se leyó) y que deshacer no debe quitar.
 */
export function enTodos<T>(h: Historial<T>, fn: (t: T) => T): Historial<T> {
  const paso = (p: Paso<T>): Paso<T> => ({ estado: fn(p.estado), etiqueta: p.etiqueta })
  return { pasado: h.pasado.map(paso), presente: fn(h.presente), futuro: h.futuro.map(paso) }
}

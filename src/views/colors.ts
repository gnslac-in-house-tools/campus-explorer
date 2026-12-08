// Colores de datos. El color sigue a la entidad (categoría, vicerrectoría), nunca a su rango ni a los filtros.
import { CATEGORIAS, ordenEdificios } from '../engine/params.ts'
import { estadoPpp } from '../engine/metrics.ts'
import type { Params } from '../engine/params.ts'
import type { Person, Space } from '../engine/types.ts'
import type { ColorBy, Resaltado } from '../state/store.ts'

const CAT_VAR: Record<string, string> = {
  'Trabajo individual': '--cat-1',
  Atención: '--cat-2',
  Colaboración: '--cat-3',
  Social: '--cat-4',
  Bienestar: '--cat-5',
  Especializado: '--cat-6',
  Soporte: '--cat-7',
  'Por validar': '--cat-pv',
  'Fuera de análisis': '--cat-out',
}
export const catVar = (c: string) => `var(${CAT_VAR[c] ?? '--cat-pv'})`
export const ordenCategoria = (c: string) => {
  const i = (CATEGORIAS as readonly string[]).indexOf(c)
  return i < 0 ? 99 : i
}

/** Paleta de edificios (--bld-1…12): se asigna por orden natural de los edificios del modelo cargado (ordenEdificios). */
const N_TONOS_EDIFICIO = 12
let tonoEdificio = new Map<string, number>()
/** Registra los edificios del modelo: el color de cada uno sale de su posición en el orden natural, cíclico si hay más de 12. */
export function registrarEdificios(nombres: Iterable<string>) {
  const orden = [...new Set(nombres)].sort(ordenEdificios)
  tonoEdificio = new Map(orden.map((e, i) => [e, (i % N_TONOS_EDIFICIO) + 1]))
}
/** Color del edificio; uno no registrado es neutro. */
export const edificioVar = (e: string) => (tonoEdificio.has(e) ? `var(--bld-${tonoEdificio.get(e)})` : 'var(--cat-out)')
/** «5» → «Edificio 5», «A» → «Edificio A»; cualquier otro nombre se queda igual. */
export const nombreEdificio = (e: string) => (/^(\d+|[A-Z])$/.test(e) ? `Edificio ${e}` : e)

/** Las 7 vicerrectorías con más personas en el campus completo toman los 7 tonos; el resto es «Otras». */
export function paletaVicerrectorias(people: Person[]): Map<string, string> {
  const c = new Map<string, number>()
  for (const p of people) if (p.enAlcance && p.vicerrectoria) c.set(p.vicerrectoria, (c.get(p.vicerrectoria) ?? 0) + 1)
  const top = [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 7).map(([v]) => v)
  // orden alfabético dentro del top: el color no depende del conteo exacto
  top.sort((a, b) => a.localeCompare(b))
  return new Map(top.map((v, i) => [v, `var(--cat-${i + 1})`]))
}

export interface Leyenda {
  clave: string
  etiqueta: string
  color: string
}

export interface Esquema {
  color: (s: Space) => string
  leyenda: Leyenda[]
  /** encabezado de la leyenda, si hace falta aclararlo */
  titulo?: string
  /** aclaración al pie de la leyenda */
  nota?: string
}

/** Vista previa del asistente de liga: los mismos colores en el 3D, la planta, la leyenda y los conteos. */
export const COLOR_LIGADO = 'var(--status-within)'
export const COLOR_SIN_FILA = 'var(--status-over)'
export const COLOR_FUERA = 'var(--ink-tertiary)'
export const LEYENDA_RESALTADO: Leyenda[] = [
  { clave: 'ligado', etiqueta: 'Ligado', color: COLOR_LIGADO },
  { clave: 'sinFila', etiqueta: 'Sin fila', color: COLOR_SIN_FILA },
  { clave: 'fuera', etiqueta: 'Fuera de la liga', color: COLOR_FUERA },
]
export const colorResaltado = (r: Resaltado, guid: string): string =>
  r.ligados.has(guid) ? COLOR_LIGADO : r.sinFila.has(guid) ? COLOR_SIN_FILA : COLOR_FUERA

const ESPECIALES = new Set(['Por validar', 'No aplica', 'Compartido'])

/**
 * Color de cada espacio y su leyenda.
 * @param vrFoco vicerrectoría elegida en los filtros: «Dirección» colorea entonces todas sus direcciones
 */
export function esquema(colorBy: ColorBy, spaces: Space[], people: Person[], p: Params, vrFoco: string | null = null): Esquema {
  if (colorBy === 'categoria') {
    const cats = [...new Set(spaces.map((s) => s.categoria))].sort((a, b) => ordenCategoria(a) - ordenCategoria(b))
    return { color: (s) => catVar(s.categoria), leyenda: cats.map((c) => ({ clave: c, etiqueta: c, color: catVar(c) })) }
  }
  if (colorBy === 'edificio') {
    const eds = [...new Set(spaces.map((s) => s.edificio))].sort(ordenEdificios)
    return { color: (s) => edificioVar(s.edificio), leyenda: eds.map((e) => ({ clave: e, etiqueta: nombreEdificio(e), color: edificioVar(e) })) }
  }
  if (colorBy === 'vicerrectoria') {
    const pal = paletaVicerrectorias(people)
    const col = (s: Space) => {
      const t = s.vrT.filter((x) => x !== 'Por validar' && x !== 'No aplica' && x !== 'Compartido')
      if (!t.length) return s.vrT.includes('Por validar') ? 'var(--cat-pv)' : 'var(--fill)'
      if (t.length > 1) return 'var(--ink-tertiary)'
      return pal.get(t[0]) ?? 'var(--cat-out)'
    }
    return {
      color: col,
      leyenda: [
        ...[...pal.entries()].map(([v, c]) => ({ clave: v, etiqueta: v, color: c })),
        { clave: 'otras', etiqueta: 'Otras', color: 'var(--cat-out)' },
        { clave: 'comp', etiqueta: 'Varias (compartido)', color: 'var(--ink-tertiary)' },
        { clave: 'pv', etiqueta: 'Por validar', color: 'var(--cat-pv)' },
        { clave: 'na', etiqueta: 'Sin vicerrectoría', color: 'var(--fill)' },
      ],
    }
  }
  if (colorBy === 'direccion') {
    // las 7 direcciones con más espacios (de la vicerrectoría en foco, si hay una) llevan color; el resto, «Otras».
    // Orden alfabético dentro de ese grupo: el color no depende del conteo exacto
    const ctx = vrFoco ? spaces.filter((s) => s.vrT.includes(vrFoco)) : spaces
    const n = new Map<string, number>()
    for (const s of ctx) for (const d of s.dirT) if (!ESPECIALES.has(d)) n.set(d, (n.get(d) ?? 0) + 1)
    const top = [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 7).map(([d]) => d).sort((a, b) => a.localeCompare(b))
    const pal = new Map(top.map((d, i) => [d, `var(--cat-${i + 1})`]))
    const col = (s: Space) => {
      const t = s.dirT.filter((x) => !ESPECIALES.has(x))
      if (!t.length) return s.dirT.includes('Por validar') ? 'var(--cat-pv)' : 'var(--fill)'
      if (t.length > 1) return 'var(--ink-tertiary)'
      return pal.get(t[0]) ?? 'var(--cat-out)'
    }
    return {
      color: col,
      titulo: vrFoco ? `Dirección · ${vrFoco}` : 'Dirección · 7 con más espacios',
      nota: vrFoco ? undefined : 'Elige una sola vicerrectoría para ver sus direcciones.',
      leyenda: [
        ...[...pal.entries()].map(([d, c]) => ({ clave: d, etiqueta: d, color: c })),
        { clave: 'otras', etiqueta: 'Otras direcciones', color: 'var(--cat-out)' },
        { clave: 'comp', etiqueta: 'Varias (compartido)', color: 'var(--ink-tertiary)' },
        { clave: 'pv', etiqueta: 'Por validar', color: 'var(--cat-pv)' },
        { clave: 'na', etiqueta: 'Sin dirección', color: 'var(--fill)' },
      ],
    }
  }
  if (colorBy === 'validacion') {
    return {
      color: (s) => (s.validacion === 'Completo' ? 'var(--cat-pv)' : 'var(--st-warn)'),
      leyenda: [
        { clave: 'ok', etiqueta: 'Completo', color: 'var(--cat-pv)' },
        { clave: 'pv', etiqueta: 'Por validar', color: 'var(--st-warn)' },
      ],
    }
  }
  // persona : puesto por espacio
  // como el original: el sobrecupo solo se afirma con personas de confianza Alta/Media; si para pasarse hacen falta las
  // estimadas (confianza Baja), es «incluye estimados»
  const clase = (s: Space) => {
    if (!s.puestos) return s.puestosPorValidar ? 'pv' : 'sin'
    if (!s.nCuarto) return 'vacio'
    if (s.nAM > s.puestos) return 'presion'
    const e = estadoPpp(s.nCuarto, s.puestos, p).estado ?? 'sin'
    return e === 'crit' ? 'estimado' : e
  }
  const C: Record<string, string> = {
    sin: 'var(--fill)',
    vacio: 'var(--seq-1)',
    good: 'var(--seq-2)',
    warn: 'var(--seq-4)',
    estimado: 'var(--ppp-estimado)',
    presion: 'var(--st-crit)',
    pv: 'var(--st-warn)',
  }
  return {
    color: (s) => C[clase(s)],
    leyenda: [
      { clave: 'vacio', etiqueta: 'Puestos sin personas', color: C.vacio },
      { clave: 'good', etiqueta: `Holgura (1 : ${p.holgura} o más)`, color: C.good },
      { clave: 'warn', etiqueta: 'Equilibrio', color: C.warn },
      { clave: 'estimado', etiqueta: 'Más personas que puestos (incluye estimados)', color: C.estimado },
      { clave: 'presion', etiqueta: 'Más personas que puestos (confirmado)', color: C.presion },
      { clave: 'pv', etiqueta: 'Puestos por validar', color: C.pv },
      { clave: 'sin', etiqueta: 'Sin puestos', color: C.sin },
    ],
  }
}

/* ---------- resolver var(--x) a un color que three.js entienda ---------- */

let probe: HTMLSpanElement | null = null
const cache = new Map<string, string>()

/** Color calculado (rgb) de un valor CSS como `var(--cat-1)`. Se limpia con el tema: `limpiarColores()`. */
export function cssColor(v: string): string {
  const hit = cache.get(v)
  if (hit) return hit
  if (!probe) {
    probe = document.createElement('span')
    probe.style.display = 'none'
    document.body.appendChild(probe)
  }
  probe.style.color = ''
  probe.style.color = v
  const c = getComputedStyle(probe).color || '#888888'
  cache.set(v, c)
  return c
}
export const limpiarColores = () => cache.clear()

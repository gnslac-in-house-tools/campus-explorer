// Accesibilidad peatonal: la pestaña «Recorridos» leída como en el «Campus Access Explorer». Sobre las rutas de
// recorridos.ts (red peatonal, niveles, velocidad) arma:
// - Unidades de análisis: cada base de trabajo, salvo los edificios unidos del proyecto, que cuentan como una sola
//   unidad con el promedio simple de sus puntos.
// - Categorías fijas de destino (cafetería, restaurante, comedor, salud, acceso, estacionamientos, aulas) y, por unidad,
//   el tiempo a cada destino SIN redondear: los umbrales (2, 4, 6, 8 min) se comparan con ese valor; el redondeo a
//   0.5 min es solo para mostrar.
// - La isócrona: minutos a cada nodo de la red desde la unidad (bajar del nivel de trabajo + caminar).
// - Hallazgos (rankings, fortalezas y oportunidades) y oportunidades de ubicación: servicios nuevos hipotéticos en la
//   planta baja de un edificio existente, elegidos con una búsqueda en haz para cubrir las deficiencias de cada umbral.
// Sin personas, demanda ni ponderaciones: es accesibilidad espacial relativa.
import { dijkstraVarios, type Base, type Destino, type ResultadoRecorridos } from './recorridos.ts'

export type Cat = 'CAFE' | 'RESTAURANT' | 'DINING' | 'HEALTH' | 'ACCESS' | 'PARK_A' | 'PARK_F' | 'PARK' | 'TEACHING'
/** Glifo de un servicio en el mapa y en las tablas. */
export type Glifo = 'CAFE' | 'RESTAURANT' | 'DINING' | 'INF' | 'HC' | 'PARKING' | 'ACCESS' | 'TEACHING' | 'NEW'

export interface Categoria {
  k: Cat
  nombre: string
  plural: string
  glifo: Glifo
}

export const CATEGORIAS: Categoria[] = [
  { k: 'CAFE', nombre: 'Cafetería', plural: 'Cafeterías', glifo: 'CAFE' },
  { k: 'RESTAURANT', nombre: 'Restaurante', plural: 'Restaurantes', glifo: 'RESTAURANT' },
  { k: 'DINING', nombre: 'Comedor', plural: 'Comedores', glifo: 'DINING' },
  { k: 'HEALTH', nombre: 'Salud', plural: 'Salud', glifo: 'INF' },
  { k: 'ACCESS', nombre: 'Acceso', plural: 'Accesos', glifo: 'ACCESS' },
  { k: 'PARK_A', nombre: 'Estac. administrativo', plural: 'Estac. administrativo', glifo: 'PARKING' },
  { k: 'PARK_F', nombre: 'Estac. profesores', plural: 'Estac. profesores', glifo: 'PARKING' },
  { k: 'PARK', nombre: 'Estacionamiento', plural: 'Estacionamientos', glifo: 'PARKING' },
  { k: 'TEACHING', nombre: 'Aulas', plural: 'Aulas', glifo: 'TEACHING' },
]
export const CAT = Object.fromEntries(CATEGORIAS.map((c) => [c.k, c])) as Record<Cat, Categoria>

/** Las categorías de servicio que se comparan entre edificios y que «Oportunidades» puede proponer. */
export const SERVICIOS: Cat[] = ['CAFE', 'RESTAURANT', 'DINING', 'HEALTH']

export const UMBRALES = [2, 4, 6, 8] as const
export type Umbral = (typeof UMBRALES)[number]

const EPS = 1e-9
/** ¿Dentro del umbral? (sin redondear). */
export const dentro = (t: number, th: number): boolean => t <= th + EPS
/** Banda de minutos: 0–2, >2–4, >4–6, >6–8, >8 → 1…5. */
export const bandaT = (t: number): 1 | 2 | 3 | 4 | 5 => (t <= 2 + EPS ? 1 : t <= 4 + EPS ? 2 : t <= 6 + EPS ? 3 : t <= 8 + EPS ? 4 : 5)
/** Redondeo visual a medio minuto. */
export const medio = (x: number): number => Math.round(x * 2) / 2

export function categoriaDe(d: Pick<Destino, 'tipo' | 'grupo'>): Cat | null {
  switch (d.tipo) {
    case 'CAFE':
    case 'RESTAURANT':
    case 'DINING':
    case 'ACCESS':
    case 'TEACHING':
      return d.tipo
    case 'HEALTH':
    case 'INFIRMARY':
      return 'HEALTH'
    case 'PARKING':
      return d.grupo === 'ADMIN' ? 'PARK_A' : d.grupo === 'FACULTY' ? 'PARK_F' : 'PARK'
    default:
      return null
  }
}

/** El centro de salud exterior lleva corazón; las enfermerías, cruz. */
export const glifoDe = (d: Pick<Destino, 'tipo' | 'grupo'>): Glifo => {
  if (d.tipo === 'HEALTH') return 'HC'
  const c = categoriaDe(d)
  return c ? CAT[c].glifo : 'NEW'
}

// ---------------------------------------------------------------- unidades

export interface Unidad {
  /** Clave: el id de la base, o los ids unidos con «+». */
  k: string
  nombre: string
  ids: string[]
}

/** «Edificio 5» y «Edificio 6» → «Edificios 5 y 6»; si no comparten la primera palabra, «A y B». */
export function nombreUnido(nombres: string[]): string {
  const partes = nombres.map((n) => n.trim().split(/\s+/))
  const w = partes[0]?.[0]
  if (w && partes.every((p) => p.length > 1 && p[0] === w)) {
    const plural = /[aeiouáéíóú]$/i.test(w) ? `${w}s` : `${w}es`
    return `${plural} ${partes.map((p) => p.slice(1).join(' ')).join(' y ')}`
  }
  return nombres.join(' y ')
}

const ordenUnidad = (a: Unidad, b: Unidad): number => {
  const ea = /^edificio/i.test(a.nombre) ? 0 : 1
  const eb = /^edificio/i.test(b.nombre) ? 0 : 1
  return ea - eb || a.nombre.localeCompare(b.nombre, 'es', { numeric: true })
}

/**
 * Las bases que son origen (con FACULTY o ADMIN), con los edificios unidos del proyecto juntos. Cada grupo de `unidos`
 * trae nombres de edificio («5», «6»): una base entra si su RHINO_ID, su nombre o la última palabra de su nombre
 * coincide.
 */
export function armarUnidades(bases: Base[], unidos: string[][]): Unidad[] {
  const origenes = bases.filter((b) => b.poblaciones.length > 0)
  const usadas = new Set<string>()
  const out: Unidad[] = []
  for (const g of unidos) {
    const claves = new Set(g.map((x) => x.trim().toLowerCase()).filter(Boolean))
    const es = origenes.filter((b) => !usadas.has(b.id) && [b.id, b.nombre, b.nombre.trim().split(/\s+/).pop() ?? ''].some((x) => claves.has(x.toLowerCase())))
    if (es.length < 2) continue
    es.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
    for (const b of es) usadas.add(b.id)
    out.push({ k: es.map((b) => b.id).join('+'), nombre: nombreUnido(es.map((b) => b.nombre)), ids: es.map((b) => b.id) })
  }
  for (const b of origenes) if (!usadas.has(b.id)) out.push({ k: b.id, nombre: b.nombre, ids: [b.id] })
  return out.sort(ordenUnidad)
}

// ---------------------------------------------------------------- filas

export interface Fila {
  destino: Destino
  cat: Cat
  /** Minutos sin redondear. */
  tot: number
  /** Metros sobre la red (0 en el mismo edificio). */
  dist: number
  h: number
  /** Bajar del nivel de trabajo a PB. */
  vo: number
  /** Subir de PB al nivel del servicio (o, en el mismo edificio, la diferencia de niveles). */
  vd: number
  enSitio: boolean
  /** Origen sin nivel de trabajo registrado: el tiempo se mide desde el acceso. */
  desdeAcceso: boolean
  /** En una unidad de varios edificios: la fila de cada uno (el valor es su promedio simple). */
  partes?: Fila[]
}

export interface Pendiente {
  destino: Destino
  cat: Cat
  pend: string
}

export const esFila = (x: Fila | Pendiente): x is Fila => !('pend' in x)

export interface Accesibilidad {
  res: ResultadoRecorridos
  unidades: Unidad[]
  /** Categorías con al menos un destino que cuenta, en el orden de CATEGORIAS. */
  cats: Cat[]
  /** Destinos que cuentan (no apagados y de una categoría conocida). */
  destinos: Destino[]
  filas: Map<string, (Fila | Pendiente)[]>
  /** Por base, una fila por destino (para la simulación de oportunidades y los caminos). */
  porBase: Map<string, (Fila | Pendiente)[]>
}

function filaBase(res: ResultadoRecorridos, b: Base, d: Destino, cat: Cat): Fila | Pendiente {
  const { pb, minPorNivel: m, velocidad: v } = res.params
  const desdeAcceso = b.nivel === null
  const nivel = b.nivel ?? pb
  if (d.edificio === b.id) {
    const vd = Math.abs(nivel - d.nivel) * m
    return { destino: d, cat, tot: vd, dist: 0, h: 0, vo: 0, vd, enSitio: true, desdeAcceso }
  }
  const arbol = res.arboles.get(b.id)
  const n1 = d.edificio ? (res.nodoBase.get(d.edificio) ?? -1) : (res.nodoDestino.get(d.id) ?? -1)
  const dist = arbol && n1 >= 0 ? arbol.dist[n1] : Infinity
  if (!Number.isFinite(dist)) return { destino: d, cat, pend: arbol ? 'Sin camino en la red' : 'Origen fuera de la red' }
  const vo = Math.abs(nivel - pb) * m
  const vd = d.edificio ? Math.abs(pb - d.nivel) * m : 0
  const h = dist / v
  return { destino: d, cat, tot: h + vo + vd, dist, h, vo, vd, enSitio: false, desdeAcceso }
}

export function analizar(res: ResultadoRecorridos, unidos: string[][] = []): Accesibilidad {
  const unidades = armarUnidades(res.bases, unidos)
  const destinos = res.destinos.filter((d) => !d.apagado && categoriaDe(d))
  const presentes = new Set(destinos.map((d) => categoriaDe(d)!))
  const cats = CATEGORIAS.map((c) => c.k).filter((c) => presentes.has(c))
  const porBase = new Map<string, (Fila | Pendiente)[]>()
  for (const b of res.bases) porBase.set(b.id, destinos.map((d) => filaBase(res, b, d, categoriaDe(d)!)))
  const filas = new Map<string, (Fila | Pendiente)[]>()
  for (const u of unidades) {
    const partes = u.ids.map((id) => porBase.get(id)!)
    filas.set(
      u.k,
      destinos.map((d, i) => {
        const ps = partes.map((p) => p[i])
        const pend = ps.find((p) => !esFila(p))
        if (pend) return pend
        const fs = ps as Fila[]
        if (fs.length === 1) return fs[0]
        const prom = (k: 'tot' | 'dist' | 'h' | 'vo' | 'vd') => fs.reduce((a, f) => a + f[k], 0) / fs.length
        return { destino: d, cat: fs[0].cat, tot: prom('tot'), dist: prom('dist'), h: prom('h'), vo: prom('vo'), vd: prom('vd'), enSitio: fs.every((f) => f.enSitio), desdeAcceso: fs.some((f) => f.desdeAcceso), partes: fs }
      }),
    )
  }
  return { res, unidades, cats, destinos, filas, porBase }
}

export const unidad = (a: Accesibilidad, k: string | null | undefined): Unidad | undefined => a.unidades.find((u) => u.k === k)
export const unidadDe = (a: Accesibilidad, baseId: string): Unidad | undefined => a.unidades.find((u) => u.ids.includes(baseId))
export const filasDe = (a: Accesibilidad, u: Unidad): (Fila | Pendiente)[] => a.filas.get(u.k) ?? []

/** El destino de menor tiempo de una categoría (null si no hay ninguno con camino). */
export function mejor(a: Accesibilidad, u: Unidad, c: Cat): Fila | null {
  let m: Fila | null = null
  for (const f of filasDe(a, u)) if (esFila(f) && f.cat === c && (!m || f.tot < m.tot)) m = f
  return m
}
export const evaluables = (a: Accesibilidad, u: Unidad): Cat[] => a.cats.filter((c) => mejor(a, u, c))
export const accesibles = (a: Accesibilidad, u: Unidad, th: number): Cat[] =>
  a.cats.filter((c) => {
    const b = mejor(a, u, c)
    return !!b && dentro(b.tot, th)
  })
export const desdeAcceso = (a: Accesibilidad, u: Unidad): boolean => u.ids.some((id) => a.res.bases.find((b) => b.id === id)?.nivel === null)

// ---------------------------------------------------------------- mapa

const bajarDe = (a: Accesibilidad, id: string): number => {
  const b = a.res.bases.find((x) => x.id === id)
  const { pb, minPorNivel } = a.res.params
  return b ? Math.abs((b.nivel ?? pb) - pb) * minPorNivel : 0
}

/** Minutos a cada nodo de la red desde la unidad: bajar del nivel de trabajo + caminar (promedio en las unidas). */
export function isocrona(a: Accesibilidad, u: Unidad): Float64Array | null {
  const v = a.res.params.velocidad
  const arboles = u.ids.map((id) => a.res.arboles.get(id))
  if (arboles.some((x) => !x)) return null
  const n = a.res.red.nodos.length
  const out = new Float64Array(n)
  u.ids.forEach((id, j) => {
    const off = bajarDe(a, id)
    const d = arboles[j]!.dist
    for (let i = 0; i < n; i++) out[i] += (off + d[i] / v) / u.ids.length
  })
  return out
}

/** Minutos a cada nodo desde el servicio más cercano de una categoría (existentes y, opcionalmente, propuestos). */
export function cobertura(a: Accesibilidad, c: Cat, nuevos: { c: Cat; s: string }[] = []): Float64Array {
  const { velocidad: v, pb, minPorNivel: m } = a.res.params
  const fuentes: [number, number][] = []
  for (const d of a.destinos) {
    if (categoriaDe(d) !== c) continue
    if (d.edificio) fuentes.push([a.res.nodoBase.get(d.edificio) ?? -1, Math.abs(pb - d.nivel) * m * v])
    else fuentes.push([a.res.nodoDestino.get(d.id) ?? -1, 0])
  }
  for (const p of nuevos) if (p.c === c) fuentes.push([a.res.nodoBase.get(p.s) ?? -1, 0])
  const { dist } = dijkstraVarios(a.res.red, fuentes)
  return dist.map((d) => d / v)
}

/** El camino sobre la red desde una base hasta un destino, [x0,y0,x1,y1,…] (null: mismo edificio o sin camino). */
export function camino(a: Accesibilidad, baseId: string, d: Destino): number[] | null {
  if (d.edificio === baseId) return null
  const arbol = a.res.arboles.get(baseId)
  const n1 = d.edificio ? (a.res.nodoBase.get(d.edificio) ?? -1) : (a.res.nodoDestino.get(d.id) ?? -1)
  if (!arbol || n1 < 0 || !Number.isFinite(arbol.dist[n1])) return null
  const out: number[] = []
  for (let k = n1; k >= 0; k = arbol.prev[k]) out.unshift(a.res.red.nodos[k][0], a.res.red.nodos[k][1])
  return out.length >= 4 ? out : null
}

/** Dónde se dibuja un destino: el punto de su edificio o el suyo. */
export function puntoDe(a: Accesibilidad, d: Destino): { x: number; y: number; en: string } {
  if (d.edificio) {
    const b = a.res.bases.find((x) => x.id === d.edificio)
    if (b) return { x: b.x, y: b.y, en: b.id }
  }
  return { x: d.x, y: d.y, en: d.id }
}

// ---------------------------------------------------------------- hallazgos

export interface Indicador {
  k: string
  nombre: string
  desc: (th: number) => string
  valor: (a: Accesibilidad, u: Unidad, th: number) => number | null
  /** true: más es mejor (va primero). */
  alto: boolean
  /** El valor son minutos (barra en el color de su banda, con la línea del umbral). */
  tiempo?: boolean
  fmt?: (v: number, a: Accesibilidad, u: Unidad) => string
  max?: (a: Accesibilidad) => number
}

const PLURAL_MIN: Partial<Record<Cat, string>> = { CAFE: 'cafeterías', RESTAURANT: 'restaurantes', DINING: 'comedores', HEALTH: 'salud' }

export function indicadores(a: Accesibilidad): Indicador[] {
  const svc = SERVICIOS.filter((c) => a.cats.includes(c))
  const out: Indicador[] = [
    {
      k: 'div',
      nombre: 'Mayor diversidad de servicios',
      desc: (th) => `Categorías con al menos una alternativa a ≤ ${th} min, de las evaluables.`,
      valor: (a, u, th) => accesibles(a, u, th).length,
      alto: true,
      fmt: (v, a, u) => `${v} de ${evaluables(a, u).length}`,
      max: (a) => a.cats.length,
    },
    {
      k: 'opt',
      nombre: 'Mayor cantidad de opciones',
      desc: (th) => `Destinos individuales a ≤ ${th} min, todas las categorías.`,
      valor: (a, u, th) => filasDe(a, u).filter((f) => esFila(f) && dentro(f.tot, th)).length,
      alto: true,
      fmt: (v) => `${v} opciones`,
    },
    ...svc.map(
      (c): Indicador => ({
        k: c,
        nombre: `Mejor acceso a ${PLURAL_MIN[c]}`,
        desc: () => `Tiempo a ${CAT[c].nombre.toLowerCase()} más cercano (menor es mejor).`,
        valor: (a, u) => mejor(a, u, c)?.tot ?? null,
        alto: false,
        tiempo: true,
      }),
    ),
  ]
  if (svc.length)
    out.push({
      k: 'dep',
      nombre: 'Mayor dependencia de servicios externos',
      desc: () => `Categorías de servicio (${svc.map((c) => CAT[c].nombre.toLowerCase()).join(', ')}) que requieren salir del edificio.`,
      valor: (a, u) => svc.filter((c) => !filasDe(a, u).some((f) => esFila(f) && f.cat === c && f.enSitio)).length,
      alto: true,
      fmt: (v) => `${v} de ${svc.length}`,
      max: () => svc.length,
    })
  out.push({
    k: 'out',
    nombre: 'Más categorías fuera del umbral',
    desc: (th) => `Categorías evaluables sin alternativa a ≤ ${th} min.`,
    valor: (a, u, th) => evaluables(a, u).length - accesibles(a, u, th).length,
    alto: true,
    fmt: (v) => `${v} categorías`,
    max: (a) => a.cats.length,
  })
  if (a.cats.includes('TEACHING'))
    out.push({ k: 'teach', nombre: 'Mejor accesibilidad a aulas', desc: () => 'Tiempo a las aulas más cercanas (menor es mejor).', valor: (a, u) => mejor(a, u, 'TEACHING')?.tot ?? null, alto: false, tiempo: true })
  return out
}

/** Las unidades ordenadas por un indicador (las que no tienen valor quedan fuera). */
export function ranking(a: Accesibilidad, ind: Indicador, th: number): { u: Unidad; x: number }[] {
  return a.unidades
    .map((u) => ({ u, x: ind.valor(a, u, th) }))
    .filter((o): o is { u: Unidad; x: number } => o.x !== null)
    .sort((p, q) => (ind.alto ? q.x - p.x : p.x - q.x))
}

export interface Tarjeta {
  glifo: Glifo | null
  /** Banda de color (1…5). */
  banda: number
  titulo: string
  valor: string
  extra: string
}

const f1 = (n: number) => medio(n).toLocaleString('es-MX', { minimumFractionDigits: 1 })
const fm = (n: number) => Math.round(n).toLocaleString('es-MX')

/** Fortalezas y oportunidades de una unidad, con reglas fijas (ver la nota del panel). */
export function hallazgos(a: Accesibilidad, u: Unidad, th: number): { fortalezas: Tarjeta[]; oportunidades: Tarjeta[] } {
  const R = filasDe(a, u)
  const F: Tarjeta[] = []
  const O: Tarjeta[] = []
  const ev = evaluables(a, u)
  const acc = accesibles(a, u, th)
  for (const c of a.cats) {
    const b = mejor(a, u, c)
    if (!b) continue
    const cat = CAT[c]
    if (b.enSitio && (SERVICIOS.includes(c) || c === 'TEACHING'))
      F.push({ glifo: cat.glifo, banda: bandaT(b.tot), titulo: `${cat.nombre} dentro del edificio`, valor: `${f1(b.tot)} min`, extra: `${b.destino.nombre} · solo cambio de nivel` })
    else if (b.tot <= 2 + EPS) F.push({ glifo: cat.glifo, banda: bandaT(b.tot), titulo: `${cat.nombre} cercano`, valor: `${f1(b.tot)} min`, extra: `${b.destino.nombre} · ${fm(b.dist)} m` })
  }
  if (ev.length && acc.length / ev.length >= 0.75) F.push({ glifo: null, banda: 1, titulo: 'Alta diversidad', valor: `${acc.length} de ${ev.length}`, extra: `categorías a ≤ ${th} min` })
  for (const c of a.cats) {
    const n = R.filter((f) => esFila(f) && f.cat === c && dentro(f.tot, th)).length
    if (n >= 2) F.push({ glifo: CAT[c].glifo, banda: 2, titulo: `Varias opciones de ${CAT[c].nombre.toLowerCase()}`, valor: `${n} opciones`, extra: `a ≤ ${th} min` })
  }
  for (const c of a.cats) {
    const b = mejor(a, u, c)
    if (!b) continue
    const vals = a.unidades
      .map((v) => ({ v, t: mejor(a, v, c)?.tot }))
      .filter((x): x is { v: Unidad; t: number } => x.t != null)
      .sort((p, q) => q.t - p.t)
    const i = vals.findIndex((x) => x.v === u)
    const top = i >= 0 && i < 3 && vals.length > 3
    const n = CAT[c].nombre.toLowerCase()
    if (!dentro(b.tot, th))
      O.push({
        glifo: CAT[c].glifo,
        banda: bandaT(b.tot),
        titulo: b.tot > 8 + EPS ? `Sin ${n} a 8 min` : `Acceso limitado a ${n}`,
        valor: `${f1(b.tot)} min`,
        extra: `${b.destino.nombre} · fuera del umbral de ${th} min${top ? ` · ${i + 1}.º más alto del campus` : ''}`,
      })
    else if (top && !b.enSitio) O.push({ glifo: CAT[c].glifo, banda: bandaT(b.tot), titulo: `Tiempo alto a ${n}`, valor: `${f1(b.tot)} min`, extra: `${i + 1}.º más alto de ${vals.length} edificios` })
  }
  const svc = SERVICIOS.filter((c) => a.cats.includes(c))
  const dep = svc.filter((c) => !R.some((f) => esFila(f) && f.cat === c && f.enSitio))
  if (svc.length >= 3 && dep.length >= 3) O.push({ glifo: null, banda: 4, titulo: 'Depende de otros edificios', valor: `${dep.length} de ${svc.length}`, extra: dep.map((c) => CAT[c].nombre).join(', ') })
  return { fortalezas: F, oportunidades: O }
}

// ---------------------------------------------------------------- oportunidades de ubicación

export interface Par {
  c: Cat
  /** RHINO_ID del edificio que recibe el servicio (en su planta baja). */
  s: string
}

export interface PorUnidad {
  u: Unidad
  /** Minutos al servicio más cercano de cada categoría con la configuración. */
  t: Partial<Record<Cat, number>>
  /** Categorías de servicio dentro del umbral. */
  acc4: number
  /** Todas las categorías dentro del umbral. */
  acc8: number
  ev: number
}

export interface Evaluacion {
  pares: Par[]
  th: number
  per: PorUnidad[]
  /** Unidades con cada categoría de servicio dentro del umbral. */
  cov: Partial<Record<Cat, number>>
  /** Tiempo promedio por categoría (cada valor topado a 20 min). */
  mt: Partial<Record<Cat, number>>
  /** Combinaciones unidad-categoría dentro del umbral (lo que se maximiza). */
  S1: number
  div: number
  mtAll: number
  /** Unidades con alguna categoría de servicio fuera del umbral. */
  low: PorUnidad[]
  K: number
  conc: number
}

export interface Opcion {
  k: 'A' | 'B' | 'C'
  th: number
  cap: number
  nombre: string
  desc: string
}

/** A responde a un umbral inmediato (2 min); B y C a umbrales mayores (4 y 6 min). */
export const OPCIONES: Opcion[] = [
  { k: 'A', th: 2, cap: 6, nombre: 'Opción A · Recomendada', desc: 'Proximidad inmediata' },
  { k: 'B', th: 4, cap: 4, nombre: 'Opción B · Alternativa', desc: 'Proximidad alta' },
  { k: 'C', th: 6, cap: 4, nombre: 'Opción C · Alternativa', desc: 'Proximidad intermedia' },
]

export interface Simulador {
  /** Las categorías de servicio que se evalúan. */
  svc: Cat[]
  /** Edificios que pueden recibir un servicio (las bases conectadas a la red). */
  sitios: string[]
  evaluar: (pares: Par[], th: number) => Evaluacion
  resolver: (o: Opcion) => { o: Opcion; base: Evaluacion; e: Evaluacion }
  /** Edificios que ya tienen un servicio de esa categoría. */
  anfitriones: (c: Cat) => Set<string>
}

const TOPE = 20

export function simulador(a: Accesibilidad): Simulador {
  const { velocidad: v } = a.res.params
  const svc = SERVICIOS.filter((c) => a.cats.includes(c))
  const otras = a.cats.filter((c) => !svc.includes(c))
  const sitios = a.res.bases.filter((b) => (a.res.nodoBase.get(b.id) ?? -1) >= 0).map((b) => b.id)
  const ids = a.unidades.flatMap((u) => u.ids)
  // tiempo desde cada base a un servicio nuevo en la PB de cada sitio
  const hyp = new Map<string, Map<string, number>>()
  for (const id of ids) {
    const m = new Map<string, number>()
    const arbol = a.res.arboles.get(id)
    for (const s of sitios) {
      const n = a.res.nodoBase.get(s) ?? -1
      m.set(s, s === id ? bajarDe(a, id) : arbol && n >= 0 ? bajarDe(a, id) + arbol.dist[n] / v : Infinity)
    }
    hyp.set(id, m)
  }
  const cur = new Map<string, Partial<Record<Cat, number>>>()
  for (const id of ids) {
    const t: Partial<Record<Cat, number>> = {}
    for (const c of svc) {
      let m = Infinity
      for (const f of a.porBase.get(id) ?? []) if (esFila(f) && f.cat === c && f.tot < m) m = f.tot
      t[c] = m
    }
    cur.set(id, t)
  }
  const otrasAcc = new Map<string, number>()
  const othAcc = (u: Unidad, th: number) => {
    const k = `${u.k}|${th}`
    if (!otrasAcc.has(k))
      otrasAcc.set(
        k,
        otras.filter((c) => {
          const b = mejor(a, u, c)
          return b && dentro(b.tot, th)
        }).length,
      )
    return otrasAcc.get(k)!
  }
  const evn = new Map(a.unidades.map((u) => [u.k, evaluables(a, u).length]))
  const unidadDeSitio = (s: string) => unidadDe(a, s)?.k ?? s
  const anfitriones = (c: Cat) => new Set(a.destinos.filter((d) => categoriaDe(d) === c && d.edificio).map((d) => d.edificio!))

  const evaluar = (pares: Par[], th: number): Evaluacion => {
    const per: PorUnidad[] = a.unidades.map((u) => {
      const t: Partial<Record<Cat, number>> = {}
      for (const c of svc)
        t[c] =
          u.ids.reduce((acc, id) => {
            let m = cur.get(id)![c]!
            for (const p of pares) if (p.c === c) m = Math.min(m, hyp.get(id)!.get(p.s)!)
            return acc + m
          }, 0) / u.ids.length
      const acc4 = svc.filter((c) => dentro(t[c]!, th)).length
      return { u, t, acc4, acc8: acc4 + othAcc(u, th), ev: evn.get(u.k)! }
    })
    const cov: Partial<Record<Cat, number>> = {}
    const mt: Partial<Record<Cat, number>> = {}
    const n = Math.max(1, per.length)
    for (const c of svc) {
      cov[c] = per.filter((x) => dentro(x.t[c]!, th)).length
      mt[c] = per.reduce((acc, x) => acc + Math.min(x.t[c]!, TOPE), 0) / n
    }
    return {
      pares,
      th,
      per,
      cov,
      mt,
      S1: per.reduce((acc, x) => acc + x.acc4, 0),
      div: per.reduce((acc, x) => acc + x.acc8, 0) / n,
      mtAll: svc.length ? svc.reduce((acc, c) => acc + mt[c]!, 0) / svc.length : 0,
      low: per.filter((x) => x.acc4 < svc.length),
      K: 0,
      conc: 0,
    }
  }

  const puntuar = (e: Evaluacion, peores: string[]): Evaluacion => {
    const prom = (x: PorUnidad) => (svc.length ? svc.reduce((s, c) => s + Math.min(x.t[c]!, TOPE), 0) / svc.length : 0)
    const sel = e.per.filter((x) => peores.includes(x.u.k))
    const wm = sel.reduce((s, x) => s + prom(x), 0) / Math.max(1, peores.length)
    let conc = 0
    for (let i = 0; i < e.pares.length; i++)
      for (let j = i + 1; j < e.pares.length; j++) {
        const p = e.pares[i]
        const q = e.pares[j]
        if (p.c !== q.c) continue
        const ar = a.res.arboles.get(p.s)
        const nq = a.res.nodoBase.get(q.s) ?? -1
        if (ar && nq >= 0 && ar.dist[nq] / v <= e.th) conc++
      }
    e.K = e.mtAll + wm
    e.conc = conc
    return e
  }
  const cmp = (p: Evaluacion, q: Evaluacion) => q.S1 - p.S1 || p.K - q.K || p.conc - q.conc

  const pares: Par[] = []
  for (const c of svc) {
    const h = anfitriones(c)
    for (const s of sitios) if (!h.has(s)) pares.push({ c, s })
  }

  const resolver = (o: Opcion) => {
    const base = evaluar([], o.th)
    const peores = base.per
      .map((x) => ({ k: x.u.k, m: svc.length ? svc.reduce((s, c) => s + Math.min(x.t[c]!, TOPE), 0) / svc.length : 0 }))
      .sort((p, q) => q.m - p.m)
      .slice(0, 3)
      .map((x) => x.k)
    puntuar(base, peores)
    let haz: { idx: number[]; e: Evaluacion }[] = [{ idx: [], e: base }]
    let mejorE = base
    const ANCHO = 70
    for (let paso = 0; paso < o.cap; paso++) {
      const nx = new Map<string, { idx: number[]; e: Evaluacion }>()
      for (const st of haz)
        for (let i = 0; i < pares.length; i++) {
          if (st.idx.includes(i)) continue
          const p = pares[i]
          // una unidad no recibe dos servicios de la misma categoría
          if (st.idx.some((j) => pares[j].c === p.c && unidadDeSitio(pares[j].s) === unidadDeSitio(p.s))) continue
          const idx = [...st.idx, i].sort((x, y) => x - y)
          const key = idx.join(',')
          if (nx.has(key)) continue
          nx.set(key, { idx, e: puntuar(evaluar(idx.map((j) => pares[j]), o.th), peores) })
        }
      haz = [...nx.values()].sort((p, q) => cmp(p.e, q.e)).slice(0, ANCHO)
      if (!haz.length || haz[0].e.S1 <= mejorE.S1) break
      mejorE = haz[0].e
    }
    return { o, base, e: mejorE }
  }

  return { svc, sitios, evaluar, resolver, anfitriones }
}

/** Cómo cambia un ranking con una opción: por unidad, el valor y el lugar antes y después. */
export function cambioRanking(e: Evaluacion, base: Evaluacion, key: string): { u: Unidad; a: number; n: number; ra: number; rn: number }[] {
  const f = (y: PorUnidad) => (key === 'div' ? y.acc8 : key === 'out' ? y.ev - y.acc8 : (y.t[key as Cat] ?? Infinity))
  const L = e.per.map((x, i) => ({ u: x.u, a: f(base.per[i]), n: f(x), ra: 0, rn: 0 }))
  const alto = key === 'div'
  const ord = (xs: number[]) => xs.slice().sort((p, q) => (alto ? q - p : p - q))
  const ra = ord(L.map((x) => x.a))
  const rn = ord(L.map((x) => x.n))
  for (const x of L) {
    x.ra = ra.indexOf(x.a) + 1
    x.rn = rn.indexOf(x.n) + 1
  }
  return L.sort((p, q) => (alto ? q.n - p.n || q.a - p.a : p.n - q.n || p.a - q.a))
}

// Estado de la pestaña «Recorridos» (al estilo del Campus Access Explorer): los resultados (calculados una vez para el
// panel, el 3D y la planta), la lectura de accesibilidad por unidad, qué está elegido (unidad, umbral, servicio…) y lo
// que el mapa dibuja en cada sub-pestaña.
import { useMemo } from 'react'
import { create } from 'zustand'
import { useApp } from './store.ts'
import { calcularRecorridos, recorridosDe, type ArchivoRecorridos, type ParamsRecorridos, type ResultadoRecorridos } from '../engine/recorridos.ts'
import {
  analizar,
  bandaT,
  CAT,
  categoriaDe,
  cobertura,
  camino,
  esFila,
  filasDe,
  glifoDe,
  indicadores,
  isocrona,
  mejor,
  OPCIONES,
  puntoDe,
  ranking,
  SERVICIOS,
  simulador,
  unidad,
  type Accesibilidad,
  type Cat,
  type Evaluacion,
  type Fila,
  type Glifo,
  type Opcion,
  type Simulador,
  type Unidad,
} from '../engine/accesibilidad.ts'

let ultimo: { a: ArchivoRecorridos; p: ParamsRecorridos | undefined; r: ResultadoRecorridos } | null = null

function resultado(a: ArchivoRecorridos | null | undefined, p: ParamsRecorridos | undefined): ResultadoRecorridos | null {
  if (!a) return null
  if (ultimo && ultimo.a === a && ultimo.p === p) return ultimo.r
  const r = calcularRecorridos(a, recorridosDe(p))
  ultimo = { a, p, r }
  return r
}

/** Los recorridos del proyecto con sus parámetros (null: la carpeta no trae recorridos.json). */
export function useRecorridos(): ResultadoRecorridos | null {
  const a = useApp((s) => s.data?.recorridos)
  const p = useApp((s) => s.params.recorridos)
  return resultado(a, p)
}

export interface Solucion {
  o: Opcion
  base: Evaluacion
  e: Evaluacion
}

let ultimaAcc: { r: ResultadoRecorridos; u: string[][]; a: Accesibilidad; sim?: Simulador; sol?: Solucion[] } | null = null

/** La accesibilidad por unidad (los edificios unidos del proyecto cuentan como una). */
export function useAccesibilidad(): Accesibilidad | null {
  const r = useRecorridos()
  const unidos = useApp((s) => s.params.edificiosUnidos)
  if (!r) return null
  if (!ultimaAcc || ultimaAcc.r !== r || ultimaAcc.u !== unidos) ultimaAcc = { r, u: unidos, a: analizar(r, unidos ?? []) }
  return ultimaAcc.a
}

/** El simulador de oportunidades y las tres opciones resueltas (se calculan una vez por resultado). */
export function oportunidadesDe(a: Accesibilidad): { sim: Simulador; sol: Solucion[] } {
  const c = ultimaAcc && ultimaAcc.a === a ? ultimaAcc : null
  const sim = c?.sim ?? simulador(a)
  const sol = c?.sol ?? OPCIONES.map((o) => sim.resolver(o))
  if (c) {
    c.sim = sim
    c.sol = sol
  }
  return { sim, sol }
}

export type Vista = 'exp' | 'mat' | 'hal' | 'opp' | 'met'

interface SelRecorrido {
  vista: Vista
  /** Clave de la unidad elegida (null: la primera con datos). */
  unidad: string | null
  umbral: number
  /** Isócrona completa o solo hasta el umbral (lo demás en gris). */
  iso: 'full' | 'thr'
  /** Iconos: el más cercano de cada categoría o todas las opciones. */
  vis: 'near' | 'all'
  /** Categorías ocultas en «Todas las opciones». */
  ocultas: Cat[]
  /** Destino elegido: su ruta se dibuja y su detalle flota en el mapa. */
  sel: string | null
  /** Matriz: categoría de la celda elegida. */
  matC: Cat | null
  /** Hallazgos: indicador del ranking. */
  rk: string
  /** Oportunidades: 0 = actual, 1…3 = opción A, B, C. */
  oV: number
  oMap: Cat
  oRk: string
  /** Edificios unidos: ver los valores de cada uno. */
  indiv: boolean
  set: (s: Partial<Omit<SelRecorrido, 'set'>>) => void
}

export const useSelRecorrido = create<SelRecorrido>((set) => ({
  vista: 'exp',
  unidad: null,
  umbral: 4,
  iso: 'full',
  vis: 'near',
  ocultas: [],
  sel: null,
  matC: null,
  rk: 'div',
  oV: 1,
  oMap: 'HEALTH',
  oRk: 'div',
  indiv: false,
  set: (s) => set(s),
}))

/** La unidad elegida (o la primera con datos). */
export function unidadElegida(a: Accesibilidad, k: string | null): Unidad | undefined {
  return unidad(a, k) ?? a.unidades.find((u) => isocrona(a, u)) ?? a.unidades[0]
}

/** Las filas que se ven como iconos: el más cercano de cada categoría, o todas las de las categorías visibles. */
export function filasVisibles(a: Accesibilidad, u: Unidad, vis: 'near' | 'all', ocultas: Cat[]): Fila[] {
  if (vis === 'near') return a.cats.map((c) => mejor(a, u, c)).filter((f): f is Fila => !!f)
  return filasDe(a, u).filter((f): f is Fila => esFila(f) && !ocultas.includes(f.cat))
}

/** Nombre del edificio donde está un servicio («Exterior» si tiene punto propio). */
export function nombreSitio(a: Accesibilidad, id: string | null): string {
  if (!id) return 'Exterior'
  const u = a.unidades.find((x) => x.ids.includes(id))
  const b = a.res.bases.find((x) => x.id === id)
  if (u && u.ids.length > 1) return `${u.nombre} (${b?.nombre ?? id})`
  return u?.nombre ?? b?.nombre ?? id
}

// ---------------------------------------------------------------- lo que dibuja el mapa

export interface IconoMapa {
  id: string
  /** Punto (base o destino exterior) donde se agrupa. */
  en: string
  x: number
  y: number
  glifo: Glifo
  /** Minutos (null: sin color de banda). */
  t: number | null
  nombre: string
  detalle: string
  atenuado?: boolean
  nuevo?: boolean
}

export interface EscenaRecorridos {
  a: Accesibilidad
  u: Unidad | undefined
  /** Minutos por nodo de la red (null: red sin colorear). */
  tm: Float64Array | null
  /** Bandas que se colorean (las mayores van en gris). */
  lim: number
  iconos: IconoMapa[]
  /** Bases resaltadas (la unidad elegida). */
  elegidas: Set<string>
  /** Relleno de cada base (banda 1…5). */
  relleno: Map<string, number>
  /** Anillo azul: sitios con un servicio propuesto. */
  anillos: Set<string>
  rutas: number[][]
  modo: { tipo: 'calc' | 'ref' | 'hyp'; titulo: string; texto: string }
  nota?: string
}

const fmt1 = (x: number) => (Math.round(x * 2) / 2).toLocaleString('es-MX', { minimumFractionDigits: 1 })

function iconoDe(a: Accesibilidad, f: Fila): IconoMapa {
  const p = puntoDe(a, f.destino)
  return {
    id: f.destino.id,
    en: p.en,
    x: p.x,
    y: p.y,
    glifo: glifoDe(f.destino),
    t: f.tot,
    nombre: f.destino.nombre,
    detalle: `${CAT[f.cat].nombre} · ${nombreSitio(a, f.destino.edificio)} · ${fmt1(f.tot)} min${f.enSitio ? ' · en sitio' : ` · ${Math.round(f.dist).toLocaleString('es-MX')} m`}`,
  }
}

export function useEscenaRecorridos(): EscenaRecorridos | null {
  const a = useAccesibilidad()
  const s = useSelRecorrido()
  return useMemo(() => {
    if (!a) return null
    const u = unidadElegida(a, s.unidad)
    const esc: EscenaRecorridos = {
      a,
      u,
      tm: null,
      lim: s.iso === 'thr' ? bandaT(s.umbral) : 5,
      iconos: [],
      elegidas: new Set(u?.ids ?? []),
      relleno: new Map(),
      anillos: new Set(),
      rutas: [],
      modo: { tipo: 'ref', titulo: '', texto: '' },
    }
    const conUnidad = (filas: Fila[], sel: string | null) => {
      if (!u) return
      esc.tm = isocrona(a, u)
      if (!esc.tm) return
      esc.iconos = filas.map((f) => iconoDe(a, f))
      const f = sel ? filasDe(a, u).find((x) => esFila(x) && x.destino.id === sel) : null
      if (f && esFila(f)) esc.rutas = u.ids.map((id) => camino(a, id, f.destino)).filter((x): x is number[] => !!x)
    }
    if (s.vista === 'opp') {
      const { sim, sol } = oportunidadesDe(a)
      const so = s.oV ? sol[s.oV - 1] : null
      const th = so ? so.o.th : s.umbral
      const mc = a.cats.includes(s.oMap) ? s.oMap : (SERVICIOS.find((c) => a.cats.includes(c)) ?? s.oMap)
      const cur = so ? so.e : sim.evaluar([], th)
      esc.lim = 5
      esc.elegidas = new Set()
      esc.tm = cobertura(a, mc, cur.pares)
      for (const x of cur.per) for (const id of x.u.ids) esc.relleno.set(id, bandaT(x.t[mc] ?? Infinity))
      for (const p of cur.pares) esc.anillos.add(p.s)
      const existentes: IconoMapa[] = a.destinos
        .filter((d) => SERVICIOS.includes(categoriaDe(d)!))
        .map((d) => {
          const p = puntoDe(a, d)
          return { id: d.id, en: p.en, x: p.x, y: p.y, glifo: glifoDe(d), t: null, nombre: `${d.nombre} (existente)`, detalle: `${CAT[categoriaDe(d)!].nombre} · ${nombreSitio(a, d.edificio)}`, atenuado: true }
        })
      const nuevos: IconoMapa[] = cur.pares.map((p) => {
        const b = a.res.bases.find((x) => x.id === p.s)!
        return { id: `NEW_${p.c}_${p.s}`, en: p.s, x: b.x, y: b.y, glifo: CAT[p.c].glifo, t: null, nombre: `${CAT[p.c].nombre} nuevo (propuesto)`, detalle: `${CAT[p.c].nombre} · ${nombreSitio(a, p.s)}`, nuevo: true }
      })
      esc.iconos = [...existentes, ...nuevos]
      esc.modo = so
        ? { tipo: 'hyp', titulo: so.o.nombre, texto: `umbral ${th} min · ${cur.pares.length} servicios nuevos (azul). Existentes atenuados.` }
        : { tipo: 'ref', titulo: 'Estado actual', texto: `servicios existentes. Cobertura de ${CAT[mc].plural.toLowerCase()}.` }
      esc.nota = `Red: minutos a pie hasta ${CAT[mc].plural.toLowerCase()}${so ? ' (existentes + propuestos)' : ''}. Relleno de edificios: su tiempo a esa categoría.`
      return esc
    }
    if (!u) return esc
    if (s.vista === 'mat') {
      const b = s.matC ? mejor(a, u, s.matC) : null
      conUnidad(b ? [b] : [], b ? b.destino.id : null)
      esc.modo = { tipo: 'ref', titulo: 'Matriz', texto: `${u.nombre} seleccionado. Clic en una fila para su isócrona; en una celda para la ruta.` }
      return esc
    }
    conUnidad(filasVisibles(a, u, s.vis, s.ocultas), s.sel)
    if (s.vista === 'hal') {
      const inds = indicadores(a)
      const ind = inds.find((x) => x.k === s.rk) ?? inds[0]
      if (ind.tiempo) for (const o of ranking(a, ind, s.umbral)) for (const id of o.u.ids) esc.relleno.set(id, bandaT(o.x))
      esc.modo = { tipo: 'ref', titulo: `Hallazgos · umbral ${s.umbral} min`, texto: `isócrona y servicios de ${u.nombre}.` }
      return esc
    }
    const sinNivel = u.ids.some((id) => a.res.bases.find((b) => b.id === id)?.nivel === null)
    esc.modo = esc.tm
      ? {
          tipo: 'calc',
          titulo: `Isócrona desde ${u.nombre}`,
          texto: `${u.ids.length > 1 ? '(promedio de sus edificios) ' : ''}· minutos por la red${sinNivel ? ', desde el acceso (sin nivel de trabajo registrado)' : ', incluida la bajada desde el nivel de trabajo'}. Iconos: ${s.vis === 'near' ? 'el más cercano de cada categoría' : 'todas las opciones'}.`,
        }
      : { tipo: 'ref', titulo: u.nombre, texto: 'Sin datos como origen: el punto no está conectado a la red.' }
    esc.nota = 'El color significa minutos en la red, en los iconos y en las tablas.'
    return esc
  }, [a, s.vista, s.unidad, s.umbral, s.iso, s.vis, s.ocultas, s.sel, s.matC, s.rk, s.oV, s.oMap])
}

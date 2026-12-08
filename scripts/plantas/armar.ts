// Arma _entrada/plantas.json: las plantas arquitectónicas limpias (extraer.mjs), alineadas con el modelo 3D.
//
// Cada DWG viene en su propio sistema de coordenadas (unos locales, otros geográficos y girados), así que se alinea
// contra los bordes de los espacios del modelo en ese edificio y nivel: se busca el giro por las orientaciones
// dominantes de ambos dibujos, el desplazamiento sobre un mapa de distancias a los muros y al final un ajuste fino
// (ICP). Lo que no alinea bien (error alto) se reporta y no se incluye.
//
// Uso: node scripts/plantas/armar.ts [carpeta_dwg=_planos_dwg] [--forzar]
//   - .cache/plantas/<archivo>.json   la extracción de cada DWG (se reutiliza si el DWG no cambió)
//   - .cache/plantas/reporte.md        error de alineación por planta
//   - .cache/plantas/<edif>_<nivel>.svg  modelo + planta alineada, para revisarlas a ojo
//   - _entrada/plantas.json           lo que lee la app
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { dataset, leerParte } from '../../src/io/load.ts'
import { ENTRADA } from './entrada.ts'
import { DEFAULTS, ORDEN_NIVELES as NIVELES_ORDEN } from '../../src/engine/params.ts'
import { prepare } from '../../src/engine/prepare.ts'

const carpeta = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '_planos_dwg'
const forzar = process.argv.includes('--forzar')
const CACHE = '.cache/plantas'
fs.mkdirSync(CACHE, { recursive: true })

type Cat = 'muros' | 'columnas' | 'cancel' | 'puertas' | 'escaleras'
interface Extraccion {
  archivo: string
  segs: Record<Cat, number[]>
}

/**
 * Edificio (clave anónima) y nivel desde el nombre del archivo: E5_N2_ARQ → 5 · N2; REC → 11; ES → A. Las láminas
 * sin nivel en el nombre (las del Edificio 8: «… A01…») toman el edificio de su carpeta y el nivel queda por
 * adivinar (null): se prueban contra cada nivel del edificio en el modelo.
 */
function edificioNivel(archivo: string): [string, string | null] | null {
  const m = /^(E(\d+)|REC|ES)_(N[A-Z0-9]+)_/i.exec(path.basename(archivo))
  if (m) return [m[2] ?? (m[1].toUpperCase() === 'REC' ? '11' : 'A'), m[3].toUpperCase()]
  const c = /Edificio (\d+)\b/i.exec(archivo)
  if (!c) return null
  const l = /\b(A\d\d)\b/.exec(path.basename(archivo))
  return [c[1], (l && LAMINAS[l[1]]) || null]
}

/**
 * Láminas del Edificio 8 (sin nivel en el nombre): el nivel sale del título de cada una. Las que no son planta de
 * un nivel ocupable (cortes, azoteas) se saltan con su motivo.
 */
const LAMINAS: Record<string, string> = { A01: 'N1', A02: 'N2' } // «PLANTA BAJA», «PLANTA NIVEL 2»
const LAMINAS_FUERA: Record<string, string> = { A03: 'azotea-terraza', A04: 'corte longitudinal', A05: 'cortes transversales', A06: 'corte transversal', A07: 'azotea' }

/**
 * Bases sin nombre que pertenecen a un edificio (un punto dentro de cada una, en coordenadas de mundo). El nombre de
 * una base sale de los espacios que contiene; estas no tienen, o son una parte del edificio sin espacios:
 * - 1: la barra de 87 m al norte del Edificio 2 (el modelo no tiene espacios del Edificio 1).
 * - 2: el vestíbulo de 15 m al poniente de su base (las plantas miden 79 m: base + vestíbulo).
 */
const BASES_EXTRA: Record<string, [number, number][]> = { '1': [[7525, 742]], '2': [[7489, 720]] }

// ── 1. extraer (un proceso por archivo) ─────────────────────────────────────────────────────────────────────────
const dwgs: string[] = []
const walk = (d: string) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.dwg$/i.test(e.name) && dwgs.push(path.join(d, e.name))))
walk(carpeta)
const extracciones = new Map<string, Extraccion>()
const fuera: { archivo: string; e: string; motivo: string }[] = []
for (const f of dwgs.sort()) {
  if (!edificioNivel(f)) continue
  const l = /\b(A\d\d)\b/.exec(path.basename(f))
  if (l && LAMINAS_FUERA[l[1]] && /Edificio \d+/i.test(f)) {
    fuera.push({ archivo: path.basename(f), e: edificioNivel(f)![0], motivo: LAMINAS_FUERA[l[1]] })
    continue
  }
  const out = path.join(CACHE, path.basename(f).replace(/\.dwg$/i, '.json'))
  if (forzar || !fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(f).mtimeMs) {
    const r = spawnSync(process.execPath, ['scripts/plantas/extraer.mjs', f, out], { encoding: 'utf8' })
    if (r.status !== 0 || !fs.existsSync(out)) {
      console.log(`✗ ${path.basename(f)}: no se pudo leer (${(r.stderr || '').split('\n').find((l) => /Error/.test(l)) ?? r.status})`)
      continue
    }
  }
  extracciones.set(f, JSON.parse(fs.readFileSync(out, 'utf8')))
}

// ── 2. el modelo: bordes de los espacios por edificio y nivel, en coordenadas de mundo ──────────────────────────
const leer = async (f: 'modelo' | 'bases') => {
  const b = fs.readFileSync(path.join('_entrada', ENTRADA[f]))
  return leerParte(f, ENTRADA[f], b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const d = dataset({ ...(await leer('modelo')), ...(await leer('bases')) })!
const pr = prepare(d, DEFAULTS)
const [ox, oy] = d.origin
const bordes = new Map<string, number[]>()
const huellas = new Map<string, number[][]>()
for (const s of pr.spaces) {
  const k = `${s.edificio}|${s.nivel}`
  // edges: [x0,y0,x1,y1,…] por arista; tris: triángulos de la huella. Ambos en coordenadas locales → mundo
  const v = bordes.get(k) ?? []
  for (let i = 0; i < s.edges.length; i += 2) v.push(s.edges[i] + ox, s.edges[i + 1] + oy)
  bordes.set(k, v)
  huellas.set(k, [...(huellas.get(k) ?? []), s.tris.map((n, i) => n + (i % 2 ? oy : ox))])
}

/** Base(s) de cada edificio en coordenadas de mundo: polígonos [x,y,…]. Las compartidas («5 · 6») van a ambos. */
const basesDe = new Map<string, number[][]>()
const enPoligono = (x: number, y: number, p: number[]) => {
  let dentro = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) dentro = !dentro
  return dentro
}
const area = (p: number[]) => {
  let a = 0
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]
  return Math.abs(a / 2)
}
for (const b of pr.buildings) {
  if (!b.outline) continue
  const pts = b.outline.pts.map((v, i) => v + (i % 2 ? oy : ox))
  for (const n of b.nombre.split(' · ').filter(Boolean)) basesDe.set(n, [...(basesDe.get(n) ?? []), pts])
  for (const [e, ps] of Object.entries(BASES_EXTRA))
    if (ps.some(([x, y]) => enPoligono(x, y, pts)) && area(pts) < 5000) basesDe.set(e, [...(basesDe.get(e) ?? []), pts])
}
/** Segmentos [x0,y0,x1,y1,…] del contorno de las bases de un edificio. */
const huellaSegs = (e: string) => {
  const out: number[] = []
  for (const p of basesDe.get(e) ?? []) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) out.push(p[j], p[j + 1], p[i], p[i + 1])
  return out
}
type Caja = [number, number, number, number]
const cajaDe = (v: number[]): Caja => {
  const c: Caja = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < v.length; i += 2) (c[0] = Math.min(c[0], v[i])), (c[1] = Math.min(c[1], v[i + 1])), (c[2] = Math.max(c[2], v[i])), (c[3] = Math.max(c[3], v[i + 1]))
  return c
}

// ── 3. alineación ───────────────────────────────────────────────────────────────────────────────────────────────
/** Puntos cada `paso` m a lo largo de segmentos [x0,y0,x1,y1,…]. */
function muestrear(segs: number[], paso: number): number[] {
  const out: number[] = []
  for (let i = 0; i < segs.length; i += 4) {
    const [x0, y0, x1, y1] = [segs[i], segs[i + 1], segs[i + 2], segs[i + 3]]
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / paso))
    for (let k = 0; k <= n; k++) out.push(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n)
  }
  return out
}

/** Histograma de orientaciones (módulo 90°, en grados enteros) pesado por largo; picos suavizados. */
function orientaciones(segs: number[]): number[] {
  const h = new Array(90).fill(0)
  for (let i = 0; i < segs.length; i += 4) {
    const dx = segs[i + 2] - segs[i], dy = segs[i + 3] - segs[i + 1]
    const L = Math.hypot(dx, dy)
    if (L < 0.5) continue
    const a = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 90
    h[Math.round(a) % 90] += L
  }
  const s = h.map((_, i) => h[(i + 89) % 90] * 0.5 + h[i] + h[(i + 1) % 90] * 0.5)
  return s
    .map((v, i) => [v, i] as const)
    .filter(([v, i]) => v >= s[(i + 89) % 90] && v >= s[(i + 1) % 90] && v > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3)
    .map(([, i]) => i)
}

/**
 * Orientación dominante de un dibujo (grados, módulo 90) con precisión de décimas: el pico del histograma afinado con
 * la media de los segmentos a ±2° de él, pesada por largo. null si no hay segmentos largos.
 */
function orientacionFina(segs: number[]): number | null {
  const pico = orientaciones(segs)[0]
  if (pico == null) return null
  let suma = 0, peso = 0
  for (let i = 0; i < segs.length; i += 4) {
    const dx = segs[i + 2] - segs[i], dy = segs[i + 3] - segs[i + 1]
    const L = Math.hypot(dx, dy)
    if (L < 0.5) continue
    let a = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 90
    let d = a - pico
    if (d > 45) d -= 90
    if (d < -45) d += 90
    if (Math.abs(d) > 2) continue
    suma += d * L
    peso += L
  }
  return peso ? (((pico + suma / peso) % 90) + 90) % 90 : pico
}

/** Mapa de distancias (m, tope 3) a los puntos de los muros, en una rejilla de `res` m. */
class MapaDist {
  x0: number
  y0: number
  w: number
  h: number
  d: Float32Array
  res: number
  constructor(pts: number[], res = 0.25, margen = 6) {
    this.res = res
    let b = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pts.length; i += 2) b = [Math.min(b[0], pts[i]), Math.min(b[1], pts[i + 1]), Math.max(b[2], pts[i]), Math.max(b[3], pts[i + 1])]
    this.x0 = b[0] - margen
    this.y0 = b[1] - margen
    this.w = Math.ceil((b[2] - b[0] + 2 * margen) / res) + 1
    this.h = Math.ceil((b[3] - b[1] + 2 * margen) / res) + 1
    const INF = 1e9
    const g = new Float32Array(this.w * this.h).fill(INF)
    for (let i = 0; i < pts.length; i += 2) g[Math.round((pts[i + 1] - this.y0) / res) * this.w + Math.round((pts[i] - this.x0) / res)] = 0
    // distancia aproximada en dos pasadas (chamfer 3-4)
    const W = this.w
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        let v = g[i]
        if (x > 0) v = Math.min(v, g[i - 1] + 3)
        if (y > 0) v = Math.min(v, g[i - W] + 3, x > 0 ? g[i - W - 1] + 4 : INF, x < W - 1 ? g[i - W + 1] + 4 : INF)
        g[i] = v
      }
    for (let y = this.h - 1; y >= 0; y--)
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x
        let v = g[i]
        if (x < W - 1) v = Math.min(v, g[i + 1] + 3)
        if (y < this.h - 1) v = Math.min(v, g[i + W] + 3, x < W - 1 ? g[i + W + 1] + 4 : INF, x > 0 ? g[i + W - 1] + 4 : INF)
        g[i] = v
      }
    this.d = g.map((v) => Math.min(3, (v / 3) * res))
  }
  en(x: number, y: number) {
    const i = Math.round((x - this.x0) / this.res), j = Math.round((y - this.y0) / this.res)
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 3 : this.d[j * this.w + i]
  }
}

interface Transf {
  /** giro (rad) y traslado: mundo = R·(dwg) + t */
  th: number
  tx: number
  ty: number
}
const aplicar = (T: Transf, x: number, y: number): [number, number] => [Math.cos(T.th) * x - Math.sin(T.th) * y + T.tx, Math.sin(T.th) * x + Math.cos(T.th) * y + T.ty]

/** Costo de llevar los puntos del modelo al DWG con la inversa de T: distancia media (con tope) a los muros. */
function costo(mapa: MapaDist, modelo: number[], T: Transf, n = Infinity): number {
  const c = Math.cos(-T.th), s = Math.sin(-T.th)
  let suma = 0, k = 0
  const paso = Math.max(2, 2 * Math.floor(modelo.length / 2 / Math.min(n, modelo.length / 2)))
  for (let i = 0; i < modelo.length; i += paso) {
    const x = modelo[i] - T.tx, y = modelo[i + 1] - T.ty
    suma += mapa.en(c * x - s * y, s * x + c * y)
    k++
  }
  return suma / k
}

/**
 * Alinea los segmentos del DWG con los puntos de referencia (`ref`: bordes del modelo y, si hace falta, muros ya
 * alineados de otro nivel). `giros` (grados) limita los giros a probar; si no, salen de las orientaciones dominantes.
 */
function alinear(dwgSegs: number[], ref: number[], giros?: number[], giroFijo = false): { T: Transf; error: number } {
  const ptsD = muestrear(dwgSegs, 0.2)
  const ptsM = muestrear(ref, 0.3)
  const mapa = new MapaDist(ptsD)
  const angulos = new Set<number>(giros ?? [])
  if (!giros) {
    const oD = orientaciones(dwgSegs), oM = orientaciones(ref)
    for (const a of oM) for (const b of oD) for (let k = 0; k < 4; k++) angulos.add((((a - b + 90 * k) % 360) + 360) % 360)
  }
  // centro del modelo y caja del DWG: el traslado se busca en toda la caja del dibujo
  let cmx = 0, cmy = 0
  for (let i = 0; i < ptsM.length; i += 2) (cmx += ptsM[i]), (cmy += ptsM[i + 1])
  cmx /= ptsM.length / 2
  cmy /= ptsM.length / 2
  const xs = { a: mapa.x0 + 6, b: mapa.x0 + mapa.w * mapa.res - 6 }
  const ys = { a: mapa.y0 + 6, b: mapa.y0 + mapa.h * mapa.res - 6 }
  let mejor: { T: Transf; c: number } = { T: { th: 0, tx: 0, ty: 0 }, c: Infinity }
  for (const g of angulos) {
    const th = (g * Math.PI) / 180
    // el centro del modelo cae en (px, py) del DWG: t = cm − R·p
    const paso = Math.max(1, Math.min(xs.b - xs.a, ys.b - ys.a) / 120)
    for (let px = xs.a; px <= xs.b; px += paso)
      for (let py = ys.a; py <= ys.b; py += paso) {
        const T = { th, tx: cmx - (Math.cos(th) * px - Math.sin(th) * py), ty: cmy - (Math.sin(th) * px + Math.cos(th) * py) }
        const c = costo(mapa, ptsM, T, 120)
        if (c < mejor.c) mejor = { T, c }
      }
  }
  // ajuste fino: giro ±2° y traslado ±1.5 m, cada vez más fino
  let { T } = mejor
  let c = costo(mapa, ptsM, T, 800)
  for (const [da, dt] of [[1, 0.5], [0.4, 0.2], [0.15, 0.08], [0.05, 0.03], [0.02, 0.01]]) {
    let mejoro = true
    while (mejoro) {
      mejoro = false
      for (const [a, x, y] of [[da, 0, 0], [-da, 0, 0], [0, dt, 0], [0, -dt, 0], [0, 0, dt], [0, 0, -dt]]) {
        if (giroFijo && a) continue
        // girar alrededor del centro del modelo para no arrastrar el traslado
        const th = T.th + (a * Math.PI) / 180
        const [qx, qy] = [cmx - T.tx, cmy - T.ty]
        const pD = [Math.cos(-T.th) * qx - Math.sin(-T.th) * qy, Math.sin(-T.th) * qx + Math.cos(-T.th) * qy]
        const N = { th, tx: cmx - (Math.cos(th) * pD[0] - Math.sin(th) * pD[1]) + x, ty: cmy - (Math.sin(th) * pD[0] + Math.cos(th) * pD[1]) + y }
        const cn = costo(mapa, ptsM, N, 800)
        if (cn < c - 1e-5) {
          T = N
          c = cn
          mejoro = true
        }
      }
    }
  }
  return { T, error: costo(mapa, ptsM, T) }
}

// ── 4. alinear cada planta y escribir ───────────────────────────────────────────────────────────────────────────
interface Plano {
  edificio: string
  nivel: string
  archivo: string
  error: number
  transf: Transf
  segs: Record<Cat, number[]>
}
const UMBRAL = 0.35 // m: distancia media de los bordes del modelo a los muros alineados
const r2 = (n: number) => Math.round(n * 100) / 100
const largo = (v: number[]) => {
  let L = 0
  for (let i = 0; i < v.length; i += 4) L += Math.hypot(v[i + 2] - v[i], v[i + 3] - v[i + 1])
  return L
}
const transformar = (T: Transf, v: number[]) => {
  const out: number[] = []
  for (let i = 0; i < v.length; i += 2) out.push(...aplicar(T, v[i], v[i + 1]))
  return out
}
const grados = (th: number) => ((((th * 180) / Math.PI) % 360) + 360) % 360
const difAng = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

interface Caso {
  f: string
  ex: Extraccion
  e: string
  n: string
  modelo: number[]
  /** largo de los bordes del modelo en este nivel (m): cuánta referencia hay */
  L: number
  guia: number[]
  T?: Transf
  error?: number
  /** error contra los bordes del propio modelo (para aceptar o no) */
  errModelo?: number
  via?: string
  /** la referencia incluye la base del edificio (el modelo tiene pocos o ningún espacio en este nivel) */
  conHuella?: boolean
  /** comparte el sistema de coordenadas de otra planta confiable del edificio (hereda su transformación) */
  mismoSistema?: boolean
  /** fracción de la estructura de la planta vecina que cae sobre esta (pasada 2) */
  coincide?: number
}
const casos: Caso[] = []
const reporte: string[] = ['| Edificio | Nivel | Archivo | Segmentos | Referencia (m) | Error medio (m) | Giro | Alineada con | Sale de la base (m) | Estado |', '|---|---|---|---|---|---|---|---|---|---|']
const sinNivel: { f: string; ex: Extraccion; e: string }[] = []
for (const [f, ex] of extracciones) {
  const [e, n] = edificioNivel(f)!
  if (n == null) {
    sinNivel.push({ f, ex, e })
    continue
  }
  const nSegs = Object.values(ex.segs).flat().length / 4
  if (!nSegs) {
    reporte.push(`| ${e} | ${n} | ${ex.archivo} | 0 | — | — | — | — | — | el DWG no trae muros ni nada reconocible: no se incluye |`)
    continue
  }
  // con pocos bordes del modelo en este nivel (o ninguno), la base del edificio (la huella) sirve de referencia
  let modelo = bordes.get(`${e}|${n}`) ?? []
  let conHuella = false
  if (largo(modelo) < 40 && huellaSegs(e).length) {
    modelo = [...modelo, ...huellaSegs(e)]
    conHuella = true
  }
  if (!modelo.length) {
    reporte.push(`| ${e} | ${n} | ${ex.archivo} | ${nSegs} | 0 | — | — | — | — | sin espacios ni base en el modelo: no se incluye |`)
    console.log(`· ${ex.archivo}: ${e} ${n} no tiene espacios ni base`)
    continue
  }
  const guia = [...ex.segs.muros, ...ex.segs.columnas, ...ex.segs.cancel]
  casos.push({ f, ex, e, n, modelo, L: largo(modelo), conHuella, guia: guia.length ? guia : Object.values(ex.segs).flat() })
}
// láminas sin nivel: cada una contra cada nivel de su edificio; cada nivel se queda con la lámina que mejor cuadra
const intentos: (Caso & { error: number })[] = []
for (const { f, ex, e } of sinNivel) {
  const guia = [...ex.segs.muros, ...ex.segs.columnas, ...ex.segs.cancel]
  for (const [k, modelo] of bordes) {
    if (!k.startsWith(`${e}|`)) continue
    const c: Caso = { f, ex, e, n: k.slice(e.length + 1), modelo, L: largo(modelo), guia: guia.length ? guia : Object.values(ex.segs).flat() }
    const r = alinear(c.guia, modelo)
    console.log(`  ¿${ex.archivo} = ${e} ${c.n}? error ${r.error.toFixed(3)} m`)
    intentos.push({ ...c, T: r.T, error: r.error, errModelo: r.error, via: 'su modelo (nivel adivinado)' })
  }
}
const usadas = new Set<string>()
for (const c of intentos.sort((a, b) => a.error - b.error)) {
  if (c.error > 0.2 || usadas.has(c.f) || casos.some((o) => o.e === c.e && o.n === c.n)) continue
  usadas.add(c.f)
  casos.push(c)
}
for (const { ex, e } of sinNivel.filter((x) => !usadas.has(x.f))) reporte.push(`| ${e} | ? | ${ex.archivo} | ${Object.values(ex.segs).flat().length / 4} | — | — | — | — | — | no cuadra con ningún nivel: no se incluye |`)
for (const x of fuera) reporte.push(`| ${x.e} | — | ${x.archivo} | — | — | — | — | — | — | ${x.motivo}: no es planta de un nivel, no se incluye |`)

/** Error medio de los bordes del modelo contra una planta ya transformada. */
function errorContra(c: Caso, T: Transf) {
  const mapa = new MapaDist(muestrear(c.guia, 0.2))
  return costo(mapa, muestrear(c.modelo, 0.3), T)
}

// pasada 1: cada planta contra su propio modelo
const CONFIABLE = 150 // m de bordes: con menos, una o dos piezas pueden caber en muchos lugares de la planta
/** Una planta sirve de referencia para su edificio: mucha referencia y buen ajuste, o un ajuste casi exacto. */
const confiable = (c: Caso) => (c.L >= CONFIABLE && c.error! <= 0.2) || (c.L >= 40 && c.error! <= 0.03)
for (const c of casos) {
  if (c.T) continue // ya alineada (nivel adivinado)
  const r = alinear(c.guia, c.modelo)
  Object.assign(c, { T: r.T, error: r.error, errModelo: r.error, via: c.conHuella ? 'la huella' : 'su modelo' })
}
/**
 * Una planta sin referencia fuerte del modelo (pocos bordes, la huella o la estructura de otro nivel) puede quedar
 * girada uno o dos grados: con un espacio de 5×8 m no se fija el giro. Si la orientación dominante de sus muros
 * difiere ≤ 3° de la de la base del edificio, se gira para igualarla (alrededor de su centro) y se reajusta solo el
 * desplazamiento contra el modelo y la base.
 */
function ajustarGiro(c: Caso) {
  if (c.mismoSistema || (!c.conHuella && c.L >= CONFIABLE) || !c.T) return
  const h = huellaSegs(c.e)
  const og = h.length ? orientacionFina(h) : null
  const od = orientacionFina(transformar(c.T, c.guia))
  if (og == null || od == null) return
  const d = ((((og - od + 45) % 90) + 90) % 90) - 45
  if (Math.abs(d) < 0.05 || Math.abs(d) > 3) return
  // girar d alrededor del centro de la planta
  const w = transformar(c.T, c.guia)
  let cx = 0, cy = 0
  for (let i = 0; i < w.length; i += 2) (cx += w[i]), (cy += w[i + 1])
  cx /= w.length / 2
  cy /= w.length / 2
  const r = (d * Math.PI) / 180
  const th = c.T.th + r
  const [qx, qy] = [c.T.tx - cx, c.T.ty - cy]
  let T: Transf = { th, tx: cx + Math.cos(r) * qx - Math.sin(r) * qy, ty: cy + Math.sin(r) * qx + Math.cos(r) * qy }
  // reajuste del desplazamiento con el giro fijo; se descarta si se va lejos (la referencia no alcanza)
  const f = alinear(c.guia, [...c.modelo, ...h], [grados(th)], true)
  const [ax, ay] = aplicar(f.T, ...inversa(T, [cx, cy]) as [number, number])
  if (Math.hypot(ax - cx, ay - cy) < 1.5) T = f.T
  console.log(`  ${c.ex.archivo}: giro ${grados(c.T.th).toFixed(2)}° → ${grados(T.th).toFixed(2)}° (paralela a la base)`)
  Object.assign(c, { T, errModelo: Math.min(errorContra(c, T), c.errModelo ?? Infinity) })
}

// la base de un edificio es un contorno aproximado (el de conjunto, no el muro exacto): contra ella se tolera más error
const UMBRAL_HUELLA = 0.7
const umbral = (c: Caso) => (c.conHuella ? UMBRAL_HUELLA : UMBRAL)
for (const c of casos) ajustarGiro(c)
// giro de cada edificio: el de sus plantas confiables (todas las de un edificio comparten el giro). Si no tiene, el
// que comparten más plantas aceptables: la base de un edificio rectangular cuadra igual girada 180°, pero los DWG de un
// mismo edificio vienen dibujados con la misma orientación, así que manda la mayoría
const giroEdificio = new Map<string, number>()
for (const e of new Set(casos.map((c) => c.e))) {
  const buenas = casos.filter((c) => c.e === e && confiable(c)).sort((a, b) => b.L - a.L)
  if (buenas.length) {
    giroEdificio.set(e, grados(buenas[0].T!.th))
    continue
  }
  const aceptables = casos.filter((c) => c.e === e && c.errModelo! <= umbral(c))
  const votos = aceptables
    .map((c) => ({ g: grados(c.T!.th), n: aceptables.filter((o) => difAng(grados(o.T!.th), grados(c.T!.th)) <= 3).length, err: c.errModelo! }))
    .sort((a, b) => b.n - a.n || a.err - b.err)
  if (votos.length) giroEdificio.set(e, votos[0].g)
}
// pasada 1b: un DWG en el mismo sistema de coordenadas que otra planta confiable del edificio (el Edificio A viene en UTM)
// hereda su transformación tal cual, si su estructura cae sobre la de esa planta. Los muros cambian entre pisos, así
// que no sirve la distancia media: cuenta la fracción de puntos de la hermana que caen sobre una línea de esta planta
// (las columnas, núcleos y fachadas que se repiten). Entre sistemas distintos esa fracción es casi cero.
/** Fracción de los puntos `pts` a menos de 15 cm de las líneas del mapa (sin transformar). */
/** Puntos de mundo [x,y,…] → coordenadas del DWG (la inversa de T). */
function inversa(T: Transf, pts: number[]): number[] {
  const c = Math.cos(-T.th), s = Math.sin(-T.th)
  const out: number[] = []
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i] - T.tx, y = pts[i + 1] - T.ty
    out.push(c * x - s * y, s * x + c * y)
  }
  return out
}
function coincidencia(mapa: MapaDist, pts: number[]): number {
  let k = 0
  for (let i = 0; i < pts.length; i += 2) if (mapa.en(pts[i], pts[i + 1]) <= 0.15) k++
  return k / Math.max(1, pts.length / 2)
}
for (const c of casos) {
  if (confiable(c) && c.errModelo! <= UMBRAL) continue
  const mapa = new MapaDist(muestrear(c.guia, 0.1), 0.1)
  for (const v of casos.filter((o) => o !== c && o.e === c.e && confiable(o))) {
    const fr = coincidencia(mapa, muestrear([...v.ex.segs.muros, ...v.ex.segs.columnas], 0.3))
    if (process.env.DEPURAR) console.log(`  ¿${c.ex.archivo} en coordenadas de ${v.ex.archivo}? ${(fr * 100).toFixed(0)} % de coincidencia`)
    if (fr < 0.35) continue
    const errModelo = errorContra(c, v.T!)
    console.log(`  ${c.ex.archivo} comparte coordenadas con ${v.ex.archivo}: ${(fr * 100).toFixed(0)} % de la estructura coincide, modelo a ${errModelo.toFixed(3)} m`)
    Object.assign(c, { T: v.T, error: errModelo, errModelo, via: `mismas coordenadas que ${v.n} (${v.ex.archivo}), ${(fr * 100).toFixed(0)} % de coincidencia`, mismoSistema: true })
    break
  }
}

// pasada 2: las de poca referencia (o con un giro distinto al del edificio) se alinean también contra los muros,
// columnas y núcleos de otro nivel ya alineado del mismo edificio (con su giro): la estructura se repite entre pisos.
// Se prueban las tres vecinas más cercanas y manda la que más coincide. Se acepta si cuadra con el modelo o si una buena
// parte de la estructura de la vecina cae sobre las líneas de esta planta (COINCIDE): con el giro fijo y la mitad de
// columnas, núcleos y fachadas encima, no hay otra posición posible. Dos rondas: las aceptadas en la primera sirven de
// referencia en la segunda.
const COINCIDE = 0.4
const orden = (x: string) => {
  const t = NIVELES_ORDEN.indexOf(x)
  return t < 0 ? 50 : t
}
const resueltas = new Set<Caso>()
for (let ronda = 0; ronda < 2; ronda++)
  for (const c of casos) {
    const g = giroEdificio.get(c.e)
    const dudosa = !c.mismoSistema && !resueltas.has(c) && (!confiable(c) || (g != null && difAng(grados(c.T!.th), g) > 3))
    if (!dudosa || g == null) continue
    // referencias: las confiables y las ya aceptadas con el giro del edificio, de la más cercana en nivel a la más lejana
    const ancla = (o: Caso) => confiable(o) || resueltas.has(o) || (o.errModelo! <= umbral(o) && difAng(grados(o.T!.th), g) <= 3)
    const cerca = (a: Caso, b: Caso) => Math.abs(orden(a.n) - orden(c.n)) - Math.abs(orden(b.n) - orden(c.n)) || b.L - a.L
    const vecinas = casos.filter((o) => o !== c && o.e === c.e && ancla(o)).sort(cerca).slice(0, 3)
    if (!vecinas.length) {
      // sin vecina: solo la huella, con el giro del edificio
      if (!c.conHuella) continue
      const r = alinear(c.guia, c.modelo, [g - 1, g, g + 1])
      if (r.error <= UMBRAL_HUELLA) Object.assign(c, { T: r.T, error: r.error, errModelo: r.error, via: 'la huella (giro del edificio)' })
      continue
    }
    const mapaFino = new MapaDist(muestrear(c.guia, 0.1), 0.1)
    let mejor: { T: Transf; error: number; errModelo: number; co: number; v: Caso } | null = null
    for (const v of vecinas) {
      const estructura = transformar(v.T!, [...v.ex.segs.muros, ...v.ex.segs.columnas, ...v.ex.segs.escaleras])
      const ref = [...c.modelo, ...c.modelo, ...estructura] // el modelo pesa doble
      const r = alinear(c.guia, ref, [g - 1, g, g + 1])
      const errModelo = errorContra(c, r.T)
      const co = coincidencia(mapaFino, inversa(r.T, muestrear(estructura, 0.3)))
      if (process.env.DEPURAR) console.log(`  pasada 2 ${c.ex.archivo} con ${v.ex.archivo}: giro ${grados(r.T.th).toFixed(1)}°, modelo ${errModelo.toFixed(3)} m, estructura ${(co * 100).toFixed(0)} % coincide`)
      if (!mejor || co > mejor.co) mejor = { T: r.T, error: r.error, errModelo, co, v }
    }
    const m = mejor!
    if (m.errModelo <= umbral(c) || m.co >= COINCIDE) {
      Object.assign(c, { T: m.T, error: m.error, errModelo: m.errModelo, coincide: m.co, via: `${m.v.n} (${m.v.ex.archivo}), ${(m.co * 100).toFixed(0)} % de su estructura` })
      resueltas.add(c)
    }
  }

for (const c of casos) ajustarGiro(c)

const planos: Plano[] = []
for (const c of casos) {
  const T = c.T!
  const g = giroEdificio.get(c.e)
  const ok = c.mismoSistema || (c.coincide ?? 0) >= COINCIDE || (c.errModelo! <= umbral(c) && (confiable(c) || !/^(su modelo|la huella)$/.test(c.via!) || g == null || difAng(grados(T.th), g) <= 3))
  const giro = grados(T.th)
  const nSegs = Object.values(c.ex.segs).flat().length / 4
  const segs = Object.fromEntries(Object.entries(c.ex.segs).map(([k, v]) => [k, transformar(T, v).map(r2)])) as Record<Cat, number[]>
  // cuánto sale la planta (sus muros) de la caja de la base del edificio, por lado: O, S, E, N
  const cb = cajaDe((basesDe.get(c.e) ?? []).flat())
  const cp = cajaDe([...segs.muros, ...segs.columnas])
  const sale = isFinite(cb[0]) ? [cb[0] - cp[0], cb[1] - cp[1], cp[2] - cb[2], cp[3] - cb[3]].map((v) => Math.max(0, v)) : null
  const saleTxt = sale ? (Math.max(...sale) < 1 ? '—' : sale.map((v, i) => (v >= 1 ? `${'OSEN'[i]} ${v.toFixed(0)}` : '')).filter(Boolean).join(' · ')) : 'sin base'
  reporte.push(`| ${c.e} | ${c.n} | ${c.ex.archivo} | ${nSegs} | ${Math.round(c.L)} | ${c.errModelo!.toFixed(3)} | ${giro.toFixed(1)}° | ${c.via} | ${saleTxt} | ${ok ? 'ok' : 'revisar: no se incluye'} |`)
  console.log(`${ok ? '✓' : '✗'} ${c.ex.archivo} → ${c.e} ${c.n}: error ${c.errModelo!.toFixed(3)} m, giro ${giro.toFixed(1)}°, ${Math.round(c.L)} m de referencia, vía ${c.via}, sale de la base: ${saleTxt}`)
  // vista de revisión: huellas del modelo (relleno) + planta alineada (líneas)
  const todos = Object.values(segs).flat()
  let b = [Infinity, Infinity, -Infinity, -Infinity]
  for (const h of [...(huellas.get(`${c.e}|${c.n}`) ?? []), ...(basesDe.get(c.e) ?? []), todos]) for (let i = 0; i < h.length; i += 2) b = [Math.min(b[0], h[i]), Math.min(b[1], h[i + 1]), Math.max(b[2], h[i]), Math.max(b[3], h[i + 1])]
  b = [b[0] - 12, b[1] - 12, b[2] + 12, b[3] + 12]
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b[0]} ${-b[3]} ${b[2] - b[0]} ${b[3] - b[1]}" width="1400" style="background:#fff">`
  for (const h of huellas.get(`${c.e}|${c.n}`) ?? []) {
    let dd = ''
    for (let i = 0; i < h.length; i += 6) dd += `M${h[i]} ${-h[i + 1]}L${h[i + 2]} ${-h[i + 3]}L${h[i + 4]} ${-h[i + 5]}Z`
    svg += `<path d="${dd}" fill="#7ab8f5" fill-opacity="0.55"/>`
  }
  // la base del edificio, en rojo punteado
  for (const p of basesDe.get(c.e) ?? []) svg += `<path d="M${p.map((v, i) => (i % 2 ? -v : v)).join(' ')}Z" stroke="#e0322b" stroke-width="0.25" stroke-dasharray="1 0.6" fill="none"/>`
  let dd = ''
  for (let i = 0; i < todos.length; i += 4) dd += `M${todos[i]} ${-todos[i + 1]}L${todos[i + 2]} ${-todos[i + 3]}`
  svg += `<path d="${dd}" stroke="#111" stroke-width="0.06" fill="none"/></svg>`
  fs.writeFileSync(path.join(CACHE, `${c.e}_${c.n}.svg`), svg)
  if (ok) planos.push({ edificio: c.e, nivel: c.n, archivo: c.ex.archivo, error: r2(c.errModelo!), transf: { th: T.th, tx: T.tx, ty: T.ty }, segs })
}

fs.writeFileSync(path.join(CACHE, 'reporte.md'), `# Alineación de plantas\n\nUmbral: ${UMBRAL} m de error medio.\n\n${reporte.join('\n')}\n`)
/**
 * Formato compacto para la app: por planta, su esquina (x0, y0) en metros y, por categoría, polilíneas en centímetros
 * enteros: [k, x1, y1, dx2, dy2, …, dxk, dyk] por polilínea (el primer punto desde la esquina, los demás como
 * diferencia con el anterior: números chicos que se comprimen bien). Los segmentos que se tocan se encadenan.
 */
function compactar(v: number[], x0: number, y0: number): number[] {
  const q = (x: number, o: number) => Math.max(0, Math.min(65535, Math.round((x - o) * 100)))
  const segs: [number, number, number, number][] = []
  for (let i = 0; i < v.length; i += 4) {
    const s: [number, number, number, number] = [q(v[i], x0), q(v[i + 1], y0), q(v[i + 2], x0), q(v[i + 3], y0)]
    if (Math.abs(s[0] - s[2]) + Math.abs(s[1] - s[3]) >= 2) segs.push(s)
  }
  const porPunto = new Map<string, number[]>()
  segs.forEach((s, i) => {
    for (const k of [`${s[0]},${s[1]}`, `${s[2]},${s[3]}`]) porPunto.set(k, [...(porPunto.get(k) ?? []), i])
  })
  const usado = new Uint8Array(segs.length)
  const out: number[] = []
  for (let i = 0; i < segs.length; i++) {
    if (usado[i]) continue
    usado[i] = 1
    const cadena = [...segs[i]]
    while (cadena.length < 2 * 60000) {
      const x = cadena[cadena.length - 2], y = cadena[cadena.length - 1]
      const j = (porPunto.get(`${x},${y}`) ?? []).find((t) => !usado[t])
      if (j == null) break
      usado[j] = 1
      const s = segs[j]
      cadena.push(...(s[0] === x && s[1] === y ? [s[2], s[3]] : [s[0], s[1]]))
    }
    out.push(cadena.length / 2, cadena[0], cadena[1])
    for (let j = 2; j < cadena.length; j++) out.push(cadena[j] - cadena[j - 2])
  }
  return out
}
const compactos = planos.map((p) => {
  const todos = Object.values(p.segs).flat()
  let x0 = Infinity, y0 = Infinity
  for (let i = 0; i < todos.length; i += 2) (x0 = Math.min(x0, todos[i])), (y0 = Math.min(y0, todos[i + 1]))
  x0 = Math.floor(x0)
  y0 = Math.floor(y0)
  return { edificio: p.edificio, nivel: p.nivel, error: p.error, x0, y0, capas: Object.fromEntries(Object.entries(p.segs).map(([k, v]) => [k, compactar(v, x0, y0)])) }
})
const salida = { formato: 'campus-plantas/2', generado: new Date().toISOString(), planos: compactos }
fs.writeFileSync(path.join('_entrada', 'plantas.json'), JSON.stringify(salida))
const tam = fs.statSync(path.join('_entrada', 'plantas.json')).size
console.log(`\n${planos.length} plantas alineadas → _entrada/plantas.json (${(tam / 1e6).toFixed(2)} MB). Reporte: ${CACHE}/reporte.md`)

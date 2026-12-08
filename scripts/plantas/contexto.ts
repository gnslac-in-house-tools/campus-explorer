// Arma _entrada/contexto.json: el plano de conjunto del campus, simplificado, para dibujarlo bajo las huellas
// (edificios vecinos, vialidades, banquetas, áreas verdes y el límite del predio). Ligero a propósito: solo líneas,
// recortadas al campus, encadenadas y simplificadas (Douglas-Peucker), a 10 cm.
//
// El DWG de conjunto ya está en las coordenadas del modelo (metros), así que no se alinea.
//
// Uso: node scripts/plantas/contexto.ts [conjunto.dwg=_planos_dwg/01. PLANO COJUNTO 2025.dwg]
import fs from 'node:fs'
import path from 'node:path'
// @ts-expect-error módulo JS sin tipos
import { extraer } from './extraer.mjs'
import { CAPAS_CONTEXTO, type ArchivoContexto, type CapaContexto } from '../../src/io/contexto.ts'

const archivo = process.argv[2] ?? '_planos_dwg/01. PLANO COJUNTO 2025.dwg'

/** Capa del conjunto → categoría del contexto (o null: textos, árboles, achurados, losetas, instalaciones…). */
function clasificar(capa: string): CapaContexto | null {
  const c = capa.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split('$').pop()!.trim()
  if (/LOSETA|TEXT|COTA|TREE|ARBOL|HATCH|GAS|DREN|REJILLA|BOYA|POL \d|SIMBOL|ANNO|FURN|PROH - CURVAS/.test(c)) return null
  if (/^EDIFICIO|PERIMETRO DE EDIF|C-BLDG|^CONSTRUCCION$/.test(c)) return 'edificios'
  if (/VIALIDAD|CORDON|AVENIDA|CALLE|ROTONDA|ROAD|ESTACIONAMIENTO/.test(c)) return 'vialidad'
  if (/BANQUETA|ANDADOR|PASO PATONAL|WALK|^PISO$|PLAZA/.test(c)) return 'banquetas'
  if (/PLNT|JARDIN|ARROYO|VERDE/.test(c)) return 'verde'
  if (/LIMITE|MALLA|CERCA/.test(c)) return 'limite'
  return null
}

// recorte: la caja de las bases de los edificios con holgura (el DWG trae piezas sueltas a kilómetros)
const CAJA = { x0: 7080, y0: 60, x1: 7900, y1: 1360 }
const TOL = 0.2 // m: tolerancia de la simplificación
const RES = 10 // unidades por metro en el archivo (10 cm)

const ex = await extraer(archivo, clasificar, CAPAS_CONTEXTO)

/** Encadena segmentos [x0,y0,x1,y1,…] que comparten extremo en polilíneas de puntos. */
function cadenas(v: number[]): number[][] {
  const k = (x: number, y: number) => `${Math.round(x * RES)},${Math.round(y * RES)}`
  const segs: number[][] = []
  for (let i = 0; i < v.length; i += 4) {
    const s = [v[i], v[i + 1], v[i + 2], v[i + 3]]
    const dentro = (x: number, y: number) => x >= CAJA.x0 && x <= CAJA.x1 && y >= CAJA.y0 && y <= CAJA.y1
    if (dentro(s[0], s[1]) && dentro(s[2], s[3]) && k(s[0], s[1]) !== k(s[2], s[3])) segs.push(s)
  }
  const por = new Map<string, number[]>()
  segs.forEach((s, i) => [k(s[0], s[1]), k(s[2], s[3])].forEach((q) => por.set(q, [...(por.get(q) ?? []), i])))
  const usado = new Uint8Array(segs.length)
  const out: number[][] = []
  const extender = (c: number[]) => {
    for (;;) {
      const x = c[c.length - 2], y = c[c.length - 1]
      const j = (por.get(k(x, y)) ?? []).find((t) => !usado[t])
      if (j == null) return
      usado[j] = 1
      const s = segs[j]
      c.push(...(k(s[0], s[1]) === k(x, y) ? [s[2], s[3]] : [s[0], s[1]]))
    }
  }
  for (let i = 0; i < segs.length; i++) {
    if (usado[i]) continue
    usado[i] = 1
    const c = [...segs[i]]
    extender(c)
    // y hacia atrás desde el primer punto
    const r: number[] = []
    for (let j = c.length - 2; j >= 0; j -= 2) r.push(c[j], c[j + 1])
    extender(r)
    out.push(r)
  }
  return out
}

/** Douglas-Peucker sobre una polilínea de puntos [x,y,…]. */
function simplificar(p: number[], tol: number): number[] {
  const n = p.length / 2
  if (n <= 2) return p
  const keep = new Uint8Array(n)
  keep[0] = keep[n - 1] = 1
  const pila: [number, number][] = [[0, n - 1]]
  while (pila.length) {
    const [a, b] = pila.pop()!
    const [ax, ay, bx, by] = [p[2 * a], p[2 * a + 1], p[2 * b], p[2 * b + 1]]
    const L = Math.hypot(bx - ax, by - ay)
    let dmax = -1, imax = -1
    for (let i = a + 1; i < b; i++) {
      const [x, y] = [p[2 * i], p[2 * i + 1]]
      const d = L < 1e-9 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L
      if (d > dmax) (dmax = d), (imax = i)
    }
    if (dmax > tol) {
      keep[imax] = 1
      pila.push([a, imax], [imax, b])
    }
  }
  return p.filter((_, i) => keep[i >> 1])
}

const largo = (p: number[]) => {
  let L = 0
  for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])
  return L
}

const x0 = CAJA.x0, y0 = CAJA.y0
const capas: Partial<Record<CapaContexto, number[]>> = {}
const resumen: string[] = []
for (const cat of CAPAS_CONTEXTO) {
  const cs = cadenas(ex.segs[cat] ?? [])
    .map((c) => simplificar(c, TOL))
    .filter((c) => largo(c) >= 1.5) // marcas sueltas, flechas, pedacitos
  const out: number[] = []
  let nPts = 0
  for (const c of cs) {
    const q = c.map((v, i) => Math.round((v - (i % 2 ? y0 : x0)) * RES))
    // sin puntos repetidos tras redondear
    const pts: number[] = [q[0], q[1]]
    for (let i = 2; i < q.length; i += 2) if (q[i] !== pts[pts.length - 2] || q[i + 1] !== pts[pts.length - 1]) pts.push(q[i], q[i + 1])
    if (pts.length < 4) continue
    out.push(pts.length / 2, pts[0], pts[1])
    for (let i = 2; i < pts.length; i++) out.push(pts[i] - pts[i - 2])
    nPts += pts.length / 2
  }
  capas[cat] = out
  resumen.push(`${cat}: ${cs.length} líneas, ${nPts} puntos`)
}

const salida: ArchivoContexto = { formato: 'campus-contexto/1', generado: new Date().toISOString(), archivo: path.basename(archivo), x0, y0, escala: RES, capas }
fs.writeFileSync(path.join('_entrada', 'contexto.json'), JSON.stringify(salida))
console.log(resumen.join('\n'))
console.log(`→ _entrada/contexto.json (${(fs.statSync(path.join('_entrada', 'contexto.json')).size / 1e3).toFixed(0)} KB)`)

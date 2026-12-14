// Recorridos: tiempos de caminata desde cada base de trabajo hasta sus destinos cotidianos (estacionamiento, aulas,
// alimentos, salud, accesos) sobre una red peatonal simplificada. Lo que entra viene de recorridos.json (las capas
// de puntos y de red del modelo de distancias, ver io/recorridos.ts) y de los parámetros del proyecto.
//
// Reglas (las del cálculo original en Rhino):
// - La red es un grafo: cada extremo, vértice compartido, llegada en T e intersección real es un nodo. Cada punto se
//   conecta al nodo más cercano; si está lejos de la red, queda desconectado y su ruta es imposible.
// - Ruta de menor distancia (Dijkstra) entre cada base y cada destino que le aplica: GROUP FACULTY o ADMIN solo a las
//   bases cuya POBLACION lo contiene; ALL a todas. Las aulas (TEACHING) solo a FACULTY.
// - Un servicio dentro de un edificio (café, restaurante, comedor del User Text de la base, o uno de los parámetros) usa
//   el punto de ese edificio como destino en la red.
// - Tiempo horizontal = distancia / velocidad. Vertical de origen = |nivel de trabajo − PB| × min por nivel.
//   · Mismo edificio: sin caminata ni vertical de origen; solo |nivel de trabajo − nivel del servicio| × min por nivel.
//   · Otro edificio: vertical de origen + horizontal + |PB − nivel del servicio| × min por nivel.
//   · Punto exterior: vertical de origen + horizontal.
// - Total redondeado al múltiplo indicado (0.5 min).

export interface PuntoRecorrido {
  /** RHINO_ID del User Text. */
  id: string
  x: number
  y: number
  attrs: Record<string, string>
}

/** Lo que guarda recorridos.json (formato «campus-recorridos/1»), en coordenadas de mundo del modelo. */
export interface ArchivoRecorridos {
  formato: 'campus-recorridos/1'
  /** Nombre del .3dm del que salió. */
  archivo: string
  generado?: string
  /** Tamaño y fecha del .3dm leído: si no cambian, no hace falta volver a leerlo. */
  origen?: { tamano: number; fecha: number }
  /** Bases de trabajo (y edificios que solo son destino): capa de puntos de trabajo. */
  bases: PuntoRecorrido[]
  /** Destinos exteriores: estacionamientos, salud, accesos. */
  destinos: PuntoRecorrido[]
  /** Polilíneas de la red peatonal: [x0,y0,x1,y1,…] cada una. */
  red: number[][]
}

export type Poblacion = 'FACULTY' | 'ADMIN'
export const POBLACIONES: Poblacion[] = ['FACULTY', 'ADMIN']
export type Grupo = Poblacion | 'ALL'

/** Un servicio que no tiene punto propio: vive en un edificio (base) y un nivel. */
export interface ServicioRecorrido {
  id: string
  nombre: string
  /** PARKING, CAFE, RESTAURANT, DINING, HEALTH, INFIRMARY, ACCESS, TEACHING… */
  tipo: string
  /** RHINO_ID de la base donde está. */
  edificio: string
  nivel: number
  grupo: Grupo
}

export interface ParamsRecorridos {
  /** Metros por minuto caminando. */
  velocidad: number
  minPorNivel: number
  /** Múltiplo al que se redondea el total (0 = sin redondeo). */
  redondeo: number
  /** Número de la planta baja (los niveles del User Text: PB = 1, sótano = −1). */
  pb: number
  /** Servicios sin punto propio, además de los que trae el User Text de las bases (aulas, enfermería…). */
  servicios: ServicioRecorrido[]
  /** Destinos que no cuentan (simulación: «¿y si no estuviera?»). */
  apagados: string[]
  /** Nivel de trabajo por base, sobre el del modelo (simulación). */
  niveles: Record<string, number>
}

export const RECORRIDOS_DEFAULT: ParamsRecorridos = { velocidad: 72, minPorNivel: 0.5, redondeo: 0.5, pb: 1, servicios: [], apagados: [], niveles: {} }

/** Parámetros completos (un archivo de proyecto viejo o parcial trae menos). */
export function recorridosDe(p?: Partial<ParamsRecorridos> | null): ParamsRecorridos {
  return { ...RECORRIDOS_DEFAULT, ...(p ?? {}), servicios: p?.servicios ?? [], apagados: p?.apagados ?? [], niveles: p?.niveles ?? {} }
}

/** Nombre corto de cada tipo de destino. */
export const TIPOS: { tipo: string; nombre: string; poblaciones: Poblacion[] }[] = [
  { tipo: 'PARKING', nombre: 'Estacionamiento', poblaciones: ['FACULTY', 'ADMIN'] },
  { tipo: 'TEACHING', nombre: 'Aulas', poblaciones: ['FACULTY'] },
  { tipo: 'CAFE', nombre: 'Cafetería', poblaciones: ['FACULTY', 'ADMIN'] },
  { tipo: 'RESTAURANT', nombre: 'Restaurante', poblaciones: ['FACULTY', 'ADMIN'] },
  { tipo: 'DINING', nombre: 'Comedor', poblaciones: ['FACULTY', 'ADMIN'] },
  { tipo: 'HEALTH', nombre: 'Centro de salud', poblaciones: ['FACULTY', 'ADMIN'] },
  { tipo: 'INFIRMARY', nombre: 'Enfermería', poblaciones: ['FACULTY', 'ADMIN'] },
  { tipo: 'ACCESS', nombre: 'Acceso', poblaciones: ['FACULTY', 'ADMIN'] },
]
export const nombreTipo = (t: string) => TIPOS.find((x) => x.tipo === t)?.nombre ?? t

// ---------------------------------------------------------------- red

export interface Red {
  nodos: [number, number][]
  /** Por nodo: vecinos y longitud del tramo. */
  ady: { b: number; d: number }[][]
}

/** Distancia de P al segmento AB y el parámetro t de su proyección. */
function proyeccion(px: number, py: number, ax: number, ay: number, bx: number, by: number): { d: number; t: number } {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
  return { d: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t }
}

/** Intersección propia de dos segmentos (parámetros t y u en (0,1)), o null. */
function cruce(a: number[], b: number[]): { t: number; u: number } | null {
  const [ax, ay, bx, by] = a
  const [cx, cy, dx, dy] = b
  const rx = bx - ax
  const ry = by - ay
  const sx = dx - cx
  const sy = dy - cy
  const den = rx * sy - ry * sx
  if (Math.abs(den) < 1e-12) return null
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den
  const e = 1e-9
  return t > e && t < 1 - e && u > e && u < 1 - e ? { t, u } : null
}

/**
 * La red como grafo. `tol` (m): dos vértices más cerca que eso son el mismo nodo, y un vértice a menos de eso de un
 * tramo lo parte (llegada en T).
 */
export function armarRed(polilineas: number[][], tol = 0.05): Red {
  const segs: number[][] = []
  for (const p of polilineas) for (let i = 0; i + 3 < p.length; i += 2) segs.push([p[i], p[i + 1], p[i + 2], p[i + 3]])
  // puntos donde se parte cada tramo (parámetro t a lo largo de él)
  const cortes: number[][] = segs.map(() => [0, 1])
  const vertices: [number, number][] = []
  for (const s of segs) vertices.push([s[0], s[1]], [s[2], s[3]])
  segs.forEach((s, i) => {
    for (const [x, y] of vertices) {
      const { d, t } = proyeccion(x, y, s[0], s[1], s[2], s[3])
      if (d < tol && t > 0 && t < 1) cortes[i].push(t)
    }
    for (let j = i + 1; j < segs.length; j++) {
      const c = cruce(s, segs[j])
      if (c) {
        cortes[i].push(c.t)
        cortes[j].push(c.u)
      }
    }
  })
  const nodos: [number, number][] = []
  const ady: { b: number; d: number }[][] = []
  const nodo = (x: number, y: number) => {
    for (let k = 0; k < nodos.length; k++) if (Math.hypot(nodos[k][0] - x, nodos[k][1] - y) < tol) return k
    nodos.push([x, y])
    ady.push([])
    return nodos.length - 1
  }
  segs.forEach((s, i) => {
    const ts = [...new Set(cortes[i])].sort((a, b) => a - b)
    let prev = -1
    for (const t of ts) {
      const k = nodo(s[0] + t * (s[2] - s[0]), s[1] + t * (s[3] - s[1]))
      if (prev >= 0 && prev !== k) {
        const d = Math.hypot(nodos[k][0] - nodos[prev][0], nodos[k][1] - nodos[prev][1])
        ady[prev].push({ b: k, d })
        ady[k].push({ b: prev, d })
      }
      prev = k
    }
  })
  return { nodos, ady }
}

export function nodoMasCercano(red: Red, x: number, y: number): { nodo: number; dist: number } {
  let nodo = -1
  let dist = Infinity
  red.nodos.forEach(([a, b], k) => {
    const d = Math.hypot(a - x, b - y)
    if (d < dist) {
      dist = d
      nodo = k
    }
  })
  return { nodo, dist }
}

export interface Arbol {
  /** Metros desde el origen hasta cada nodo (Infinity: sin camino). */
  dist: Float64Array
  /** Nodo anterior en el camino más corto (−1 en el origen). */
  prev: Int32Array
}

export function dijkstra(red: Red, origen: number): Arbol {
  return dijkstraVarios(red, [[origen, 0]])
}

/** Varias fuentes a la vez, cada una con una distancia de salida (m): la más cercana de todas a cada nodo. */
export function dijkstraVarios(red: Red, fuentes: [number, number][]): Arbol {
  const n = red.nodos.length
  const dist = new Float64Array(n).fill(Infinity)
  const prev = new Int32Array(n).fill(-1)
  const hecho = new Uint8Array(n)
  for (const [k, d] of fuentes) if (k >= 0 && d < dist[k]) dist[k] = d
  // la red es chica (cientos de nodos): sin montículo
  for (;;) {
    let u = -1
    for (let k = 0; k < n; k++) if (!hecho[k] && dist[k] < Infinity && (u < 0 || dist[k] < dist[u])) u = k
    if (u < 0) break
    hecho[u] = 1
    for (const { b, d } of red.ady[u])
      if (dist[u] + d < dist[b]) {
        dist[b] = dist[u] + d
        prev[b] = u
      }
  }
  return { dist, prev }
}

// ---------------------------------------------------------------- catálogo

/** Nivel del User Text: número, o null si es N/A, TBD o vacío. */
export function nivelDe(v: string | undefined): number | null {
  const n = Number(String(v ?? '').trim().replace(',', '.'))
  return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : null
}

/** Al múltiplo más cercano; un medio exacto va al par (1.25 → 1 con 0.5), como el cálculo original en Python. */
export function redondear(x: number, m: number): number {
  if (!m) return x
  const q = Math.round((x / m) * 1e6) / 1e6
  const piso = Math.floor(q)
  const resto = q - piso
  const n = resto > 0.5 ? piso + 1 : resto < 0.5 ? piso : piso % 2 === 0 ? piso : piso + 1
  return n * m
}

const si = (v: string | undefined) => String(v ?? '').trim().toUpperCase() === 'SI'

export interface Base {
  id: string
  nombre: string
  x: number
  y: number
  poblaciones: Poblacion[]
  /** Nivel de trabajo que se usa (el de la simulación o el del modelo). */
  nivel: number | null
  nivelModelo: number | null
  attrs: Record<string, string>
}

export interface Destino {
  id: string
  nombre: string
  tipo: string
  grupo: Grupo
  /** Base donde está (servicio interno o aulas); null = punto exterior. */
  edificio: string | null
  nivel: number
  x: number
  y: number
  /** De dónde salió: un punto del modelo, el User Text de una base o los parámetros. */
  fuente: 'punto' | 'base' | 'parametro'
  apagado: boolean
  /** User Text del punto (vacío si no tiene punto propio). */
  attrs: Record<string, string>
}

const grupoDe = (v: string | undefined): Grupo => {
  const g = String(v ?? '').toUpperCase()
  return g.includes('FACULTY') ? 'FACULTY' : g.includes('ADMIN') ? 'ADMIN' : 'ALL'
}

/** Servicios internos del User Text de una base: café, restaurante y comedor marcados «SI» con su nivel. */
const SERVICIOS_BASE: { campo: string; nivel: string; tipo: string; prefijo: string; nombre: string }[] = [
  { campo: 'CAFE', nivel: 'NIVEL_CAFE', tipo: 'CAFE', prefijo: 'CAFE', nombre: 'Café' },
  { campo: 'RESTAURANTE', nivel: 'NIVEL_RESTAURANTE', tipo: 'RESTAURANT', prefijo: 'REST', nombre: 'Restaurante' },
  { campo: 'COMEDOR', nivel: 'NIVEL_COMEDOR', tipo: 'DINING', prefijo: 'DINING', nombre: 'Comedor' },
]

export function catalogo(a: ArchivoRecorridos, p: ParamsRecorridos): { bases: Base[]; destinos: Destino[]; avisos: string[] } {
  const avisos: string[] = []
  const apagados = new Set(p.apagados)
  const bases: Base[] = a.bases.map((b) => {
    const pob = String(b.attrs.POBLACION ?? '').toUpperCase()
    const nivelModelo = nivelDe(b.attrs.NIVEL_TRABAJO_REP)
    return {
      id: b.id,
      nombre: b.attrs.NOMBRE || b.id,
      x: b.x,
      y: b.y,
      poblaciones: POBLACIONES.filter((x) => pob.includes(x)),
      nivelModelo,
      nivel: p.niveles[b.id] ?? nivelModelo,
      attrs: b.attrs,
    }
  })
  const porId = new Map(bases.map((b) => [b.id, b]))
  const destinos: Destino[] = []
  for (const d of a.destinos)
    destinos.push({
      id: d.id,
      nombre: d.attrs.NOMBRE || d.id,
      tipo: String(d.attrs.TYPE ?? '').toUpperCase(),
      grupo: grupoDe(d.attrs.GROUP),
      edificio: null,
      nivel: nivelDe(d.attrs.LEVEL) ?? p.pb,
      x: d.x,
      y: d.y,
      fuente: 'punto',
      apagado: apagados.has(d.id),
      attrs: d.attrs,
    })
  for (const b of bases)
    for (const s of SERVICIOS_BASE) {
      if (!si(b.attrs[s.campo])) continue
      const nivel = nivelDe(b.attrs[s.nivel])
      if (nivel === null) avisos.push(`${b.nombre}: tiene ${s.nombre.toLowerCase()} pero sin nivel; se toma planta baja`)
      const id = `${s.prefijo}_${b.id}`
      destinos.push({ id, nombre: `${s.nombre} ${b.nombre}`, tipo: s.tipo, grupo: 'ALL', edificio: b.id, nivel: nivel ?? p.pb, x: b.x, y: b.y, fuente: 'base', apagado: apagados.has(id), attrs: {} })
    }
  for (const s of p.servicios) {
    const b = porId.get(s.edificio)
    if (!b) {
      avisos.push(`${s.nombre || s.id}: el edificio «${s.edificio}» no tiene punto en el modelo de recorridos`)
      continue
    }
    destinos.push({ id: s.id, nombre: s.nombre || s.id, tipo: s.tipo, grupo: s.grupo, edificio: b.id, nivel: s.nivel, x: b.x, y: b.y, fuente: 'parametro', apagado: apagados.has(s.id), attrs: {} })
  }
  return { bases, destinos, avisos }
}

// ---------------------------------------------------------------- rutas

export interface Ruta {
  poblacion: Poblacion
  origen: string
  destino: string
  tipo: string
  /** Metros sobre la red (null: no hay camino). */
  dist: number | null
  hMin: number | null
  vOrigen: number
  vDestino: number
  /** Minutos, redondeados (null: ruta imposible). */
  total: number | null
  enSitio: boolean
  masCercano: boolean
  /** El camino sobre la red [x0,y0,x1,y1,…] (vacío si es en el mismo edificio o imposible). */
  camino: number[]
}

export interface ResultadoRecorridos {
  red: Red
  /** Nodo de la red de cada base y de cada destino exterior (−1: desconectado). */
  nodoBase: Map<string, number>
  nodoDestino: Map<string, number>
  /** Camino más corto desde cada base conectada a todos los nodos. */
  arboles: Map<string, Arbol>
  bases: Base[]
  destinos: Destino[]
  rutas: Ruta[]
  avisos: string[]
  params: ParamsRecorridos
}

/** Más lejos que esto de la red, un punto queda desconectado (m). */
const TOL_CONEXION = 1

export function calcularRecorridos(a: ArchivoRecorridos, p: ParamsRecorridos): ResultadoRecorridos {
  const red = armarRed(a.red)
  const { bases, destinos, avisos } = catalogo(a, p)
  const m = p.minPorNivel
  const conectar = (id: string, x: number, y: number): number => {
    const c = nodoMasCercano(red, x, y)
    if (c.nodo < 0 || c.dist > TOL_CONEXION) {
      avisos.push(`${id}: está a ${c.dist === Infinity ? '—' : c.dist.toFixed(1)} m de la red; queda desconectado`)
      return -1
    }
    return c.nodo
  }
  const nodoBase = new Map(bases.map((b) => [b.id, conectar(b.id, b.x, b.y)]))
  const nodoDestino = new Map(destinos.filter((d) => !d.edificio).map((d) => [d.id, conectar(d.id, d.x, d.y)]))
  const arboles = new Map<string, Arbol>()
  for (const b of bases) {
    const n0 = nodoBase.get(b.id) ?? -1
    if (n0 >= 0) arboles.set(b.id, dijkstra(red, n0))
  }
  const rutas: Ruta[] = []
  for (const b of bases) {
    if (!b.poblaciones.length) continue
    if (b.nivel === null) avisos.push(`${b.nombre}: sin nivel de trabajo representativo; se toma planta baja`)
    const nivel = b.nivel ?? p.pb
    const dj = arboles.get(b.id) ?? null
    for (const pob of b.poblaciones)
      for (const d of destinos) {
        if (d.apagado) continue
        if (d.grupo !== 'ALL' && d.grupo !== pob) continue
        if (d.tipo === 'TEACHING' && pob !== 'FACULTY') continue
        if (d.edificio === b.id) {
          const vDestino = Math.abs(nivel - d.nivel) * m
          rutas.push({ poblacion: pob, origen: b.id, destino: d.id, tipo: d.tipo, dist: 0, hMin: 0, vOrigen: 0, vDestino, total: redondear(vDestino, p.redondeo), enSitio: true, masCercano: false, camino: [] })
          continue
        }
        const vOrigen = Math.abs(nivel - p.pb) * m
        const vDestino = d.edificio ? Math.abs(p.pb - d.nivel) * m : 0
        const n1 = d.edificio ? (nodoBase.get(d.edificio) ?? -1) : (nodoDestino.get(d.id) ?? -1)
        const dist = dj && n1 >= 0 && Number.isFinite(dj.dist[n1]) ? dj.dist[n1] : null
        const hMin = dist === null ? null : dist / p.velocidad
        const camino: number[] = []
        if (dj && dist !== null) {
          const nodos: number[] = []
          for (let k = n1; k >= 0; k = dj.prev[k]) nodos.unshift(k)
          for (const k of nodos) camino.push(red.nodos[k][0], red.nodos[k][1])
        }
        rutas.push({
          poblacion: pob,
          origen: b.id,
          destino: d.id,
          tipo: d.tipo,
          dist,
          hMin,
          vOrigen,
          vDestino,
          total: hMin === null ? null : redondear(hMin + vOrigen + vDestino, p.redondeo),
          enSitio: false,
          masCercano: false,
          camino,
        })
      }
  }
  // uno por tipo: en un empate de minutos, el de menor distancia
  for (const porTipo of masCercanosPorTipo(rutas).values()) for (const r of porTipo.values()) r.masCercano = true
  return { red, nodoBase, nodoDestino, arboles, bases, destinos, rutas, avisos: [...new Set(avisos)], params: p }
}

/** Por «POBLACION:ORIGEN», la ruta más corta (en minutos) de cada tipo de destino. */
export function masCercanosPorTipo(rutas: Ruta[]): Map<string, Map<string, Ruta>> {
  const out = new Map<string, Map<string, Ruta>>()
  for (const r of rutas) {
    if (r.total === null) continue
    const k = `${r.poblacion}:${r.origen}`
    let m = out.get(k)
    if (!m) out.set(k, (m = new Map()))
    const actual = m.get(r.tipo)
    if (!actual || r.total < actual.total! || (r.total === actual.total && (r.dist ?? 0) < (actual.dist ?? 0))) m.set(r.tipo, r)
  }
  return out
}

/** Mediana de una lista de minutos. */
export function mediana(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const k = s.length >> 1
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2
}

// ---------------------------------------------------------------- matriz (una fila por base, como en el reporte)

export interface Columna {
  clave: string
  nombre: string
  /** Tipos de destino que entran: la celda es el más cercano de todos ellos. */
  tipos: string[]
  /** Aulas: la celda es la mediana de los recorridos, con el rango de los que no son internos. */
  mediana?: boolean
  poblaciones: Poblacion[]
}

export const COLUMNAS: Columna[] = [
  { clave: 'estac', nombre: 'Estac.', tipos: ['PARKING'], poblaciones: ['FACULTY', 'ADMIN'] },
  { clave: 'aulas', nombre: 'Aulas', tipos: ['TEACHING'], mediana: true, poblaciones: ['FACULTY'] },
  { clave: 'cafe', nombre: 'Café', tipos: ['CAFE'], poblaciones: ['FACULTY', 'ADMIN'] },
  { clave: 'rest', nombre: 'Rest.', tipos: ['RESTAURANT'], poblaciones: ['FACULTY', 'ADMIN'] },
  { clave: 'comedor', nombre: 'Com.', tipos: ['DINING'], poblaciones: ['FACULTY', 'ADMIN'] },
  { clave: 'salud', nombre: 'Salud', tipos: ['HEALTH', 'INFIRMARY'], poblaciones: ['FACULTY', 'ADMIN'] },
  { clave: 'acceso', nombre: 'Acc.', tipos: ['ACCESS'], poblaciones: ['FACULTY', 'ADMIN'] },
]

export interface Celda {
  /** Minutos: el más cercano o, en aulas, la mediana. */
  min: number
  /** La ruta del más cercano. */
  ruta: Ruta
  /** Aulas: rango de los recorridos que no son internos (0–0.5 min). */
  rango?: [number, number]
}

/** Por base de esa población, la celda de cada columna (sin rutas posibles, no hay celda). */
export function matriz(rutas: Ruta[], poblacion: Poblacion): Map<string, Map<string, Celda>> {
  const out = new Map<string, Map<string, Celda>>()
  const porOrigen = new Map<string, Ruta[]>()
  for (const r of rutas) if (r.poblacion === poblacion && r.total !== null) porOrigen.set(r.origen, [...(porOrigen.get(r.origen) ?? []), r])
  for (const [origen, rs] of porOrigen) {
    const fila = new Map<string, Celda>()
    for (const c of COLUMNAS) {
      if (!c.poblaciones.includes(poblacion)) continue
      const xs = rs.filter((r) => c.tipos.includes(r.tipo))
      if (!xs.length) continue
      const mejor = xs.reduce((a, b) => (b.total! < a.total! || (b.total === a.total && (b.dist ?? 0) < (a.dist ?? 0)) ? b : a))
      if (c.mediana) {
        const ext = xs.filter((r) => r.total! > 0.5).map((r) => r.total!)
        fila.set(c.clave, { min: mediana(xs.map((r) => r.total!))!, ruta: mejor, rango: ext.length ? [Math.min(...ext), Math.max(...ext)] : undefined })
      } else fila.set(c.clave, { min: mejor.total!, ruta: mejor })
    }
    out.set(origen, fila)
  }
  return out
}

/** Banda de minutos del reporte: 0–2, >2–4, >4–6, >6–8, >8 → 1…5. */
export const banda = (min: number): 1 | 2 | 3 | 4 | 5 => (min <= 2 ? 1 : min <= 4 ? 2 : min <= 6 ? 3 : min <= 8 ? 4 : 5)

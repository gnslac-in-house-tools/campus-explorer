// Limpia una planta arquitectónica .dwg y deja solo lo que da contexto: muros, columnas, cancelería, puertas y
// escaleras, como segmentos de línea en las coordenadas del propio DWG (metros). Se descartan cotas, ejes, textos,
// mobiliario, achurados, membrete, instalaciones y todo lo que esté en una capa apagada o congelada. Los bloques
// (puertas, núcleos) se explotan con su transformación; lo que un bloque dibuja en la capa «0» toma la capa del bloque.
//
// LibreDWG (WebAssembly) puede tronar con algunos archivos y dejar la instancia dañada, por eso cada archivo se lee en
// su propio proceso:  node scripts/plantas/extraer.mjs <archivo.dwg> <salida.json>
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(aqui, '../../node_modules/@mlightcad/libredwg-web')

/** Categoría de una capa (o null si se descarta). Sin acentos, en mayúsculas y sin el prefijo de una xref ligada. */
export function categoria(capa) {
  const c = capa
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/�/g, 'I') // «CANCELER�AS»: el acento llega roto en algunos archivos
    .toUpperCase()
    .split('$')
    .pop()
    .trim()
  if (/COTA|EJE|TEXT|MEMBRETE|MOB|MUEBLE|NOMEN|DEFP|HATCH|^H-|^H\d?$|SIM |PISO|PAV|ARB|VERDE|AGUA|CALLE|PROY|VEGET|REJILLA|TECHO|ZONIF|CUANTIF|SOLAPA|LOGO|XREF|^NIV|^REF-NIV|ALB|ACABADO|DETALLE|MODULACI|ESTACIONAMIENTO|CONTEXTO|PROH|WIPEOUT|^WO$|RACK|AMBIENTE|AREAS|MARCAS|BANQUETA|SACATE|COLADERA|BA[NÑ]O|VACIO|DIAG|ELEVACION|BARANDAL|^MOR$|^PS|^[34567]\.|SIMBO|JUEGOS|^PISO/.test(c))
    return null
  if (/MURO|NUCLEO/.test(c)) return 'muros'
  if (/COLUMNA|ESTRUCT|^1\.2 EST/.test(c)) return 'columnas'
  if (/CANCEL|CRIS|GLAZ|HERRER|^HER$/.test(c)) return 'cancel'
  if (/PUERTA|PTAS|^CARP|^1\.2\.1/.test(c)) return 'puertas'
  if (/ESCAL|ESCALREAS|^ESC$|ELEVADOR|RAMPA/.test(c)) return 'escaleras'
  return null
}

// matrices afines 2D [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f
const I = [1, 0, 0, 1, 0, 0]
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
/** Sistema de coordenadas del objeto: con extrusión hacia −Z el eje X se refleja. */
const ocs = (e) => ((e.extrusionDirection?.z ?? 1) < 0 ? [-1, 0, 0, 1, 0, 0] : I)

/** Puntos de un arco (radianes, antihorario) con un segmento cada ~10°. */
function arcPts(cx, cy, r, a0, a1) {
  let da = a1 - a0
  while (da <= 0) da += 2 * Math.PI
  const n = Math.max(2, Math.ceil(da / (Math.PI / 18)))
  return Array.from({ length: n + 1 }, (_, k) => [cx + r * Math.cos(a0 + (da * k) / n), cy + r * Math.sin(a0 + (da * k) / n)])
}

/** Vértices de una polilínea con bulges muestreados. */
function polyPts(vs, cerrada) {
  const out = []
  const n = vs.length
  for (let i = 0; i < n; i++) {
    const a = vs[i]
    out.push([a.x, a.y])
    if (!cerrada && i === n - 1) break
    const b = vs[(i + 1) % n]
    const bulge = a.bulge ?? 0
    if (!bulge) continue
    const th = 4 * Math.atan(bulge)
    const dx = b.x - a.x, dy = b.y - a.y
    const c = Math.hypot(dx, dy)
    if (!c) continue
    const r = c / (2 * Math.sin(th / 2))
    const phi = Math.atan2(dy, dx) + (Math.PI / 2 - th / 2)
    const cx = a.x + r * Math.cos(phi), cy = a.y + r * Math.sin(phi)
    const s0 = Math.atan2(a.y - cy, a.x - cx)
    const k = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 18)))
    for (let j = 1; j < k; j++) out.push([cx + Math.abs(r) * Math.cos(s0 + (th * j) / k), cy + Math.abs(r) * Math.sin(s0 + (th * j) / k)])
  }
  if (cerrada && n > 2) out.push([vs[0].x, vs[0].y])
  return out
}

async function leer(archivo) {
  const lib = await import('file:///' + path.join(root, 'dist/libredwg-web.js').replace(/\\/g, '/'))
  const wasm = fs.readFileSync(path.join(root, 'wasm/libredwg-web.wasm'))
  const dwg = lib.LibreDwg.createByWasmInstance(await lib.createModule({ wasmBinary: wasm, locateFile: (f) => f, print: () => {}, printErr: () => {} }))
  // algunas variables del encabezado truenan al leerse: no hacen falta para la geometría
  const h = dwg.dwg_dynapi_header_data.bind(dwg)
  dwg.dwg_dynapi_header_data = (d, n) => {
    try {
      return h(d, n)
    } catch {
      return undefined
    }
  }
  const b = fs.readFileSync(archivo)
  const data = dwg.dwg_read_data(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), lib.Dwg_File_Type.DWG)
  if (!data) throw new Error('no se pudo leer')
  return dwg.convert(data)
}

/** `clasificar(capa)` da la categoría de cada capa (o null para descartarla); `cats`, las categorías posibles. */
export async function extraer(archivo, clasificar = categoria, cats = ['muros', 'columnas', 'cancel', 'puertas', 'escaleras']) {
  const db = await leer(archivo)
  const capas = new Map(db.tables.LAYER.entries.map((l) => [l.name, l]))
  const visible = (c) => {
    const l = capas.get(c)
    return !l || (!l.off && !l.frozen && (l.colorIndex ?? 1) >= 0)
  }
  const bloques = new Map(db.tables.BLOCK_RECORD.entries.map((b) => [b.name, b]))
  const modelo = db.tables.BLOCK_RECORD.entries.find((b) => /^\*model_space$/i.test(b.name))
  const segs = Object.fromEntries(cats.map((c) => [c, []]))
  const stats = { entidades: 0, usadas: 0, bloques: 0 }

  const linea = (cat, m, pts) => {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = ap(m, pts[i - 1][0], pts[i - 1][1])
      const [x1, y1] = ap(m, pts[i][0], pts[i][1])
      if (Math.hypot(x1 - x0, y1 - y0) > 1e-4) segs[cat].push(x0, y0, x1, y1)
    }
  }

  function recorrer(ents, m, capaPadre, prof) {
    for (const e of ents) {
      stats.entidades++
      if (e.isVisible === false) continue
      // en un bloque, la capa «0» hereda la del bloque
      const capa = e.layer === '0' && capaPadre ? capaPadre : e.layer
      if (!visible(capa)) continue
      if (e.type === 'INSERT') {
        const b = bloques.get(e.name)
        if (!b?.entities?.length || prof > 6 || /^\*(model|paper)_space/i.test(e.name)) continue
        const r = e.rotation ?? 0
        const sx = e.xScale ?? 1, sy = e.yScale ?? 1
        const bp = b.basePoint ?? { x: 0, y: 0 }
        const local = mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), e.insertionPoint.x, e.insertionPoint.y], mul([sx, 0, 0, sy, 0, 0], [1, 0, 0, 1, -bp.x, -bp.y]))
        stats.bloques++
        recorrer(b.entities, mul(m, mul(ocs(e), local)), capa, prof + 1)
        continue
      }
      const cat = clasificar(capa)
      if (!cat) continue
      const mm = mul(m, ocs(e))
      if (e.type === 'LINE') linea(cat, m, [[e.startPoint.x, e.startPoint.y], [e.endPoint.x, e.endPoint.y]])
      else if (e.type === 'LWPOLYLINE') linea(cat, mm, polyPts(e.vertices ?? [], ((e.flag ?? 0) & 512) !== 0 || ((e.flag ?? 0) & 1) !== 0))
      else if (e.type === 'POLYLINE2D' || e.type === 'POLYLINE3D') linea(cat, mm, polyPts(e.vertices ?? [], ((e.flag ?? 0) & 1) !== 0))
      else if (e.type === 'ARC') linea(cat, mm, arcPts(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle))
      else if (e.type === 'CIRCLE') linea(cat, mm, arcPts(e.center.x, e.center.y, e.radius, 0, 2 * Math.PI))
      else continue
      stats.usadas++
    }
  }
  const raiz = modelo?.entities?.length ? modelo.entities : db.entities.filter((e) => !e.isInPaperSpace && (!modelo || e.ownerBlockRecordSoftId === modelo.handle))
  recorrer(raiz, I, null, 0)

  // limpieza: centímetros, sin segmentos repetidos
  for (const k of Object.keys(segs)) {
    const v = segs[k]
    const vistos = new Set()
    const out = []
    for (let i = 0; i < v.length; i += 4) {
      let q = [v[i], v[i + 1], v[i + 2], v[i + 3]].map((n) => Math.round(n * 100) / 100)
      if (q[0] > q[2] || (q[0] === q[2] && q[1] > q[3])) q = [q[2], q[3], q[0], q[1]]
      if (q[0] === q[2] && q[1] === q[3]) continue
      const key = q.join(',')
      if (vistos.has(key)) continue
      vistos.add(key)
      out.push(...q)
    }
    segs[k] = out
  }
  return { archivo: path.basename(archivo), unidades: db.header?.INSUNITS ?? null, stats, segs }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [archivo, salida] = process.argv.slice(2)
  const r = await extraer(archivo)
  fs.mkdirSync(path.dirname(salida), { recursive: true })
  fs.writeFileSync(salida, JSON.stringify(r))
  const n = Object.fromEntries(Object.entries(r.segs).map(([k, v]) => [k, v.length / 4]))
  console.log(JSON.stringify({ archivo: r.archivo, ...n }))
}

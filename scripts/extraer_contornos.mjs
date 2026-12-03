// Extrae las polilíneas base de los edificios del data.json del Campus Space Explorer anterior
// y las escribe como DXF (R12 ASCII, POLYLINE cerradas) en coordenadas de mundo (las del .3dm, metros).
// Uso: node scripts/extraer_contornos.mjs <data.json> <salida.dxf>
import fs from 'node:fs'

const [, , src, out] = process.argv
if (!src || !out) {
  console.error('Uso: node scripts/extraer_contornos.mjs <data.json> <salida.dxf>')
  process.exit(1)
}
const d = JSON.parse(fs.readFileSync(src, 'utf8'))
const [ox, oy] = d.meta.origenLocal
const LAYER = 'EDIFICIOS_BASE'
const f = (n) => n.toFixed(4)
const lines = []
const g = (code, value) => lines.push(String(code), String(value))

g(0, 'SECTION'); g(2, 'HEADER')
g(9, '$ACADVER'); g(1, 'AC1009')
g(9, '$INSUNITS'); g(70, 6) // metros
g(0, 'ENDSEC')
g(0, 'SECTION'); g(2, 'TABLES')
g(0, 'TABLE'); g(2, 'LAYER'); g(70, 1)
g(0, 'LAYER'); g(2, LAYER); g(70, 0); g(62, 8); g(6, 'CONTINUOUS')
g(0, 'ENDTAB')
g(0, 'ENDSEC')
g(0, 'SECTION'); g(2, 'ENTITIES')

let n = 0
for (const c of d.contornos) {
  const pts = []
  for (let i = 0; i < c.pts.length; i += 2) pts.push([c.pts[i] + ox, c.pts[i + 1] + oy])
  // quita el último punto si repite el primero: la polilínea se marca cerrada
  const [a, b] = [pts[0], pts[pts.length - 1]]
  if (pts.length > 2 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) pts.pop()
  if (pts.length < 3) continue
  g(0, 'POLYLINE'); g(8, LAYER); g(66, 1); g(10, 0); g(20, 0); g(30, f(c.z ?? 0)); g(70, 1)
  for (const [x, y] of pts) { g(0, 'VERTEX'); g(8, LAYER); g(10, f(x)); g(20, f(y)); g(30, f(c.z ?? 0)) }
  g(0, 'SEQEND'); g(8, LAYER)
  n++
}
g(0, 'ENDSEC'); g(0, 'EOF')
fs.writeFileSync(out, lines.join('\r\n') + '\r\n')
console.log(`${n} polilíneas cerradas → ${out}`)

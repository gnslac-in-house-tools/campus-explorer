// Revisa que el build no lleve datos: la app se publica vacía y cada usuario pone los suyos desde su carpeta.
// Uso: node scripts/verificar-build.mjs [carpeta]   (por defecto dist). Sale con código 1 si encuentra
//   - un <script type="application/octet-stream"> en algún .html,
//   - un archivo .3dm, .xlsx, .dwg, .dxf o .b64,
//   - un archivo de más de 15 MB.
import fs from 'node:fs'
import path from 'node:path'

const MAX = 15 * 1024 * 1024
const PROHIBIDAS = /\.(3dm|xlsx|dwg|dxf|b64)$/i
const OCTET = /<script[^>]*type\s*=\s*["']?application\/octet-stream/i

const raiz = path.resolve(process.argv[2] ?? 'dist')
if (!fs.existsSync(raiz) || !fs.statSync(raiz).isDirectory()) {
  console.error(`No existe la carpeta ${raiz}`)
  process.exit(1)
}

const problemas = []
function recorrer(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const ruta = path.join(dir, e.name)
    if (e.isDirectory()) {
      recorrer(ruta)
      continue
    }
    const rel = path.relative(raiz, ruta).split(path.sep).join('/')
    if (PROHIBIDAS.test(e.name)) problemas.push(`${rel}: archivo de datos (.3dm, .xlsx, .dwg, .dxf o .b64)`)
    const tam = fs.statSync(ruta).size
    if (tam > MAX) problemas.push(`${rel}: pesa ${(tam / 1048576).toFixed(1)} MB (máximo 15 MB)`)
    if (/\.html?$/i.test(e.name) && OCTET.test(fs.readFileSync(ruta, 'utf8'))) problemas.push(`${rel}: trae un <script type="application/octet-stream"> (datos horneados)`)
  }
}
recorrer(raiz)

if (problemas.length) {
  console.error(`El build en ${raiz} lleva datos o archivos de más:\n- ${problemas.join('\n- ')}`)
  process.exit(1)
}
console.log(`Build limpio: ${raiz} no lleva datos horneados.`)

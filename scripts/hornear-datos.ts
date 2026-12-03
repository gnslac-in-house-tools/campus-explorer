// Lee los tres archivos de _entrada/ con los mismos lectores de la app y guarda las «partes» ya procesadas como
// JSON comprimido (gzip + base64). Lo usa el build de SharePoint: ahí la vista previa corre el HTML en un iframe
// aislado sin red (sin fetch ni CDN), así que el modelo no se puede leer con rhino3dm al abrir; va horneado adentro.
// Uso: node scripts/hornear-datos.ts [salida]   (por defecto .cache/datos.b64)
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { ARCHIVO_PLANTAS, ENTRADA, leerParte, type Fuente, type Partes } from '../src/io/load.ts'
import { ARCHIVO_CONTEXTO } from '../src/io/contexto.ts'

const salida = process.argv[2] ?? '.cache/datos.b64'
const r3 = (n: number) => Math.round(n * 1000) / 1000 // milímetros: de sobra para plantas y alturas

const partes: Partes = {}
for (const f of ['modelo', 'bases', 'colaboradores'] as Fuente[]) {
  const b = fs.readFileSync(path.join('_entrada', ENTRADA[f]))
  Object.assign(partes, await leerParte(f, ENTRADA[f], b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer))
}

// las plantas arquitectónicas (scripts/plantas/armar.ts), si existen: ya vienen compactas
const archivoPlantas = path.join('_entrada', ARCHIVO_PLANTAS)
if (fs.existsSync(archivoPlantas)) partes.plantas = JSON.parse(fs.readFileSync(archivoPlantas, 'utf8'))
const archivoContexto = path.join('_entrada', ARCHIVO_CONTEXTO)
if (fs.existsSync(archivoContexto)) partes.contexto = JSON.parse(fs.readFileSync(archivoContexto, 'utf8'))

const json = JSON.stringify(partes, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) ? r3(v) : v))
const gz = zlib.gzipSync(json, { level: 9 })
fs.mkdirSync(path.dirname(salida), { recursive: true })
fs.writeFileSync(salida, gz.toString('base64'))
const mb = (n: number) => (n / 1e6).toFixed(2) + ' MB'
console.log(`Datos horneados: ${partes.modelo?.spaces.length ?? 0} espacios, ${partes.bases?.outlines.length ?? 0} contornos, ${partes.colaboradores?.people.length ?? 0} personas, ${partes.plantas?.planos.length ?? 0} plantas · JSON ${mb(json.length)} → gzip ${mb(gz.length)} → ${salida}`)

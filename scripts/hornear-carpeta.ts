// Mete una carpeta de datos en el build de un solo archivo (`npm run build:sharepoint`).
// Lee los archivos que la app reconoce (src/io/carpeta.ts: clasificar) del primer nivel de CAMPUS_CARPETA (de los
// .xlsx, solo los que usa una madre del proyecto) y los guarda
// como un paquete en xz + base64 (src/io/embebido.ts; con la herramienta `xz` del sistema, la de Git Bash en Windows;
// si no está, gzip). Cada .3dm va ya leído (la vista previa de SharePoint no
// alcanza el CDN de rhino3dm) y con un marcador vacío en su lugar; cada .xlsx se reempaca sin compresión para que el
// xz del paquete lo comprima junto con lo demás (2.9 MB → ~0.5 MB).
// Uso: CAMPUS_CARPETA=<ruta> node scripts/hornear-carpeta.ts [salida]   (por defecto .cache/carpeta.b64)
// La salida tiene datos del usuario: .cache/ y dist-sharepoint/ no entran al repo.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { clasificar } from '../src/io/carpeta.ts'
import { leerParte } from '../src/io/load.ts'
import { armarPaquete, excelsAHornear, type CabeceraPaquete } from '../src/io/embebido.ts'
import { leerProyecto } from '../src/engine/datos/proyecto.ts'

const raiz = process.env.CAMPUS_CARPETA
if (!raiz || !fs.existsSync(raiz)) {
  console.error('Falta CAMPUS_CARPETA=<carpeta de datos>')
  process.exit(1)
}
const salida = process.argv[2] ?? '.cache/carpeta.b64'

/** El mismo .xlsx (zip) con sus entradas sin comprimir: SheetJS lo lee igual y el gzip de afuera lo comprime mejor. */
function zipSinCompresion(zip: Buffer): Buffer {
  let eocd = zip.length - 22
  while (eocd >= 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd--
  if (eocd < 0) throw new Error('no es un zip')
  const n = zip.readUInt16LE(eocd + 10)
  let p = zip.readUInt32LE(eocd + 16)
  const locales: Buffer[] = []
  const centrales: Buffer[] = []
  let desplazamiento = 0
  for (let i = 0; i < n; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error('directorio central dañado')
    const metodo = zip.readUInt16LE(p + 10)
    const crc = zip.readUInt32LE(p + 16)
    const comprimido = zip.readUInt32LE(p + 20)
    const lNombre = zip.readUInt16LE(p + 28)
    const lExtra = zip.readUInt16LE(p + 30)
    const lComentario = zip.readUInt16LE(p + 32)
    const local = zip.readUInt32LE(p + 42)
    const nombre = zip.subarray(p + 46, p + 46 + lNombre)
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const crudo = zip.subarray(inicio, inicio + comprimido)
    const datos = metodo === 0 ? crudo : metodo === 8 ? zlib.inflateRawSync(crudo) : null
    if (!datos) throw new Error(`método de compresión ${metodo} no soportado`)
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0)
    lh.writeUInt16LE(20, 4)
    lh.writeUInt16LE(0, 6) // sin descriptor de datos: tamaños y CRC ya van aquí
    lh.writeUInt16LE(0, 8)
    lh.writeUInt32LE(zip.readUInt32LE(p + 12), 10) // hora y fecha
    lh.writeUInt32LE(crc, 14)
    lh.writeUInt32LE(datos.length, 18)
    lh.writeUInt32LE(datos.length, 22)
    lh.writeUInt16LE(lNombre, 26)
    lh.writeUInt16LE(0, 28)
    locales.push(lh, nombre, datos)
    const ch = Buffer.from(zip.subarray(p, p + 46))
    ch.writeUInt16LE(0, 8)
    ch.writeUInt16LE(0, 10)
    ch.writeUInt32LE(datos.length, 20)
    ch.writeUInt32LE(datos.length, 24)
    ch.writeUInt16LE(0, 30)
    ch.writeUInt16LE(0, 32)
    ch.writeUInt32LE(desplazamiento, 42)
    centrales.push(ch, nombre)
    desplazamiento += 30 + lNombre + datos.length
    p += 46 + lNombre + lExtra + lComentario
  }
  const central = Buffer.concat(centrales)
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50, 0)
  fin.writeUInt16LE(n, 8)
  fin.writeUInt16LE(n, 10)
  fin.writeUInt32LE(central.length, 12)
  fin.writeUInt32LE(desplazamiento, 16)
  return Buffer.concat([...locales, central, fin])
}

const r3 = (x: number) => Math.round(x * 1000) / 1000 // milímetros: de sobra para huellas y alturas
const redondear = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'number' && !Number.isInteger(x) ? r3(x) : x)))

const nombres = fs.readdirSync(raiz, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name)
const cl = clasificar(nombres)
const madres = cl.proyecto ? leerProyecto(fs.readFileSync(path.join(raiz, cl.proyecto), 'utf8')).madres : null
const excels = excelsAHornear(cl.excels, madres)
const fuera = cl.excels.filter((n) => !excels.includes(n))
if (fuera.length) console.log(`  Fuera del HTML (ninguna madre los usa): ${fuera.join(', ')}`)
const elegidos = [cl.proyecto, cl.plantas, cl.contexto, cl.recorridos, ...cl.modelos, ...excels, ...cl.bases].filter((x): x is string => !!x)
const cabecera: CabeceraPaquete = { nombre: path.basename(path.resolve(raiz)), archivos: [], modelos: {} }
const datos: Uint8Array[] = []
for (const nombre of elegidos) {
  const b = fs.readFileSync(path.join(raiz, nombre))
  let d: Uint8Array = b
  if (cl.modelos.includes(nombre)) {
    const parte = (await leerParte('modelo', nombre, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)).modelo!
    cabecera.modelos[nombre] = redondear(parte)
    d = new Uint8Array(0)
    console.log(`  ${nombre}: ${parte.spaces.length} espacios y ${parte.areaUtil?.length ?? 0} niveles con área útil leídos`)
  } else if (nombre.toLowerCase().endsWith('.xlsx')) {
    d = zipSinCompresion(b)
  }
  cabecera.archivos.push({ nombre, tamano: d.length, fecha: Math.round(fs.statSync(path.join(raiz, nombre)).mtimeMs) })
  datos.push(d)
}
const paquete = armarPaquete(cabecera, datos)
let codec = 'xz'
let comprimido: Buffer
try {
  comprimido = execFileSync('xz', ['--format=xz', '--check=crc32', '--lzma2=preset=9e,dict=32MiB', '-c'], { input: paquete, maxBuffer: 512 * 1024 * 1024 })
} catch {
  console.warn('Sin la herramienta xz: la carpeta va en gzip y el HTML puede pasar de 5 MB')
  codec = 'gzip'
  comprimido = zlib.gzipSync(paquete, { level: 9 })
}
fs.mkdirSync(path.dirname(salida), { recursive: true })
// primera línea: el códec; luego el base64
fs.writeFileSync(salida, `${codec}\n${comprimido.toString('base64')}`)
const mb = (n: number) => (n / 1e6).toFixed(2) + ' MB'
console.log(`Carpeta horneada: ${cabecera.archivos.map((a) => a.nombre).join(', ')} · ${mb(paquete.length)} → ${codec} ${mb(comprimido.length)} → ${salida}`)

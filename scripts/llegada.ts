// Llegada de archivos nuevos del cliente (.3dm y Excel): compara cada uno contra la versión activa de la carpeta de
// datos y escribe un reporte de lo que cambió y de lo que va a haber que volver a aprobar, ANTES de reemplazar nada.
// Con --aplicar, además: guarda los originales en <carpeta>/_llegadas/<entrega>/, archiva los activos en
// <carpeta>/_anterior/<nombre>.<AAAAMMDD>.<ext> y pone los nuevos con el nombre fijo que usa el proyecto.
//
// Uso: CAMPUS_CARPETA=<carpeta de datos> node scripts/llegada.ts <carpeta de la entrega> [--aplicar] [--original <.3dm>]
//   --original: el .3dm del cliente del que salió el activo (si le hicimos correcciones), para revisar si la entrega
//               nueva ya las trae. Sin él se usa el .3dm más reciente de _llegadas/ que no sea de esta entrega.
// El reporte (con datos del cliente) queda en <carpeta>/_llegadas/<entrega>/reporte.md: nunca en el repo.
import fs from 'node:fs'
import path from 'node:path'
import { read3dm, type Modelo3dm } from '../src/io/read3dm.ts'
import { leerProyecto, type Madre, type Proyecto } from '../src/engine/datos/proyecto.ts'
import { hojasDe, leerTabla } from '../src/engine/datos/tabla.ts'
import { correccionesPerdidas, difModelo, difTabla, type DifModelo, type DifTabla } from '../src/engine/datos/diferencias.ts'
import { ARCHIVO_PROYECTO } from '../src/io/carpeta.ts'

const raiz = process.env.CAMPUS_CARPETA
const args = process.argv.slice(2)
const entrega = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--original')
const aplicar = args.includes('--aplicar')
const iOriginal = args.indexOf('--original')
const originalArg = iOriginal >= 0 ? args[iOriginal + 1] : undefined
if (!raiz || !fs.existsSync(raiz) || !entrega || !fs.existsSync(entrega)) {
  console.error('Uso: CAMPUS_CARPETA=<carpeta de datos> node scripts/llegada.ts <carpeta de la entrega> [--aplicar] [--original <.3dm>]')
  process.exit(1)
}

const bytes = (ruta: string): ArrayBuffer => {
  const b = fs.readFileSync(ruta)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}
const proyecto: Proyecto = leerProyecto(fs.readFileSync(path.join(raiz, ARCHIVO_PROYECTO), 'utf8'))
const nombreEntrega = path.basename(path.resolve(entrega))
const destinoEntrega = path.join(raiz, '_llegadas', nombreEntrega)
const archivos = fs.readdirSync(entrega, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('~$')).map((e) => e.name)
const modelos = archivos.filter((n) => n.toLowerCase().endsWith('.3dm'))
const excels = archivos.filter((n) => n.toLowerCase().endsWith('.xlsx'))

/** La madre de un Excel que llega: la que tiene su hoja en el libro y su columna llave en la fila de encabezados. */
function madreDe(ruta: string): Madre | null {
  const b = bytes(ruta)
  const hojas = hojasDe(b)
  for (const m of proyecto.madres) {
    if (m.archivo.startsWith('@') || !hojas.includes(m.hoja)) continue
    if (m.llaveFila && !leerTabla(b, m.hoja, m.filaEncabezados).columnas.includes(m.llaveFila)) continue
    return m
  }
  return null
}

/** El .3dm original anterior del cliente, para revisar nuestras correcciones. */
function originalAnterior(): string | null {
  if (originalArg) return originalArg
  const dir = path.join(raiz!, '_llegadas')
  if (!fs.existsSync(dir)) return null
  const candidatos = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== nombreEntrega)
    .flatMap((e) => fs.readdirSync(path.join(dir, e.name)).filter((n) => n.toLowerCase().endsWith('.3dm')).map((n) => path.join(dir, e.name, n)))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  return candidatos[0] ?? null
}

const n = (x: number) => x.toLocaleString('es-MX')
const flecha = (a: number, b: number) => (a === b ? `${n(a)} (igual)` : `${n(a)} → ${n(b)}`)
const lineas: string[] = [`# Llegada «${nombreEntrega}»`, '', `Carpeta de datos: ${path.resolve(raiz)}`, '']
const reemplazos: { origen: string; activo: string }[] = []
const ligasPorReaprobar = new Set<string>()
const nombreSub = (id: string) => proyecto.subramas.find((s) => s.id === id)?.nombre ?? id

function reporteModelo(d: DifModelo, perdidas: ReturnType<typeof correccionesPerdidas> | null) {
  lineas.push(`- Espacios: ${flecha(d.espacios.antes, d.espacios.despues)}`)
  lineas.push(`- Nuevos: ${d.agregados.length}${d.agregados.length ? ` (${d.agregados.slice(0, 15).map((x) => x.id || x.guid).join(', ')}${d.agregados.length > 15 ? '…' : ''})` : ''}`)
  lineas.push(`- Quitados: ${d.quitados.length}${d.quitados.length ? ` (${d.quitados.slice(0, 15).map((x) => x.id || x.guid).join(', ')}${d.quitados.length > 15 ? '…' : ''})` : ''}`)
  lineas.push(`- Rehechos en Rhino (guid nuevo, mismo ID; pierden lo ligado a su guid): ${d.rehechos.length}`)
  lineas.push(`- Con cambios (mismo objeto): ${n(d.cambiados)}; de geometría: ${n(d.geometria)}`)
  lineas.push(`- IDs «Por validar»: ${flecha(d.porValidar.antes, d.porValidar.despues)} · IDs repetidos: ${flecha(d.idsDuplicados.antes, d.idsDuplicados.despues)} · sin geometría: ${flecha(d.sinGeometria.antes, d.sinGeometria.despues)}`)
  lineas.push(`- Área útil total (m²): ${flecha(d.areaUtil.antes, d.areaUtil.despues)}${d.areaUtil.niveles.length ? ` en ${d.areaUtil.niveles.length} niveles: ${d.areaUtil.niveles.map((x) => `${x.clave} ${n(x.antes)}→${n(x.despues)}`).join(', ')}` : ''}`)
  lineas.push('', '**Campos que cambiaron (espacios):**', '')
  const campos = Object.entries(d.porCampo).sort((a, b) => b[1] - a[1])
  if (!campos.length) lineas.push('- ninguno')
  for (const [campo, k] of campos) {
    const ej = d.ejemplos[campo].map((e) => `${e.id}: «${e.antes}» → «${e.despues}»`).join('; ')
    lineas.push(`- ${campo}: ${n(k)} — p. ej. ${ej}`)
  }
  lineas.push('', '**Reparto de valores que cambió:**', '')
  if (!Object.keys(d.conteos).length) lineas.push('- ninguno')
  for (const [campo, lista] of Object.entries(d.conteos)) {
    lineas.push(`- ${campo}: ${lista.slice(0, 10).map((c) => `«${c.valor}» ${n(c.antes)}→${n(c.despues)}`).join(', ')}${lista.length > 10 ? ` y ${lista.length - 10} más` : ''}`)
  }
  lineas.push('', '**Nuestras correcciones sobre el archivo anterior:**', '')
  if (!perdidas) lineas.push('- no se revisaron (sin el original anterior del cliente: usa --original)')
  else if (!perdidas.length) lineas.push('- la entrega nueva ya las trae todas (o no había)')
  else {
    lineas.push(`- ${perdidas.length} NO vienen en la entrega nueva: hay que volver a aplicarlas o pedir que las incorporen:`)
    for (const p of perdidas.slice(0, 30)) lineas.push(`  - ${p.id} · ${p.campo}: nuestro «${p.nuestro}», llega «${p.llega}»`)
  }
  lineas.push('')
}

function reporteTabla(d: DifTabla) {
  lineas.push(`- Filas: ${flecha(d.filas.antes, d.filas.despues)} · nuevas ${n(d.agregadas)} · quitadas ${n(d.quitadas)} · con cambios ${n(d.cambiadas)} · llaves repetidas ${n(d.llavesDuplicadas)}`)
  if (d.columnasNuevas.length) lineas.push(`- Columnas nuevas: ${d.columnasNuevas.join(', ')}`)
  if (d.columnasQuitadas.length) lineas.push(`- Columnas que ya no están: ${d.columnasQuitadas.join(', ')} (revisar recetas y ligas que las usen)`)
  const cols = Object.entries(d.porColumna).sort((a, b) => b[1] - a[1])
  if (cols.length) lineas.push(`- Cambios por columna: ${cols.map(([c, k]) => `${c} ${n(k)}`).join(', ')}`)
  lineas.push('')
}

// --- modelo
let modeloActivo: Modelo3dm | null = null
if (modelos.length > 1) lineas.push(`⚠ Llegaron ${modelos.length} .3dm: solo se compara el más reciente.`, '')
const modeloNuevo = modelos.sort((a, b) => fs.statSync(path.join(entrega, b)).mtimeMs - fs.statSync(path.join(entrega, a)).mtimeMs)[0]
if (modeloNuevo && proyecto.modelo) {
  const activo = path.join(raiz, proyecto.modelo.archivo)
  console.log(`Leyendo ${proyecto.modelo.archivo} y ${modeloNuevo}…`)
  modeloActivo = await read3dm(bytes(activo))
  const nuevo = await read3dm(bytes(path.join(entrega, modeloNuevo)))
  const orig = originalAnterior()
  const perdidas = orig ? correccionesPerdidas((await read3dm(bytes(orig))).spaces, modeloActivo.spaces, nuevo.spaces) : null
  lineas.push(`## Modelo: «${modeloNuevo}» en lugar de «${proyecto.modelo.archivo}»`, '')
  if (orig) lineas.push(`Original anterior del cliente: ${orig}`, '')
  const d = difModelo(modeloActivo.spaces, nuevo.spaces, modeloActivo.areaUtil, nuevo.areaUtil)
  reporteModelo(d, perdidas)
  if (d.cambiados || d.agregados.length || d.quitados.length || d.rehechos.length) {
    // cambia la huella del modelo: todas las ligas aprobadas quedan desactualizadas
    for (const l of proyecto.ligas) if (l.aprobada) ligasPorReaprobar.add(l.subrama)
  }
  reemplazos.push({ origen: path.join(entrega, modeloNuevo), activo })
}

// --- Excel
for (const x of excels) {
  const ruta = path.join(entrega, x)
  const m = madreDe(ruta)
  if (!m) {
    lineas.push(`## Excel «${x}»: no corresponde a ninguna madre del proyecto (no se usa)`, '')
    continue
  }
  lineas.push(`## Excel «${x}» en lugar de «${m.archivo}» (hoja «${m.hoja}», llave «${m.llaveFila ?? 'sin llave'}»)`, '')
  const antes = leerTabla(bytes(path.join(raiz, m.archivo)), m.hoja, m.filaEncabezados)
  const despues = leerTabla(bytes(ruta), m.hoja, m.filaEncabezados)
  if (m.llaveFila) reporteTabla(difTabla(antes, despues, m.llaveFila))
  else lineas.push('- Sin columna llave: no se comparan filas.', '')
  if (JSON.stringify(antes) !== JSON.stringify(despues)) {
    const ramas = new Set(proyecto.ramas.filter((r) => r.madre === m.id).map((r) => r.id))
    const subs = new Set(proyecto.subramas.filter((s) => ramas.has(s.rama)).map((s) => s.id))
    for (const l of proyecto.ligas) if (l.aprobada && subs.has(l.subrama)) ligasPorReaprobar.add(l.subrama)
  }
  reemplazos.push({ origen: ruta, activo: path.join(raiz, m.archivo) })
}

lineas.push('## Qué sigue', '')
lineas.push(
  ligasPorReaprobar.size
    ? `- Volver a aprobar en el asistente (Datos) las ligas de: ${[...ligasPorReaprobar].map(nombreSub).join(', ')}. Hasta entonces el tablero sigue con lo aprobado.`
    : '- Ninguna liga cambia.',
)
lineas.push('- Si cambiaron edificios o niveles: regenerar plantas.json (scripts/plantas/armar.ts).')
lineas.push('- Verificar cifras clave y luego `npm run build:sharepoint`.')

fs.mkdirSync(destinoEntrega, { recursive: true })
const reporte = lineas.join('\n') + '\n'
fs.writeFileSync(path.join(destinoEntrega, 'reporte.md'), reporte)
console.log('\n' + reporte)

if (aplicar) {
  const hoy = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const archivo = path.join(raiz, '_anterior')
  fs.mkdirSync(archivo, { recursive: true })
  for (const { origen, activo } of reemplazos) {
    fs.copyFileSync(origen, path.join(destinoEntrega, path.basename(origen)))
    const ext = path.extname(activo)
    let guardado = path.join(archivo, `${path.basename(activo, ext)}.${hoy}${ext}`)
    for (let k = 2; fs.existsSync(guardado); k++) guardado = path.join(archivo, `${path.basename(activo, ext)}.${hoy}-${k}${ext}`)
    fs.copyFileSync(activo, guardado)
    fs.copyFileSync(origen, activo)
    console.log(`${path.basename(activo)} ← ${path.basename(origen)} (el anterior en _anterior/${path.basename(guardado)})`)
  }
  console.log(`Originales de la entrega en ${destinoEntrega}`)
}

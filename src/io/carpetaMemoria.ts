// Carpeta en memoria: para pruebas y para el modo de demostración. Las fechas son enteros deterministas
// (empiezan en 1 y suben de uno en uno con cada escritura), sin reloj.
import { ErrorSoloLectura, type ArchivoCarpeta, type Carpeta } from './carpeta.ts'

interface Entrada {
  datos: ArrayBuffer
  fecha: number
}

function aBuffer(contenido: string | ArrayBuffer): ArrayBuffer {
  if (typeof contenido !== 'string') return contenido
  const bytes = new TextEncoder().encode(contenido)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

export function carpetaEnMemoria(
  archivos: Record<string, string | ArrayBuffer>,
  escribible = true,
): Carpeta & { tocar(nombre: string): void } {
  let reloj = 0
  const entradas = new Map<string, Entrada>()
  for (const [nombre, contenido] of Object.entries(archivos)) entradas.set(nombre, { datos: aBuffer(contenido), fecha: ++reloj })

  return {
    nombre: 'memoria',
    escribible,
    async listar(): Promise<ArchivoCarpeta[]> {
      return [...entradas].map(([nombre, e]) => ({ nombre, tamano: e.datos.byteLength, fecha: e.fecha }))
    },
    async leer(nombre) {
      const e = entradas.get(nombre)
      if (!e) throw new Error(`No existe el archivo ${nombre}`)
      return e.datos.slice(0)
    },
    async fecha(nombre) {
      return entradas.get(nombre)?.fecha ?? null
    },
    async escribir(nombre, datos) {
      if (!escribible) throw new ErrorSoloLectura()
      entradas.set(nombre, { datos: aBuffer(datos), fecha: ++reloj })
    },
    tocar(nombre) {
      const e = entradas.get(nombre)
      if (e) e.fecha = ++reloj
    },
  }
}

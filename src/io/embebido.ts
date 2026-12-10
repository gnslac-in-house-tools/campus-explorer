// Build de un solo archivo (`npm run build:sharepoint`): la carpeta de datos va dentro del HTML.
// La vista previa de SharePoint corre el HTML en un iframe aislado sin red (sin fetch ni CDN) ni diálogo de carpetas,
// así que el build mete la carpeta entera (scripts/hornear-carpeta.ts) en un <script id="ce-carpeta"> y la app la
// abre al arrancar (en xz, o gzip si el sistema no tenía xz). El .3dm va ya leído (sin rhino3dm, que vive en un CDN):
// la carpeta lo lista y `modeloLeido` lo da.
import type { Partes } from './load.ts'
import type { Carpeta } from './carpeta.ts'
import { carpetaEnMemoria } from './carpetaMemoria.ts'

/** Build de un solo archivo (`vite build --mode sharepoint`). */
export const SHAREPOINT = import.meta.env?.MODE === 'sharepoint'

/**
 * Cargar carpeta y archivos de entrada (modelo, dataset, distancias): solo en desarrollo. Lo que se comparte es una foto
 * fija (el HTML de SharePoint con la carpeta dentro), para que nadie le meta su propio .3dm o Excel y cada quien vea un
 * tablero distinto. Los datos se cambian en desarrollo y se vuelve a armar y subir el HTML.
 */
export const CARGA_DE_ENTRADAS = import.meta.env?.DEV === true

/** Cabecera del paquete: los archivos (en orden, sus bytes van seguidos tras la cabecera) y los .3dm ya leídos. */
export interface CabeceraPaquete {
  nombre: string
  /** fecha: la del archivo en la carpeta (ms); los paquetes viejos no la traen */
  archivos: { nombre: string; tamano: number; fecha?: number }[]
  modelos: Record<string, NonNullable<Partes['modelo']>>
}

/**
 * Los Excel que entran al HTML: solo los que usa alguna madre del proyecto (un Excel suelto en la carpeta, como el de
 * «Exportar User Text», no alimenta nada y solo pesa). Sin archivo de proyecto, todos.
 */
export function excelsAHornear(excels: string[], madres: { archivo: string }[] | null): string[] {
  if (!madres) return excels
  const usados = new Set(madres.map((m) => m.archivo.toLowerCase()))
  return excels.filter((n) => usados.has(n.toLowerCase()))
}

/** Paquete = [4 bytes: largo de la cabecera, little endian][cabecera JSON][bytes de cada archivo, en orden]. */
export function armarPaquete(cabecera: CabeceraPaquete, datos: Uint8Array[]): Uint8Array {
  const cab = new TextEncoder().encode(JSON.stringify(cabecera))
  const total = 4 + cab.length + datos.reduce((s, d) => s + d.length, 0)
  const out = new Uint8Array(total)
  new DataView(out.buffer).setUint32(0, cab.length, true)
  out.set(cab, 4)
  let o = 4 + cab.length
  for (const d of datos) {
    out.set(d, o)
    o += d.length
  }
  return out
}

export function abrirPaquete(bytes: Uint8Array): { cabecera: CabeceraPaquete; archivos: Record<string, ArrayBuffer> } {
  const largo = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true)
  const cabecera = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + largo))) as CabeceraPaquete
  const archivos: Record<string, ArrayBuffer> = {}
  let o = 4 + largo
  for (const a of cabecera.archivos) {
    archivos[a.nombre] = bytes.slice(o, o + a.tamano).buffer
    o += a.tamano
  }
  return { cabecera, archivos }
}

const deB64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

/* eslint-disable @typescript-eslint/no-explicit-any */
/** xz → bytes con xzwasm (el navegador no trae xz; xz deja el Excel en una quinta parte de lo que deja gzip). */
async function unxz(xz: Uint8Array): Promise<ArrayBuffer> {
  const m: any = await import('xzwasm')
  const Xz = m.XzReadableStream ?? m.default?.XzReadableStream
  if (!Xz._moduleInstance) {
    // xzwasm pide su propio WebAssembly a una data: URL con fetch, que la vista previa de SharePoint bloquea:
    // mientras se instancia, esa URL se contesta aquí mismo
    const original = globalThis.fetch
    globalThis.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
      const s = String(u)
      return s.startsWith('data:') ? new Response(deB64(s.slice(s.indexOf(',') + 1)) as BodyInit) : original(u, init)
    }) as typeof fetch
    try {
      await Xz._getModuleInstance()
    } finally {
      globalThis.fetch = original
    }
  }
  return new Response(new Xz(new Blob([xz as BlobPart]).stream())).arrayBuffer()
}

async function descomprimir(b64: string, codec: string | undefined): Promise<Uint8Array> {
  const bytes = deB64(b64.trim())
  if (codec === 'xz') return new Uint8Array(await unxz(bytes))
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

/** La carpeta que el build metió en el HTML; null si no hay (build normal). Escribible en memoria: se pierde al recargar. */
export async function carpetaEmbebida(): Promise<Carpeta | null> {
  const el = typeof document !== 'undefined' ? document.getElementById('ce-carpeta') : null
  if (!el?.textContent) return null
  const { cabecera, archivos } = abrirPaquete(await descomprimir(el.textContent, el.dataset.codec))
  const c = carpetaEnMemoria(archivos)
  // listar da las fechas reales de los archivos (para el sello de versión de los datos); `fecha` sigue con el reloj de
  // la memoria, que es el que detecta cambios al guardar el proyecto
  const fechas = new Map(cabecera.archivos.filter((a) => a.fecha !== undefined).map((a) => [a.nombre, a.fecha!]))
  return {
    ...c,
    async listar() {
      return (await c.listar()).map((a) => ({ ...a, fecha: fechas.get(a.nombre) ?? a.fecha }))
    },
    nombre: cabecera.nombre,
    modeloLeido: (nombre) => cabecera.modelos[nombre] ?? null,
  }
}

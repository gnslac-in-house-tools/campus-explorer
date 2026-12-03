// Lo que el build de SharePoint mete dentro del propio HTML (vite.config.ts → unArchivo): los datos horneados y el
// WebAssembly de los lectores de .3dm (rhino3dm) y .dwg (LibreDWG), cada uno en base64 dentro de un
// <script type="application/octet-stream" id="…" data-codec="gzip|xz">. La vista previa de SharePoint corre el HTML
// en un iframe aislado (sandbox sin allow-same-origin) que no puede hacer fetch: ni a archivos vecinos, ni a un CDN,
// ni a data:/blob:. Y no abre HTML de más de ~5 MB, por eso el WebAssembly va en xz (la mitad que en gzip).

/** Build de SharePoint (`vite build --mode sharepoint`). */
export const SHAREPOINT = import.meta.env?.MODE === 'sharepoint'

const deB64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

/** gzip → bytes, sin fetch (Response sobre un stream sí está permitido). */
export async function gunzip(gz: Uint8Array): Promise<ArrayBuffer> {
  return new Response(new Blob([gz as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** xz → bytes con xzwasm (el navegador no trae xz). */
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

/** El bloque embebido con ese id, descomprimido; null si el HTML no lo trae. */
export async function embebido(id: string): Promise<ArrayBuffer | null> {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null
  const b64 = el?.textContent?.trim()
  if (!el || !b64) return null
  return el.dataset.codec === 'xz' ? unxz(deB64(b64)) : gunzip(deB64(b64))
}

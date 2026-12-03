/// <reference types="vite/client" />
declare module 'libredwg-wasm?url' {
  const url: string
  export default url
}
/** rhino3dm empaquetado (solo en el build de SharePoint; fuera de él es un stub). Ver vite.config.ts. */
declare module 'campus-rhino3dm' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const init: (modulo?: Record<string, unknown>) => Promise<any>
  export default init
}
declare module 'xzwasm'

// Guardado entre recargas, en el navegador de cada quien: la vista (pestaña, modo, color, filtros, planta…) en
// localStorage y los archivos que se cargan a mano (.3dm, .dwg/.dxf, .xlsx) en IndexedDB, para releerlos al abrir.
// Los parámetros de la calculadora ya se guardan en store.ts. Donde no hay almacenamiento (la vista previa de
// SharePoint: iframe aislado sin allow-same-origin) todo esto no hace nada y `hayAlmacen` es false.
import type { Fuente } from '../io/load.ts'

/** ¿El navegador deja guardar? En la vista previa de SharePoint, no. */
export const hayAlmacen: boolean = (() => {
  try {
    const k = 'campus.prueba'
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return typeof indexedDB !== 'undefined'
  } catch {
    return false
  }
})()

// ── vista ─────────────────────────────────────────────────────────────────────────────────────────────────────
const VISTA_KEY = 'campus.vista.v2'

export function vistaGuardada<T extends object>(): Partial<T> {
  if (!hayAlmacen) return {}
  try {
    return (JSON.parse(localStorage.getItem(VISTA_KEY) ?? '{}') as Partial<T>) ?? {}
  } catch {
    return {}
  }
}

let pendiente: ReturnType<typeof setTimeout> | undefined
export function guardarVista(v: object) {
  if (!hayAlmacen) return
  clearTimeout(pendiente)
  pendiente = setTimeout(() => {
    try {
      localStorage.setItem(VISTA_KEY, JSON.stringify(v))
    } catch {
      /* lleno o bloqueado: no pasa nada */
    }
  }, 300)
}

// ── archivos cargados a mano ──────────────────────────────────────────────────────────────────────────────────
export interface ArchivoGuardado {
  nombre: string
  bytes: ArrayBuffer
}

const DB = 'campus'
const STORE = 'archivos'

function abrir(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}

async function tx<T>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await abrir()
  try {
    return await new Promise<T | undefined>((res, rej) => {
      const t = db.transaction(STORE, modo)
      const r = fn(t.objectStore(STORE))
      t.oncomplete = () => res(r ? r.result : undefined)
      t.onerror = () => rej(t.error)
      t.onabort = () => rej(t.error)
    })
  } finally {
    db.close()
  }
}

export async function guardarArchivo(f: Fuente, a: ArchivoGuardado): Promise<void> {
  if (!hayAlmacen) return
  await tx('readwrite', (s) => s.put(a, f)).catch(() => undefined)
}

export async function archivosGuardados(): Promise<Partial<Record<Fuente, ArchivoGuardado>>> {
  if (!hayAlmacen) return {}
  const out: Partial<Record<Fuente, ArchivoGuardado>> = {}
  try {
    for (const f of ['modelo', 'bases', 'colaboradores'] as const) {
      const a = await tx<ArchivoGuardado>('readonly', (s) => s.get(f))
      if (a?.bytes) out[f] = a
    }
  } catch {
    /* sin IndexedDB: como si no hubiera nada */
  }
  return out
}

export async function borrarArchivos(): Promise<void> {
  if (!hayAlmacen) return
  await tx('readwrite', (s) => s.clear()).catch(() => undefined)
}

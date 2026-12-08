// Guardado entre recargas, en el navegador de cada quien: la vista (pestaña, modo, color, filtros, planta…) en
// localStorage y los archivos que se cargan a mano (.3dm, .dwg/.dxf, .xlsx) en IndexedDB, para releerlos al abrir.
// Los parámetros de la calculadora ya se guardan en store.ts. Donde no hay almacenamiento (iframe aislado,
// modo privado) todo esto no hace nada y `hayAlmacen` es false.
import type { Fuente } from '../io/load.ts'

/** ¿El navegador deja guardar? En un iframe aislado o en modo privado, no. */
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
// Versión 2: se agrega el almacén `carpeta` (el handle de la carpeta de datos). `archivos` se conserva tal cual.
const STORE_CARPETA = 'carpeta'

function abrir(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2)
    r.onupgradeneeded = () => {
      const db = r.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      if (!db.objectStoreNames.contains(STORE_CARPETA)) db.createObjectStore(STORE_CARPETA)
    }
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}

async function tx<T>(
  modo: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T> | void,
  store: string = STORE,
): Promise<T | undefined> {
  const db = await abrir()
  try {
    return await new Promise<T | undefined>((res, rej) => {
      const t = db.transaction(store, modo)
      const r = fn(t.objectStore(store))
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

// ── carpeta de datos (File System Access) ────────────────────────────────────────────────────────────────────
// El handle de la carpeta que eligió el usuario se guarda tal cual (IndexedDB sabe clonarlo) para reabrirla
// en la siguiente visita. El permiso hay que volver a pedirlo con un gesto del usuario.
const CLAVE_CARPETA = 'actual'

export async function guardarHandleCarpeta(h: FileSystemDirectoryHandle): Promise<void> {
  if (!hayAlmacen) return
  await tx('readwrite', (s) => s.put(h, CLAVE_CARPETA), STORE_CARPETA).catch(() => undefined)
}

export async function handleCarpetaGuardado(): Promise<FileSystemDirectoryHandle | null> {
  if (!hayAlmacen) return null
  try {
    return (await tx<FileSystemDirectoryHandle>('readonly', (s) => s.get(CLAVE_CARPETA), STORE_CARPETA)) ?? null
  } catch {
    return null
  }
}

export async function olvidarHandleCarpeta(): Promise<void> {
  if (!hayAlmacen) return
  await tx('readwrite', (s) => s.delete(CLAVE_CARPETA), STORE_CARPETA).catch(() => undefined)
}

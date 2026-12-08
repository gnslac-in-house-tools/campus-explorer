// Guardado entre recargas, en el navegador de cada quien: la vista (pestaña, modo, color, filtros, planta…) en
// localStorage y el handle de la carpeta de datos en IndexedDB, para ofrecer «Reabrir». Los datos y los
// parámetros de la calculadora viven en la carpeta (archivo de proyecto), no aquí. Donde no hay almacenamiento
// (iframe aislado, modo privado) todo esto no hace nada y `hayAlmacen` es false.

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

// ── quién usa la app ──────────────────────────────────────────────────────────────────────────────────────────
// El nombre que se escribe al aprobar una liga: se recuerda en este navegador y va en `revision.autor` al guardar.
// Sin almacenamiento, solo dura mientras la pestaña está abierta.
const LLAVE_AUTOR = 'campus.autor'
let autorEnMemoria = ''

export function autorGuardado(): string {
  try {
    return localStorage.getItem(LLAVE_AUTOR) ?? autorEnMemoria
  } catch {
    return autorEnMemoria
  }
}

export function guardarAutor(a: string) {
  autorEnMemoria = a
  try {
    localStorage.setItem(LLAVE_AUTOR, a)
  } catch {
    // sin almacenamiento: se pedirá otra vez
  }
}

// ── IndexedDB ─────────────────────────────────────────────────────────────────────────────────────────────────
const DB = 'campus'
// `archivos` es del flujo viejo (archivos sueltos); ya no se usa, pero se sigue creando para no cambiar la versión.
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

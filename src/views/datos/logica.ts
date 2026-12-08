// Lógica pura de la ventana de datos (sin React): virtualización de la tabla, anchos de columna, filtros tipo
// Excel, reordenar columnas, borrar en cascada y el estado de una liga en el árbol.
import type { FiltroColumna, Liga, Proyecto } from '../../engine/datos/proyecto.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { huella, type Tabla } from '../../engine/datos/tabla.ts'

export const ALTO_FILA = 28
export const MARGEN_FILAS = 10

/** Filas [desde, hasta) que hay que dibujar: las visibles más `margen` arriba y abajo. */
export function rangoVisible(
  scrollTop: number,
  alto: number,
  altoFila: number,
  total: number,
  margen = MARGEN_FILAS,
): { desde: number; hasta: number } {
  const primera = Math.floor(Math.max(0, scrollTop) / altoFila)
  const visibles = Math.ceil(Math.max(0, alto) / altoFila)
  return {
    desde: Math.min(total, Math.max(0, primera - margen)),
    hasta: Math.min(total, primera + visibles + margen),
  }
}

const MIN_ANCHO = 56
const MAX_ANCHO = 320
const PX_POR_CARACTER = 7
const RELLENO = 24

/** Ancho de cada columna por su contenido más largo (encabezado incluido), entre 56 y 320 px. */
export function anchosColumnas(t: Tabla): number[] {
  return t.columnas.map((c, i) => {
    let largo = c.length + 2 // espacio para el botón de filtro
    for (const f of t.filas) {
      const n = f[i]?.length ?? 0
      if (n > largo) largo = n
      if (largo * PX_POR_CARACTER + RELLENO >= MAX_ANCHO) break
    }
    return Math.max(MIN_ANCHO, Math.min(MAX_ANCHO, largo * PX_POR_CARACTER + RELLENO))
  })
}

/**
 * El filtro de una columna a partir de lo marcado en el menú. `opciones`: los valores no vacíos que ofrece el
 * menú; `hayVacias`: si se ofrece «(vacías)». Todo marcado = sin filtro (null). Nada marcado no es un filtro válido.
 */
export function filtroDesdeMarcas(
  opciones: string[],
  hayVacias: boolean,
  marcados: Set<string>,
  vaciasMarcada: boolean,
): FiltroColumna | null {
  const valores = opciones.filter((v) => marcados.has(v))
  if (!valores.length && !vaciasMarcada) throw new Error('Marca al menos un valor')
  if (valores.length === opciones.length && (vaciasMarcada || !hayVacias)) return null
  return { valores, vacias: vaciasMarcada }
}

/** Mueve la columna de la posición `desde` a la posición `hacia`. */
export function moverColumna(columnas: string[], desde: number, hacia: number): string[] {
  const r = [...columnas]
  const [c] = r.splice(desde, 1)
  r.splice(hacia, 0, c)
  return r
}

export type EstadoLiga = 'sin' | 'pendiente' | 'aprobada' | 'desactualizada'

/** Huella de los datos de una liga: la de la tabla de su sub-rama más la del modelo. */
export const huellaDatos = (v: Vista, huellaModelo: string): string => huella(v.tabla) + huellaModelo

/**
 * Estado de la liga de una sub-rama. Desactualizada: la huella guardada al aprobar ya no es la de la tabla actual
 * de la sub-rama más el modelo. Sin vista (el Excel no se pudo leer) o sin huella del modelo (todavía no se lee)
 * no se puede comparar: no se marca como desactualizada.
 */
export function estadoLiga(l: Liga | undefined, vistaActual: Vista | null, huellaModelo: string | null): EstadoLiga {
  if (!l) return 'sin'
  if (!l.aprobada) return 'pendiente'
  if (vistaActual && huellaModelo !== null && l.aprobada.huellaDatos !== huellaDatos(vistaActual, huellaModelo)) return 'desactualizada'
  return 'aprobada'
}

export type NodoArbol = { tipo: 'madre' | 'rama' | 'subrama'; id: string }

/** Ids de lo que cuelga de un nodo (él incluido en su nivel). */
function alcance(p: Proyecto, n: NodoArbol) {
  const madres = new Set(n.tipo === 'madre' ? [n.id] : [])
  const ramas = new Set(n.tipo === 'rama' ? [n.id] : p.ramas.filter((r) => madres.has(r.madre)).map((r) => r.id))
  const subramas = new Set(n.tipo === 'subrama' ? [n.id] : p.subramas.filter((s) => ramas.has(s.rama)).map((s) => s.id))
  const ligas = new Set(p.ligas.filter((l) => subramas.has(l.subrama)).map((l) => l.id))
  return { madres, ramas, subramas, ligas }
}

/** Cuántas ramas, sub-ramas y ligas se van con el nodo (sin contarlo a él). */
export function dependientes(p: Proyecto, n: NodoArbol): { ramas: number; subramas: number; ligas: number } {
  const a = alcance(p, n)
  return {
    ramas: n.tipo === 'madre' ? a.ramas.size : 0,
    subramas: n.tipo === 'subrama' ? 0 : a.subramas.size,
    ligas: a.ligas.size,
  }
}

/** Quita el nodo y todo lo que cuelga de él. */
export function borrarNodo(p: Proyecto, n: NodoArbol): Proyecto {
  const a = alcance(p, n)
  return {
    ...p,
    madres: p.madres.filter((x) => !a.madres.has(x.id)),
    ramas: p.ramas.filter((x) => !a.ramas.has(x.id)),
    subramas: p.subramas.filter((x) => !a.subramas.has(x.id)),
    ligas: p.ligas.filter((x) => !a.ligas.has(x.id)),
  }
}

/** `base`, o `base 2`, `base 3`… el primero que no esté usado. */
export function nombreNuevo(usados: string[], base: string): string {
  const u = new Set(usados)
  if (!u.has(base)) return base
  let k = 2
  while (u.has(`${base} ${k}`)) k++
  return `${base} ${k}`
}

// La huella de una tabla grande cuesta: se calcula una vez por objeto Tabla.
const huellas = new WeakMap<Tabla, string>()
export function huellaDe(t: Tabla): string {
  let h = huellas.get(t)
  if (h === undefined) {
    h = huella(t)
    huellas.set(t, h)
  }
  return h
}

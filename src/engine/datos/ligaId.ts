// Liga por ID (características 1:1): une una vista filtrada del Excel con los espacios del modelo, detecta
// conflictos con los valores previos del modelo y entre filas del mismo ID. Motor puro.
import { normalizar } from './normalizar.ts'
import type { Decision, Liga, Rol } from './proyecto.ts'
import type { Vista } from './recetas.ts'

export const CAMPO_DE_ROL: Record<Rol, string> = {
  nombre: 'Nombre', categoria: 'Categoría', asientos: 'Número de asientos', vicerrectoria: 'Vicerrectoría',
  direccion: 'Dirección', cdDirectivo: 'CD Directivo', reservable: 'Reservable', validacion: 'Validación',
  edificio: 'Edificio', nivel: 'Nivel', id: 'ID', numEspacio: 'Num. espacio', tipoUso: 'Tipo de uso', perfil: 'Perfil',
}

/**
 * Los campos que la capa «Espacios» nunca escribe: el ID es la llave de la liga y Edificio y Nivel ubican cada espacio
 * (colores, orden de niveles, plantas) y son la llave con que la capa «Empleados» cuenta personas. Se corrigen en el .3dm.
 */
export const CAMPOS_DEL_MODELO: readonly string[] = ['Edificio', 'Nivel', 'ID']
export const esCampoDelModelo = (campo: string): boolean => CAMPOS_DEL_MODELO.includes(campo)

/** Un espacio del modelo: `anterior` es su User Text previo (sin 'ID'). */
export interface EspacioLiga { guid: string; id: string; anterior: Record<string, string> }
/** `n`: cuántas filas traen el valor (0 en las de origen «anterior», que vienen del modelo y no de filas). */
export interface OpcionConflicto { valor: string; n: number; origen: 'tabla' | 'anterior' }
export interface Conflicto { id: string; campo: string; opciones: OpcionConflicto[] }

export interface ResultadoId {
  /** guid → campo → valor (campos ya renombrados por rol) */
  asignados: Record<string, Record<string, string>>
  /** guids sin fila */
  sinFila: string[]
  /** filas cuyo ID no está en el modelo */
  sinGeometria: { llave: string; id: string }[]
  /** IDs con 2+ geometrías */
  duplicadosModelo: string[]
  /** sin decisión todavía */
  conflictos: Conflicto[]
}

export type Criterio = 'masFrecuente' | 'anterior' | 'nuevo'

const SEP = '\u0000'
const comparar = (a: string, b: string): number => a.localeCompare(b, 'es')

export function ligarPorId(v: Vista, liga: Liga, espacios: EspacioLiga[]): ResultadoId {
  const columnas = v.tabla.columnas
  const colId = liga.roles.id ?? liga.llaves[0]?.columna
  const iId = colId === undefined ? -1 : columnas.indexOf(colId)
  if (iId < 0) throw new Error('La liga no tiene columna de ID')
  const normalizacion = liga.llaves[0]?.normalizacion ?? {}

  // Nombre del campo por columna: renombrado si la columna es el valor de algún rol. Edificio, Nivel e ID no entran.
  const campoDeColumna = new Map<string, string>()
  for (const [rol, col] of Object.entries(liga.roles) as [Rol, string][]) campoDeColumna.set(col, CAMPO_DE_ROL[rol])
  const campos = columnas
    .map((col, i) => ({ i, campo: campoDeColumna.get(col) ?? col }))
    .filter(({ i, campo }) => i !== iId && !esCampoDelModelo(campo))

  // Filas por ID normalizado (las de ID vacío no entran).
  const grupos = new Map<string, number[]>()
  v.tabla.filas.forEach((fila, k) => {
    const id = normalizar(fila[iId] ?? '', normalizacion)
    if (id === '') return
    const g = grupos.get(id)
    if (g) g.push(k)
    else grupos.set(id, [k])
  })

  // Geometrías por ID del modelo (recortado); las de ID vacío van a sinFila.
  const geometrias = new Map<string, EspacioLiga[]>()
  const sinFila: string[] = []
  for (const e of espacios) {
    const id = e.id.trim()
    if (id === '' || !grupos.has(id)) {
      sinFila.push(e.guid)
      continue
    }
    const g = geometrias.get(id)
    if (g) g.push(e)
    else geometrias.set(id, [e])
  }
  const idsModelo = new Set(espacios.map((e) => e.id.trim()))

  const sinGeometria: { llave: string; id: string }[] = []
  v.tabla.filas.forEach((fila, k) => {
    const id = normalizar(fila[iId] ?? '', normalizacion)
    if (id !== '' && !idsModelo.has(id)) sinGeometria.push({ llave: v.llaves[k], id })
  })

  const decisiones = new Map<string, string>()
  for (const d of liga.decisiones) decisiones.set(`${d.id}${SEP}${d.campo}`, d.valor)

  const asignados: Record<string, Record<string, string>> = {}
  const conflictos: Conflicto[] = []
  const duplicados = new Set<string>()

  for (const [id, filasIdx] of grupos) {
    const geos = geometrias.get(id)
    if (!geos) continue
    if (geos.length > 1) duplicados.add(id)
    const asignado: Record<string, string> = {}
    for (const { i, campo } of campos) {
      const decidido = decisiones.get(`${id}${SEP}${campo}`)
      if (decidido !== undefined) {
        asignado[campo] = decidido
        continue
      }
      const cuentas = new Map<string, number>()
      for (const k of filasIdx) {
        const valor = (v.tabla.filas[k][i] ?? '').trim()
        if (valor !== '') cuentas.set(valor, (cuentas.get(valor) ?? 0) + 1)
      }
      if (cuentas.size === 0) continue
      // lo anterior se toma por geometría (un ID repetido en el modelo puede traer valores distintos)
      const anteriores = [...new Set(geos.map((g) => g.anterior[campo] ?? '').filter((a) => a !== ''))].sort(comparar)
      if (cuentas.size === 1) {
        const [valor] = cuentas.keys()
        if (anteriores.every((a) => a === valor)) {
          asignado[campo] = valor
          continue
        }
      }
      const opciones: OpcionConflicto[] = [...cuentas]
        .map(([valor, n]) => ({ valor, n, origen: 'tabla' as const }))
        .sort((a, b) => b.n - a.n || comparar(a.valor, b.valor))
      // cada anterior distinta (y que no esté ya en la tabla) es una opción; n = 0 porque no viene de filas
      for (const a of anteriores) if (!cuentas.has(a)) opciones.push({ valor: a, n: 0, origen: 'anterior' })
      conflictos.push({ id, campo, opciones })
    }
    for (const g of geos) asignados[g.guid] = { ...asignado }
  }

  return { asignados, sinFila, sinGeometria, duplicadosModelo: [...duplicados].sort(comparar), conflictos }
}

export function resolverTodos(c: Conflicto[], criterio: Criterio): Decision[] {
  return c.map((x) => {
    const tabla = x.opciones.find((o) => o.origen === 'tabla')
    const elegida = criterio === 'anterior' ? x.opciones.find((o) => o.origen === 'anterior') ?? tabla : tabla
    return { id: x.id, campo: x.campo, valor: (elegida ?? x.opciones[0]).valor }
  })
}

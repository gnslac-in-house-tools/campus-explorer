// Liga de conteo (por propiedades): cuenta las filas de una o más vistas filtradas del Excel por grupo de espacios
// 3D que comparten propiedades (p. ej. Edificio + Nivel). Motor puro.
import { normalizar } from './normalizar.ts'
import type { Liga } from './proyecto.ts'
import type { Vista } from './recetas.ts'

/** Un espacio del modelo con sus atributos efectivos (Edificio y Nivel ya resueltos). */
export interface EspacioConteo { guid: string; id: string; props: Record<string, string> }
export interface FuenteConteo {
  /** id de la sub-rama: es la clave de `porSubrama`, `subramas`, `faltantes` y `traslapes` */
  subrama: string
  nombre: string
  vista: Vista
  liga: Liga
}
export interface NivelConteo {
  /** valores 3dm de las llaves unidos con '|' (p. ej. '6|N3') */
  clave: string
  /** propiedad → valor 3dm */
  valores: Record<string, string>
  total: number
  porSubrama: Record<string, number>
  flotantes: number
  conGranular: number
  /**
   * Ya no se calcula ni se guarda (copiaba valores de las filas al archivo compartido y nadie lo mostraba). Los
   * archivos aprobados antes lo traen: se lee sin problema y se ignora.
   */
  resumen?: Record<string, Record<string, number>>
}
export type MotivoFalta = 'sinValor' | 'nivelSinGeometria' | 'sinNormalizar'
export interface ResultadoConteo {
  /**
   * Las sub-ramas (id) con que se contó, en orden. Sirve para saber si la capa sigue al día cuando se quita o se agrega
   * una fuente. Los archivos aprobados antes no lo traen: ver fuentesDelResultado.
   */
  fuentes?: string[]
  niveles: Record<string, NivelConteo>
  /** por guid de espacio */
  granular: Record<string, { total: number; porSubrama: Record<string, number> }>
  /**
   * Por llave de fila. Si resolvió: `nivel` es el de la primera fuente que la resolvió y `subramas` las fuentes que
   * la resolvieron. Si no resolvió en ninguna: `nivel` es null y `subramas` las fuentes donde falló.
   * `flotante`: contó como flotante en la fuente que la resolvió primero.
   */
  filas: Record<string, { nivel: string | null; espacios: string[]; subramas: string[]; flotante: boolean }>
  /** una entrada por (llave de fila, subrama) que no resuelve */
  faltantes: { llave: string; subrama: string; motivo: MotivoFalta }[]
  /** pares de fuentes con filas resueltas compartidas (`a` va antes en la entrada) */
  traslapes: { a: string; b: string; n: number }[]
}

interface IndiceModelo {
  /** propiedad → valores presentes en el modelo */
  valores: Map<string, Set<string>>
  /** clave de nivel → espacios */
  porClave: Map<string, EspacioConteo[]>
}

const SEP = '|'

/**
 * Los espacios de cada nivel según las llaves de la liga: clave = valores de sus propiedades en el orden de las llaves,
 * unidos con '|' (la misma clave que `ResultadoConteo.niveles`). Un espacio sin valor en alguna llave no entra.
 */
export function espaciosPorNivel(liga: Pick<Liga, 'llaves'>, espacios: EspacioConteo[]): Map<string, EspacioConteo[]> {
  const porClave = new Map<string, EspacioConteo[]>()
  for (const e of espacios) {
    const vs = liga.llaves.map((l) => e.props[l.propiedad] ?? '')
    if (vs.some((v) => v === '')) continue
    const clave = vs.join(SEP)
    const g = porClave.get(clave)
    if (g) g.push(e)
    else porClave.set(clave, [e])
  }
  return porClave
}

function indexar(liga: Liga, espacios: EspacioConteo[]): IndiceModelo {
  const valores = new Map<string, Set<string>>()
  for (const l of liga.llaves) valores.set(l.propiedad, new Set())
  for (const e of espacios) {
    for (const l of liga.llaves) {
      const v = e.props[l.propiedad] ?? ''
      if (v !== '') valores.get(l.propiedad)?.add(v)
    }
  }
  return { valores, porClave: espaciosPorNivel(liga, espacios) }
}

type Resolucion =
  | { ok: true; clave: string; valores: Record<string, string> }
  | { ok: false; motivo: MotivoFalta }

/** Orden de motivos: sinValor, luego sinNormalizar, luego nivelSinGeometria (el primero que aplica gana). */
function resolverNivel(celda: (columna: string) => string, liga: Liga, idx: IndiceModelo): Resolucion {
  const vs = liga.llaves.map((l) => normalizar(celda(l.columna), l.normalizacion))
  if (vs.some((v) => v === '')) return { ok: false, motivo: 'sinValor' }
  if (liga.llaves.some((l, i) => !idx.valores.get(l.propiedad)?.has(vs[i]))) return { ok: false, motivo: 'sinNormalizar' }
  const clave = vs.join(SEP)
  if (!idx.porClave.has(clave)) return { ok: false, motivo: 'nivelSinGeometria' }
  return { ok: true, clave, valores: Object.fromEntries(liga.llaves.map((l, i) => [l.propiedad, vs[i]])) }
}

interface FilaInterna { clave: string; guids: string[]; flotante: boolean; subramas: number[]; fallidas: number[] }

const sumar = (m: Record<string, number>, k: string): void => { m[k] = (m[k] ?? 0) + 1 }

export function ligarPorPropiedades(fuentes: FuenteConteo[], espacios: EspacioConteo[]): ResultadoConteo {
  const niveles: Record<string, NivelConteo> = {}
  const granular: ResultadoConteo['granular'] = {}
  const faltantes: ResultadoConteo['faltantes'] = []
  const internas = new Map<string, FilaInterna>()
  const orden: string[] = []

  fuentes.forEach((f, iFuente) => {
    const liga = f.liga
    const idx = indexar(liga, espacios)
    const columnas = f.vista.tabla.columnas
    const visto = new Set<string>()

    f.vista.tabla.filas.forEach((fila, i) => {
      const llave = f.vista.llaves[i]
      if (visto.has(llave)) return
      visto.add(llave)
      const celda = (col: string): string => {
        const j = columnas.indexOf(col)
        return j < 0 ? '' : (fila[j] ?? '').trim()
      }

      let interna = internas.get(llave)
      if (!interna) {
        interna = { clave: '', guids: [], flotante: false, subramas: [], fallidas: [] }
        internas.set(llave, interna)
        orden.push(llave)
      }
      const res = resolverNivel(celda, liga, idx)
      if (!res.ok) {
        interna.fallidas.push(iFuente)
        faltantes.push({ llave, subrama: f.subrama, motivo: res.motivo })
        return
      }

      const primera = interna.subramas.length === 0
      interna.subramas.push(iFuente)
      if (primera) {
        // Gana la primera fuente (en el orden de entrada) que resuelve la fila: ella fija nivel, flotante y espacios.
        const delNivel = idx.porClave.get(res.clave) ?? []
        const flotante = liga.roles.tipoUso !== undefined && liga.valorFlotante !== null
          && celda(liga.roles.tipoUso) === liga.valorFlotante
        let guids: string[] = []
        if (!flotante) {
          const manual = liga.multiEspacio[llave]
          if (manual) guids = [...manual]
          else if (liga.llaveGranular) {
            const g = liga.llaveGranular
            const v = normalizar(celda(g.columna), g.normalizacion)
            if (v !== '') {
              guids = delNivel
                .filter((e) => (g.propiedad === 'ID' ? e.id : (e.props[g.propiedad] ?? '')) === v)
                .map((e) => e.guid)
            }
          }
        }
        interna.clave = res.clave
        interna.flotante = flotante
        interna.guids = guids
        niveles[res.clave] ??= {
          clave: res.clave, valores: res.valores, total: 0, porSubrama: {}, flotantes: 0, conGranular: 0,
        }
        const n = niveles[res.clave]
        n.total++
        if (flotante) n.flotantes++
        if (guids.length > 0) n.conGranular++
        for (const guid of guids) {
          granular[guid] ??= { total: 0, porSubrama: {} }
          granular[guid].total++
        }
      }

      // Cada fuente que resuelve la fila la cuenta en su `porSubrama`, en el nivel ganador.
      const n = niveles[interna.clave]
      sumar(n.porSubrama, f.subrama)
      for (const guid of interna.guids) sumar(granular[guid].porSubrama, f.subrama)
    })
  })

  const filas: ResultadoConteo['filas'] = {}
  const compartidas = new Map<string, number>()
  for (const llave of orden) {
    const it = internas.get(llave)!
    const resuelta = it.subramas.length > 0
    filas[llave] = {
      nivel: resuelta ? it.clave : null,
      espacios: it.guids,
      subramas: (resuelta ? it.subramas : it.fallidas).map((k) => fuentes[k].subrama),
      flotante: it.flotante,
    }
    for (let x = 0; x < it.subramas.length; x++) {
      for (let y = x + 1; y < it.subramas.length; y++) {
        const par = `${it.subramas[x]}${SEP}${it.subramas[y]}`
        compartidas.set(par, (compartidas.get(par) ?? 0) + 1)
      }
    }
  }
  const traslapes: ResultadoConteo['traslapes'] = []
  for (let a = 0; a < fuentes.length; a++) {
    for (let b = a + 1; b < fuentes.length; b++) {
      const n = compartidas.get(`${a}${SEP}${b}`) ?? 0
      if (n > 0) traslapes.push({ a: fuentes[a].subrama, b: fuentes[b].subrama, n })
    }
  }

  return { fuentes: fuentes.map((f) => f.subrama), niveles, granular, filas, faltantes, traslapes }
}

/**
 * Las sub-ramas con que se contó un resultado. Los archivos aprobados antes de guardar `fuentes` no lo traen: se
 * deducen de las filas, las faltantes y los conteos por nivel (una fuente sin ninguna fila no se puede deducir).
 */
export function fuentesDelResultado(r: ResultadoConteo): string[] {
  if (r.fuentes) return r.fuentes
  const s = new Set<string>()
  for (const f of Object.values(r.filas)) for (const x of f.subramas) s.add(x)
  for (const f of r.faltantes) s.add(f.subrama)
  for (const n of Object.values(r.niveles)) for (const x of Object.keys(n.porSubrama)) s.add(x)
  return [...s]
}

/**
 * Los niveles (clave) del resultado cuyas propiedades ya no tiene ningún espacio del modelo: p. ej. un .3dm nuevo
 * que cambió el Edificio o el Nivel de sus espacios. Sus personas ya no se pueden ubicar en el tablero.
 */
export function nivelesSinGeometria(r: ResultadoConteo, espacios: EspacioConteo[]): string[] {
  // las combinaciones presentes en el modelo, por juego de propiedades (cada nivel trae las suyas)
  const presentes = new Map<string, Set<string>>()
  const out: string[] = []
  for (const n of Object.values(r.niveles)) {
    const props = Object.keys(n.valores).sort()
    const firma = props.join(SEP)
    let hay = presentes.get(firma)
    if (!hay) {
      hay = new Set(espacios.map((e) => props.map((k) => e.props[k] ?? '').join(SEP)))
      presentes.set(firma, hay)
    }
    if (!hay.has(props.map((k) => n.valores[k]).join(SEP))) out.push(n.clave)
  }
  return out.sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
}

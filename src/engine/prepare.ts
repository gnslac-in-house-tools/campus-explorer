// Aplica los parámetros de la calculadora a los datos crudos: correcciones, regla de salas, validación,
// puestos, capacidad, tipología, niveles y el cruce de personas con espacios. Puro: Dataset + Params → Prepared.
import { NIVELES, ETIQUETA_NIVEL, ORDEN_NIVELES, type Correccion, type Params } from './params.ts'
import { pointInPolygon, polygonArea, trisCentroid } from './geometry.ts'
import type { Building, Dataset, Person, RawSpace, Space } from './types.ts'

export interface Prepared {
  spaces: Space[]
  people: Person[]
  buildings: Building[]
  /** Personas ligadas por GUID y por ID (cuando el GUID de la base ya no existe en el modelo). */
  ligas: { guid: number; id: number; sinEspacio: number }
}

const ESPECIAL = new Set(['Por validar', 'No aplica', 'Compartido', ''])
const CAMPOS_VALIDABLES = ['Nombre', 'Categoría', 'Número de asientos', 'Vicerrectoría', 'Dirección', 'CD Directivo', 'Reservable'] as const

export const tokens = (v: string): string[] => (!v ? [] : ESPECIAL.has(v) ? [v] : v.split(',').map((x) => x.trim()).filter(Boolean))
export const esEquipo = (t: string) => !ESPECIAL.has(t)

export const asientosNum = (s: string): number | null => (/^\s*\d+\s*$/.test(s) ? parseInt(s, 10) : null)

/** Nombre de edificio de un espacio: User Text «Edificio», o la capa padre («E5::N2» → «5»). */
export function edificioDe(r: RawSpace): string {
  const ut = (r.attrs['Edificio'] ?? '').trim()
  return ut || (r.layer.split('::')[0] ?? '').replace(/^E(\d+)$/, '$1')
}

export function nivelDe(r: RawSpace): string {
  return (r.attrs['Nivel'] ?? '').trim() || (r.layer.split('::')[1] ?? '')
}

export function nivelOrden(edif: string, nivel: string): [number, string] {
  const tabla = NIVELES[edif]
  if (tabla) {
    const i = tabla.findIndex(([k]) => k === nivel)
    return i < 0 ? [99, nivel] : [i, tabla[i][1]]
  }
  // genérico: el orden global de códigos (NC, NB, NSO, NA, N1…N8) con sus etiquetas; luego N<número>; si no, al final
  const i = ORDEN_NIVELES.indexOf(nivel)
  if (i >= 0) return [i, ETIQUETA_NIVEL[nivel] ?? nivel]
  const m = /^N(\d+)$/.exec(nivel)
  return [m ? Math.min(98, ORDEN_NIVELES.length + parseInt(m[1], 10)) : 99, nivel]
}

/** Puestos de un espacio según la regla de su Nombre. */
export function puestosDe(nombre: string, asientosTxt: string, p: Params): { n: number; porValidar: boolean } {
  const regla = p.reglaPuesto[nombre] ?? 'cero'
  if (regla === 'cero') return { n: 0, porValidar: false }
  if (regla === 'uno') return { n: 1, porValidar: false }
  if (asientosTxt === 'Por validar') return { n: 0, porValidar: true }
  const v = asientosNum(asientosTxt)
  if (regla === 'asientosMin1') return { n: v == null ? 1 : Math.max(1, v), porValidar: false }
  return { n: v ?? 0, porValidar: false }
}

export function prepare(d: Dataset, p: Params): Prepared {
  const catExcl = new Set(p.catExcluidas)
  const zonas = new Set(p.zonasContenedoras)
  const correcciones = new Map<string, Correccion>(p.correcciones.filter((c) => c.activa).map((c) => [c.id, c]))
  const llenarNombres = new Set(p.salasLlenarNombres)
  const capNombres = new Set(p.capacidadNombres)

  // atributos por espacio y conteo de IDs repetidos
  const base = d.spaces.map((r) => {
    const a = { ...r.attrs }
    a['Edificio'] = edificioDe(r)
    a['Nivel'] = nivelDe(r)
    if (a['Número de puestos'] != null && a['Número de asientos'] == null) a['Número de asientos'] = a['Número de puestos']
    if (!a['Validación']) a['Validación'] = 'Completo'
    return { r, a }
  })
  const idCount = new Map<string, number>()
  for (const { a } of base) idCount.set(a['ID'] ?? '', (idCount.get(a['ID'] ?? '') ?? 0) + 1)

  // regla de salas: las unidades de cada edificio y nivel (sin contar las salas), por frecuencia
  const unidades = new Map<string, { vr: Map<string, number>; dir: Map<string, number> }>()
  if (p.salasLlenar) {
    for (const { a } of base) {
      if (llenarNombres.has(a['Nombre'] ?? '')) continue
      const k = `${a['Edificio']}|${a['Nivel']}`
      if (!unidades.has(k)) unidades.set(k, { vr: new Map(), dir: new Map() })
      const u = unidades.get(k)!
      for (const t of tokens(a['Vicerrectoría'] ?? '').filter(esEquipo)) u.vr.set(t, (u.vr.get(t) ?? 0) + 1)
      for (const t of tokens(a['Dirección'] ?? '').filter(esEquipo)) u.dir.set(t, (u.dir.get(t) ?? 0) + 1)
    }
  }
  const lista = (m: Map<string, number>) => [...m.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([t]) => t).join(', ')

  const spaces: Space[] = base.map(({ r, a }, i) => {
    const orig = { ...a }
    const notas: string[] = []
    const cambiados = new Set<string>()
    const aplicar = (campos: Record<string, string | undefined>, nota: string) => {
      const c: string[] = []
      for (const [k, v] of Object.entries(campos)) {
        if (v == null || a[k] === v) continue
        c.push(`${k}: ${a[k] ?? '—'} → ${v}`)
        a[k] = v
        cambiados.add(k)
      }
      if (c.length) notas.push(`${nota} (${c.join('; ')})`)
    }
    const corr = correcciones.get(a['ID'] ?? '')
    if (corr) aplicar(corr.campos, `Corrección: ${corr.nota}`)
    if (p.salasLlenar && llenarNombres.has(a['Nombre'] ?? '')) {
      const u = unidades.get(`${a['Edificio']}|${a['Nivel']}`)
      const fill: Record<string, string> = {}
      if (u && a['Vicerrectoría'] === 'Por validar' && u.vr.size) fill['Vicerrectoría'] = lista(u.vr)
      if (u && a['Dirección'] === 'Por validar' && u.dir.size) fill['Dirección'] = lista(u.dir)
      aplicar(fill, 'Regla de salas: unidades del mismo edificio y nivel')
    }

    const id = a['ID'] ?? ''
    const edificio = a['Edificio']
    const nivel = a['Nivel']
    const nombre = a['Nombre'] ?? ''
    const categoria = a['Categoría'] ?? ''
    const asientosTxt = String(a['Número de asientos'] ?? '').trim()
    const asientos = asientosNum(asientosTxt)
    const zona = zonas.has(id)
    if (zona) notas.push('Zona contenedora: sus asientos y su área no suman a totales')

    // validación efectiva y motivos (misma lógica que prep_campus.py)
    const camposPV = CAMPOS_VALIDABLES.filter((c) => (orig[c] ?? '') === 'Por validar' && !cambiados.has(c))
    const camposOrig = CAMPOS_VALIDABLES.filter((c) => (orig[c] ?? '') === 'Por validar')
    const reglas: string[] = []
    if (nombre === 'Oficina individual' && asientos != null && asientos > 4) reglas.push('Oficina individual con más de 4 asientos')
    if (nombre === 'Oficina doble' && asientos === 1) reglas.push('Oficina doble con 1 asiento')
    if (nombre === 'Sala de juntas' && asientos != null && asientos < 3) reglas.push('Sala de juntas con menos de 3 asientos')
    if (['Almacén', 'Lockers', 'Cocineta'].includes(nombre) && asientos != null) reglas.push(`${nombre} con asientos`)
    if ((idCount.get(id) ?? 0) > 1) reglas.push('ID repetido en dos objetos')
    const resuelto = cambiados.size > 0 && camposOrig.length > 0 && camposPV.length === 0 && reglas.length === 0
    const pv = (orig['Validación'] === 'Por validar' && !resuelto) || camposPV.length > 0
    let motivos = camposPV.map((c) => `Campo por validar: ${c}`)
    if (pv) {
      motivos = [...motivos, ...reglas]
      if (!motivos.length) motivos = ['Revisión manual']
    } else motivos = []
    if (resuelto && orig['Validación'] === 'Por validar') notas.push(`Pasa a Completo: la corrección resolvió ${camposOrig.join(', ')}`)

    const [ord, etiqueta] = nivelOrden(edificio, nivel)
    const cuentaArea = !zona && !catExcl.has(categoria) && !r.sinGeometria
    const pu = zona || catExcl.has(categoria) ? { n: 0, porValidar: false } : puestosDe(nombre, asientosTxt, p)
    let capacidad: number | null = null
    if (!zona && !catExcl.has(categoria)) {
      if (nombre === 'Lactancia') capacidad = 1
      else if (capNombres.has(nombre)) capacidad = asientos
    }
    const vicerrectoria = a['Vicerrectoría'] ?? ''
    const direccion = a['Dirección'] ?? ''
    return {
      i,
      guid: r.guid,
      id,
      edificio,
      nivel,
      nivelOrden: ord,
      nivelEtiqueta: etiqueta,
      nombre,
      categoria,
      asientosTxt,
      asientos,
      vicerrectoria,
      direccion,
      vrT: tokens(vicerrectoria),
      dirT: tokens(direccion),
      cdDirectivo: a['CD Directivo'] ?? '',
      reservable: a['Reservable'] ?? '',
      validacion: pv ? 'Por validar' : 'Completo',
      motivos,
      notas,
      tipologia: corr?.tipologia ?? p.tipologia[edificio] ?? 'Sin tipología',
      zona,
      cuentaArea,
      area: r.area,
      areaCaras: r.areaCaras,
      z0: r.z0,
      h: r.h,
      rank: 0,
      puestos: pu.n,
      puestosPorValidar: pu.porValidar,
      capacidad,
      tris: r.tris,
      edges: r.edges,
      nCuarto: 0,
      nAM: 0,
      gente: [],
      texto: `${id} ${nombre} ${direccion} ${vicerrectoria}`.toLowerCase(),
    }
  })

  // rango del nivel dentro de su edificio
  const ords = new Map<string, number[]>()
  for (const s of spaces) {
    const l = ords.get(s.edificio) ?? []
    if (!l.includes(s.nivelOrden)) l.push(s.nivelOrden)
    ords.set(s.edificio, l)
  }
  for (const l of ords.values()) l.sort((x, y) => x - y)
  for (const s of spaces) s.rank = ords.get(s.edificio)!.indexOf(s.nivelOrden)

  // personas → espacios: por GUID; si no existe y ligarPorId, por ID de espacio (y edificio si el ID se repite)
  const byGuid = new Map(spaces.map((s) => [s.guid, s]))
  const byId = new Map<string, Space[]>()
  for (const s of spaces) byId.set(s.id, [...(byId.get(s.id) ?? []), s])
  const alcance = new Set(p.alcanceIncluido)
  const ligas = { guid: 0, id: 0, sinEspacio: 0 }
  const people: Person[] = d.people.map((r) => {
    let sp: Space | null = null
    let liga: Person['liga'] = null
    if (r.guid && byGuid.has(r.guid)) {
      sp = byGuid.get(r.guid)!
      liga = 'guid'
    } else if (p.ligarPorId && r.idEspacio) {
      let c = byId.get(r.idEspacio) ?? []
      if (c.length > 1) c = c.filter((s) => s.edificio === r.edificio)
      // ID repetido (p. ej. una pieza sin cara inferior): el que tiene huella; si siguen varios, el de mayor área
      if (c.length > 1) c = c.filter((s) => s.area > 0).sort((x, y) => y.area - x.area).slice(0, 1)
      if (c.length === 1) {
        sp = c[0]
        liga = 'id'
      }
    }
    const enAlcance = alcance.has(r.alcance)
    if (enAlcance) {
      if (liga === 'guid') ligas.guid++
      else if (liga === 'id') ligas.id++
      else ligas.sinEspacio++
    }
    return { ...r, sp, liga, enAlcance, errorUbicacion: r.observacion.startsWith('Error de ubicación') }
  })
  for (const per of people) if (per.enAlcance && per.sp) per.sp.gente.push(per)
  for (const s of spaces) {
    const cu = s.gente.filter((x) => !x.errorUbicacion)
    s.nCuarto = cu.length
    s.nAM = cu.filter((x) => x.confianza === 'Alta' || x.confianza === 'Media').length
  }

  return { spaces, people, buildings: buildingsOf(d, spaces), ligas }
}

/**
 * Edificios a partir de las bases (DWG/DXF): cada polilínea cerrada toma el nombre del edificio de la mayoría de los
 * espacios cuyo centroide cae dentro, y crece hacia arriba hasta el tope más alto de esos espacios. Si hay espacios
 * por debajo de la base (sótanos), la envolvente baja hasta ellos.
 */
export function buildingsOf(d: Dataset, spaces: Space[]): Building[] {
  const outs = d.outlines.map((o) => ({ o, a: Math.abs(polygonArea(o.pts)), sp: [] as Space[] }))
  // un contorno que encierra a otros dos o más es el predio, no un edificio: se dibuja plano y no recibe espacios
  const esPredio = (x: (typeof outs)[number]) =>
    outs.filter((y) => y !== x && y.a < x.a && y.o.pts.length && pointInPolygon(y.o.pts[0], y.o.pts[1], x.o.pts)).length >= 2
  // el contorno más chico que contiene el centroide (por si hay contornos anidados)
  const porArea = outs.filter((x) => !esPredio(x)).sort((x, y) => x.a - y.a)
  const sinContorno = new Map<string, Space[]>()
  for (const s of spaces) {
    if (!s.tris.length) continue
    const [cx, cy] = trisCentroid(s.tris)
    const hit = porArea.find((x) => pointInPolygon(cx, cy, x.o.pts))
    if (hit) hit.sp.push(s)
    else sinContorno.set(s.edificio, [...(sinContorno.get(s.edificio) ?? []), s])
  }
  const rango = (sp: Space[], z: number) => {
    let z0 = z
    let z1 = z
    for (const s of sp) {
      z0 = Math.min(z0, s.z0)
      z1 = Math.max(z1, s.z0 + s.h)
    }
    return [z0, z1] as const
  }
  // un contorno puede abarcar varios edificios unidos (5 y 6): se nombra con todos los que tengan ≥ 10 % de sus espacios
  const moda = (sp: Space[]) => {
    const c = new Map<string, number>()
    for (const s of sp) c.set(s.edificio, (c.get(s.edificio) ?? 0) + 1)
    return [...c.entries()]
      .filter(([, n]) => n >= 0.1 * sp.length)
      .sort((x, y) => x[0].localeCompare(y[0], 'es', { numeric: true }))
      .map(([e]) => e)
      .join(' · ')
  }
  const out: Building[] = outs.map(({ o, sp }) => {
    const [z0, z1] = rango(sp, o.z)
    return { nombre: moda(sp), outline: o, z0, z1, espacios: sp.length }
  })
  for (const [nombre, sp] of sinContorno) {
    if (out.some((b) => b.nombre === nombre)) continue
    const [z0, z1] = rango(sp, sp[0]?.z0 ?? 0)
    out.push({ nombre, outline: null, z0, z1, espacios: sp.length })
  }
  return out
}

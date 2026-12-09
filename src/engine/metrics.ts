// KPIs con su fórmula a la vista. Todo se calcula sobre los espacios visibles (filtros) y los parámetros.
import { fmt, pct, ratio } from './format.ts'
import { esEquipo, nivelDePersona } from './prepare.ts'
import type { Params } from './params.ts'
import type { Person, Space } from './types.ts'
import { densidadUtil, type AreaUtilLigada, type DensidadUtil } from './areaUtil.ts'

export type Estado = 'good' | 'warn' | 'crit'

export interface Kpi {
  id: string
  label: string
  value: number | null
  display: string
  unit: string
  /** Línea corta bajo la cifra. */
  sub: string
  /** Fórmula en palabras. */
  formula: string
  /** La misma fórmula con los valores de la vista. */
  sustitucion: string
  estado?: Estado
  estadoTexto?: string
  /** Desglose que se muestra en lugar de una sola cifra (p. ej. salas pequeñas, medianas y grandes). */
  partes?: ParteKpi[]
}

export interface ParteKpi {
  /** «pequeñas»; `corta` para la fila compacta («peq.»). */
  etiqueta: string
  corta: string
  valor: number
}

/** Conteo de salas por tamaño y de booths por asientos (ver tamanoSalas, salas y booths en Params). */
export interface ConteoSalas {
  pequenas: number
  medianas: number
  grandes: number
  /** Salas sin número de asientos (Por validar u otro texto): no entran a ningún tamaño. */
  salasSinDato: number
  boothsInd: number
  boothsDob: number
  /** Booths con otro número de asientos o sin él. */
  boothsOtros: number
}

/** Salas (por asientos: pequeñas, medianas, grandes) y booths (individuales y dobles) de los espacios visibles. */
export function conteoSalas(vis: Space[], p: Params): ConteoSalas {
  const salas = new Set(p.salas)
  const booths = new Set(p.booths)
  const [chica, mediana] = p.tamanoSalas ?? [4, 8]
  const c: ConteoSalas = { pequenas: 0, medianas: 0, grandes: 0, salasSinDato: 0, boothsInd: 0, boothsDob: 0, boothsOtros: 0 }
  for (const s of vis) {
    if (s.zona || p.catExcluidas.includes(s.categoria)) continue
    if (booths.has(s.nombre)) {
      if (s.asientos === 1) c.boothsInd++
      else if (s.asientos === 2) c.boothsDob++
      else c.boothsOtros++
    } else if (salas.has(s.nombre)) {
      if (s.asientos == null) c.salasSinDato++
      else if (s.asientos <= chica) c.pequenas++
      else if (s.asientos <= mediana) c.medianas++
      else c.grandes++
    }
  }
  return c
}

export interface Agregados {
  area: number
  areaCat: Map<string, number>
  areaWorkspace: number
  areaDensidadTotal: number
  areaVerificada: number
  areaCaras: number
  puestos: number
  puestosVerificados: number
  puestosPorValidar: Space[]
  asientos: number
  capColab: number
  capSalas: number
  capBooths: number
  capTouchdown: number
  capComedor: number
  capPorValidar: number
  personas: Person[]
  pInd: number
  asignados: number
  flotantesUso: number
  compartidos: number
  flotantes: number
  sinPersona: number
  sobrecupos: Space[]
  alertas: Space[]
  espacios: number
  completos: number
  edificios: number
  /** Densidad con área útil (si el modelo trae la capa «Área útil»): ver engine/areaUtil.ts. */
  densUtil: (DensidadUtil & { fuente: string }) | null
  salas: ConteoSalas
}

/** El área útil ligada y todos los espacios del modelo (para saber si un nivel visible está completo). */
export interface EntradaUtil {
  ligada: AreaUtilLigada
  todos: Space[]
}

/** Los niveles («edificio|nivel») con algún espacio visible, cada uno con el primero de sus espacios visibles. */
export function nivelesVisibles(vis: Space[]): Map<string, Space> {
  const m = new Map<string, Space>()
  for (const s of vis) if (!m.has(s.nivelClave)) m.set(s.nivelClave, s)
  return m
}

/**
 * Personas de la vista: una persona cuenta si SU NIVEL («edificio|nivel», ver nivelDePersona) tiene al menos un
 * espacio visible (no su espacio: casi todas se conocen solo por nivel). Con `grupos`, solo las de esos grupos.
 */
export function personasVisibles(vis: Space[], people: Person[], grupos?: Set<string>, niveles = nivelesVisibles(vis)): Person[] {
  return people.filter((x) => niveles.has(nivelDePersona(x)) && (!grupos?.size || grupos.has(x.grupo)))
}

/** Las personas cuyo nivel («edificio|nivel») no tiene ningún espacio en el modelo, por nivel. */
export interface FueraDelModelo {
  total: number
  niveles: { clave: string; edificio: string; nivel: string; n: number }[]
}

/**
 * Personas en niveles que ya no existen en el modelo (p. ej. un .3dm nuevo cambió el Edificio o el Nivel de sus
 * espacios): no entran a ninguna cifra, así que hay que decir cuántas son. Con `grupos`, solo las de esos grupos.
 */
export function personasFueraDelModelo(spaces: Space[], people: Person[], grupos?: Set<string>): FueraDelModelo {
  const existen = new Set(spaces.map((s) => s.nivelClave))
  const por = new Map<string, FueraDelModelo['niveles'][number]>()
  let total = 0
  for (const x of people) {
    if (grupos?.size && !grupos.has(x.grupo)) continue
    const k = nivelDePersona(x)
    if (existen.has(k)) continue
    total++
    const n = por.get(k)
    if (n) n.n++
    else por.set(k, { clave: k, edificio: x.edificio, nivel: x.nivel, n: 1 })
  }
  return { total, niveles: [...por.values()].sort((a, b) => a.clave.localeCompare(b.clave, 'es', { numeric: true })) }
}

/** «N personas en niveles que ya no existen en el modelo». */
export const textoFueraDelModelo = (n: number): string =>
  `${fmt(n)} ${n === 1 ? 'persona en un nivel que ya no existe' : 'personas en niveles que ya no existen'} en el modelo`

/** Etiqueta de las personas sin grupo (su sub-rama no está entre las fuentes). */
export const SIN_GRUPO = 'Sin grupo'

export function agregados(vis: Space[], people: Person[], p: Params, grupos?: Set<string>, util?: EntradaUtil | null): Agregados {
  const ws = new Set(p.catWorkspace)
  const col = new Set(p.catColaboracion)
  const dt = new Set(p.catDensidadTotal)
  const salas = new Set(p.salas)
  const booths = new Set(p.booths)
  const td = new Set(p.touchdown)
  const com = new Set(p.comedores)
  const M = vis.filter((s) => s.cuentaArea)
  const areaCat = new Map<string, number>()
  let area = 0, areaWorkspace = 0, areaDensidadTotal = 0, areaVerificada = 0, areaCaras = 0
  for (const s of M) {
    area += s.area
    areaCaras += s.areaCaras
    areaCat.set(s.categoria, (areaCat.get(s.categoria) ?? 0) + s.area)
    if (ws.has(s.categoria)) areaWorkspace += s.area
    if (dt.has(s.categoria)) areaDensidadTotal += s.area
    if (s.validacion === 'Completo') areaVerificada += s.area
  }
  let puestos = 0, puestosVerificados = 0, asientos = 0
  let capColab = 0, capSalas = 0, capBooths = 0, capTouchdown = 0, capComedor = 0, capPorValidar = 0
  let sinPersona = 0
  for (const s of vis) {
    puestos += s.puestos
    if (s.validacion === 'Completo') puestosVerificados += s.puestos
    if (!s.zona && s.asientos != null && !p.catExcluidas.includes(s.categoria)) asientos += s.asientos
    sinPersona += Math.max(0, s.puestos - s.nCuarto)
    if (!s.cuentaArea) continue
    const c = s.capacidad ?? 0
    if (col.has(s.categoria)) {
      capColab += c
      if (s.capacidad == null && s.asientosTxt === 'Por validar') capPorValidar++
      if (salas.has(s.nombre)) capSalas += c
      if (booths.has(s.nombre)) capBooths += c
      if (td.has(s.nombre)) capTouchdown += c
    }
    if (com.has(s.nombre)) capComedor += c
  }
  const personas = personasVisibles(vis, people, grupos)
  // persona : puesto compara las personas de los niveles visibles con los puestos visibles
  const pInd = personas.length
  return {
    area,
    areaCat,
    areaWorkspace,
    areaDensidadTotal,
    areaVerificada,
    areaCaras,
    puestos,
    puestosVerificados,
    puestosPorValidar: vis.filter((s) => s.puestosPorValidar),
    asientos,
    capColab,
    capSalas,
    capBooths,
    capTouchdown,
    capComedor,
    capPorValidar,
    personas,
    pInd,
    asignados: personas.filter((x) => x.tipoUso === 'Asignado').length,
    flotantesUso: personas.filter((x) => x.tipoUso === 'Flotante').length,
    compartidos: personas.filter((x) => x.tipoUso === 'Compartido').length,
    flotantes: personas.filter((x) => x.flotante).length,
    sinPersona,
    sobrecupos: vis.filter((s) => s.puestos > 0 && s.nCuarto > s.puestos),
    alertas: vis.filter((s) => s.puestosPorValidar && s.nCuarto > 0),
    espacios: vis.length,
    completos: vis.filter((s) => s.validacion === 'Completo').length,
    edificios: new Set(vis.map((s) => s.edificio)).size,
    densUtil: util ? { ...densidadUtil(vis, util.todos, util.ligada.porNivel), fuente: util.ligada.fuente } : null,
    salas: conteoSalas(vis, p),
  }
}

const refs = (r: { nombre: string; valor: number }[], f: (v: number) => string) => r.map((x) => `${x.nombre} ${f(x.valor)}`).join(' · ')

/**
 * Densidad = m² de área útil ÷ puestos (la del cliente). El área útil es por nivel completo: con un filtro que parte un
 * nivel (categoría, equipo, búsqueda, un espacio elegido) no se puede repartir y la cifra queda en «—». Los puestos de
 * niveles sin área útil no entran al divisor y se dicen.
 */
function kpiDensidadUtil(d: DensidadUtil & { fuente: string }, puestosVista: number, p: Params): Kpi {
  const v = !d.parcial && d.puestos ? d.areaUtil / d.puestos : null
  const fuera = d.puestosSinUtil
    ? ` · ${fmt(d.puestosSinUtil)} ${d.puestosSinUtil === 1 ? 'puesto' : 'puestos'} sin área útil fuera`
    : ''
  const sinUtil = d.nivelesSinUtil.length ? ` · niveles con puestos sin área útil: ${d.nivelesSinUtil.map((k) => k.replace('|', ' ')).join(', ')}` : ''
  return {
    id: 'densTotal',
    label: 'Densidad',
    value: v,
    display: v === null ? '—' : fmt(v, 1),
    unit: 'm²/puesto',
    sub: d.parcial
      ? 'área útil por nivel: filtra solo por edificio o nivel'
      : `área útil ÷ puestos${fuera} · ref. ${refs(p.refDensidad, (x) => fmt(x))}`,
    formula: `m² de área útil de los niveles visibles ÷ puestos de esos niveles (área útil: ${d.fuente}, por edificio y nivel)`,
    sustitucion: d.parcial
      ? `El área útil no se reparte dentro de un nivel: la vista tiene niveles incompletos (${fmt(puestosVista)} puestos visibles).`
      : `${fmt(d.areaUtil, 0)} m² ÷ ${fmt(d.puestos)} = ${v === null ? '—' : fmt(v, 2)} m²/puesto${sinUtil}`,
  }
}

/** Estado de persona : puesto (personas por puesto = pInd / puestos). */
export function estadoPpp(pInd: number, puestos: number, p: Params): { estado?: Estado; texto: string } {
  if (!puestos) return { texto: 'sin puestos' }
  const r = pInd / puestos
  if (r > 1 / p.presion) return { estado: 'crit', texto: 'presión' }
  if (r <= 1 / p.holgura) return { estado: 'good', texto: 'holgura' }
  return { estado: 'warn', texto: 'equilibrio' }
}

/** `fueraDelModelo`: personas en niveles que ya no existen en el modelo (ver personasFueraDelModelo). */
export function kpis(a: Agregados, p: Params, fueraDelModelo = 0): Record<string, Kpi> {
  const PU = a.puestos
  const H = a.personas.length
  const ppp = estadoPpp(a.pInd, PU, p)
  const areaSocial = p.catSocial.reduce((t, c) => t + (a.areaCat.get(c) ?? 0), 0)
  const list = (c: string[]) => c.join(' + ')
  const porGrupo = new Map<string, number>()
  for (const x of a.personas) porGrupo.set(x.grupo || SIN_GRUPO, (porGrupo.get(x.grupo || SIN_GRUPO) ?? 0) + 1)
  const grupos = [...porGrupo.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'es'))
  const k: Kpi[] = [
    {
      id: 'm2',
      label: 'm² programados',
      value: a.area,
      display: fmt(a.area),
      unit: 'm²',
      sub: `${fmt(a.espacios)} espacios · área neta`,
      formula: `Σ huella en planta (cara inferior) de los espacios visibles, sin zonas contenedoras (${p.zonasContenedoras.join(', ') || '—'}) ni ${list(p.catExcluidas) || '—'}`,
      sustitucion: `Σ ${fmt(a.espacios)} espacios = ${fmt(a.area, 2)} m²  (si se sumaran todas las caras del sólido: ${fmt(a.areaCaras, 0)} m²)`,
    },
    {
      id: 'puestos',
      label: 'Puestos',
      value: PU,
      display: fmt(PU),
      unit: '',
      sub: `${fmt(a.asientos)} asientos en total${a.puestosPorValidar.length ? ` · ${a.puestosPorValidar.length} por validar` : ''}`,
      formula: 'Σ puestos por espacio según la regla de su Nombre (1 fijo · = asientos · = máx(1, asientos) · 0)',
      sustitucion: `Σ = ${fmt(PU)} puestos · asientos del levantamiento (todos los tipos) = ${fmt(a.asientos)}`,
    },
    {
      id: 'densPuesto',
      label: 'Densidad de puesto',
      value: PU ? a.areaWorkspace / PU : null,
      display: PU ? fmt(a.areaWorkspace / PU, 1) : '—',
      unit: 'm²/puesto',
      sub: `solo workspace · ${list(p.catWorkspace)}`,
      formula: `Área de workspace (${list(p.catWorkspace)}) ÷ puestos`,
      sustitucion: `${fmt(a.areaWorkspace, 0)} m² ÷ ${fmt(PU)} = ${PU ? fmt(a.areaWorkspace / PU, 2) : '—'} m²/puesto`,
    },
    a.densUtil ? kpiDensidadUtil(a.densUtil, PU, p) : {
      id: 'densTotal',
      label: 'Densidad total',
      value: PU ? a.areaDensidadTotal / PU : null,
      display: PU ? fmt(a.areaDensidadTotal / PU, 1) : '—',
      unit: 'm²/puesto',
      sub: `incl. colaboración y social · ref. ${refs(p.refDensidad, (v) => fmt(v))}`,
      formula: `Área de ${list(p.catDensidadTotal)} ÷ puestos`,
      sustitucion: `${fmt(a.areaDensidadTotal, 0)} m² ÷ ${fmt(PU)} = ${PU ? fmt(a.areaDensidadTotal / PU, 2) : '—'} m²/puesto · área programada ÷ puestos = ${PU ? fmt(a.area / PU, 2) : '—'}`,
    },
    {
      id: 'colab',
      label: 'Colaboración',
      value: PU ? a.capColab / PU : null,
      display: ratio(PU, a.capColab),
      unit: '',
      sub: `puesto : asiento colab. · ref. ${refs(p.refColaboracion, (v) => `1 : ${fmt(v, 1)}`)}`,
      formula: `Puestos : asientos de ${list(p.catColaboracion)} (capacidad de ${p.capacidadNombres.length} tipos de espacio), normalizado a 1 puesto`,
      sustitucion: `${fmt(PU)} : ${fmt(a.capColab)} → ${ratio(PU, a.capColab)} · salas ${fmt(a.capSalas)} · booths ${fmt(a.capBooths)} · touchdown ${fmt(a.capTouchdown)}${a.capPorValidar ? ` · ${a.capPorValidar} con capacidad por validar (cuentan 0)` : ''}`,
    },
    {
      id: 'social',
      label: 'Socialización',
      value: a.area ? (100 * areaSocial) / a.area : null,
      display: a.area ? fmt((100 * areaSocial) / a.area, 1) : '—',
      unit: '% del área',
      sub: `${PU ? fmt((100 * a.capComedor) / PU, 0) : '—'} % asientos de comedor por puesto · ref. ${refs(p.refSocial, (v) => `${fmt(v)} %`)}`,
      formula: `Área ${list(p.catSocial)} ÷ área programada; y asientos de ${list(p.comedores)} ÷ puestos`,
      sustitucion: `${fmt(areaSocial, 0)} ÷ ${fmt(a.area, 0)} m² = ${pct(areaSocial, a.area, 1)} · ${fmt(a.capComedor)} ÷ ${fmt(PU)} = ${pct(a.capComedor, PU, 1)}`,
    },
    {
      id: 'personas',
      label: 'Personas',
      value: H,
      display: fmt(H),
      unit: '',
      sub: fueraDelModelo ? textoFueraDelModelo(fueraDelModelo) : 'capa Empleados · por nivel · no es asistencia',
      ...(fueraDelModelo ? { estado: 'warn' as const, estadoTexto: textoFueraDelModelo(fueraDelModelo) } : {}),
      formula: 'Personas de la capa Empleados cuyo edificio y nivel tienen espacios visibles (total del nivel, incluye flotantes)',
      sustitucion: `${fmt(H)} personas${grupos.length ? ` (${grupos.map(([g, n]) => `${fmt(n)} ${g}`).join(' · ')})` : ''} · ${fmt(a.flotantes)} flotantes${fueraDelModelo ? ` · ${textoFueraDelModelo(fueraDelModelo)} (no cuentan)` : ''}`,
    },
    {
      id: 'ppp',
      label: 'Persona : puesto',
      value: PU ? a.pInd / PU : null,
      display: ratio(a.pInd, PU),
      unit: '',
      sub: ppp.texto,
      estado: ppp.estado,
      estadoTexto: ppp.texto,
      formula: `Personas de los niveles visibles (capa Empleados) : puestos visibles, normalizado a 1 persona. Holgura desde 1 : ${fmt(p.holgura, 2)}; presión por debajo de 1 : ${fmt(p.presion, 2)}`,
      sustitucion: `${fmt(a.pInd)} : ${fmt(PU)} → ${ratio(a.pInd, PU)}`,
    },
    {
      id: 'asig',
      label: 'Asignación',
      value: a.asignados + a.flotantesUso ? (100 * a.asignados) / (a.asignados + a.flotantesUso) : null,
      display: a.asignados + a.flotantesUso ? fmt((100 * a.asignados) / (a.asignados + a.flotantesUso)) : '—',
      unit: '% asignados',
      sub: `asignados : flotantes ${ratio(a.asignados, a.flotantesUso)} · ref. ${refs(p.refAsignacion, (v) => `${fmt(v)} %`)}`,
      formula: 'Tipo de uso «Asignado» ÷ (Asignado + Flotante). Compartido y sin dato quedan fuera',
      sustitucion: `${fmt(a.asignados)} ÷ (${fmt(a.asignados)} + ${fmt(a.flotantesUso)}) = ${pct(a.asignados, a.asignados + a.flotantesUso)} · fuera: ${fmt(a.compartidos)} compartidos`,
    },
    {
      id: 'flot',
      label: '% flotantes',
      value: H ? (100 * a.flotantes) / H : null,
      display: H ? fmt((100 * a.flotantes) / H) : '—',
      unit: '%',
      sub: `${fmt(a.flotantes)} personas sin puesto fijo`,
      formula: 'Personas marcadas Flotante ÷ personas',
      sustitucion: `${fmt(a.flotantes)} ÷ ${fmt(H)} = ${pct(a.flotantes, H, 1)}`,
    },
    kpiSalas(a.salas, p),
    kpiBooths(a.salas, p),
    {
      id: 'verificados',
      label: 'Datos verificados',
      value: a.area ? (100 * a.areaVerificada) / a.area : null,
      display: a.area ? fmt((100 * a.areaVerificada) / a.area) : '—',
      unit: '% del área',
      sub: `${pct(a.puestosVerificados, PU)} de puestos · ${fmt(a.completos)}/${fmt(a.espacios)} espacios`,
      formula: 'Área (y puestos) en espacios con Validación Completo ÷ total',
      sustitucion: `${fmt(a.areaVerificada, 0)} ÷ ${fmt(a.area, 0)} m² = ${pct(a.areaVerificada, a.area, 1)} · ${fmt(a.puestosVerificados)} ÷ ${fmt(PU)} puestos`,
    },
  ]
  return Object.fromEntries(k.map((x) => [x.id, x]))
}

function kpiSalas(c: ConteoSalas, p: Params): Kpi {
  const [chica, mediana] = p.tamanoSalas ?? [4, 8]
  const total = c.pequenas + c.medianas + c.grandes
  return {
    id: 'salas',
    label: 'Salas de colaboración',
    value: total,
    display: fmt(total),
    unit: 'salas',
    partes: [
      { etiqueta: 'pequeñas', corta: 'peq.', valor: c.pequenas },
      { etiqueta: 'medianas', corta: 'med.', valor: c.medianas },
      { etiqueta: 'grandes', corta: 'gde.', valor: c.grandes },
    ],
    sub: `pequeñas ≤ ${chica} · medianas ${chica + 1}–${mediana} · grandes ${mediana + 1}+ asientos${c.salasSinDato ? ` · ${c.salasSinDato} sin asientos` : ''}`,
    formula: `Espacios visibles que son sala (${p.salas.join(', ')}), por número de asientos: pequeña hasta ${chica}, mediana de ${chica + 1} a ${mediana}, grande de ${mediana + 1} en adelante`,
    sustitucion: `${fmt(c.pequenas)} pequeñas + ${fmt(c.medianas)} medianas + ${fmt(c.grandes)} grandes = ${fmt(total)} salas${c.salasSinDato ? ` · ${fmt(c.salasSinDato)} con asientos por validar (no entran)` : ''}`,
  }
}

function kpiBooths(c: ConteoSalas, p: Params): Kpi {
  const total = c.boothsInd + c.boothsDob
  return {
    id: 'booths',
    label: 'Booths de enfoque',
    value: total,
    display: fmt(total),
    unit: 'booths',
    partes: [
      { etiqueta: 'individuales', corta: 'ind.', valor: c.boothsInd },
      { etiqueta: 'dobles', corta: 'dob.', valor: c.boothsDob },
    ],
    sub: `individual = 1 asiento · doble = 2${c.boothsOtros ? ` · ${c.boothsOtros} con otro número` : ''}`,
    formula: `Espacios visibles que son booth (${p.booths.join(', ')}), sin importar su categoría: individual con 1 asiento, doble con 2`,
    sustitucion: `${fmt(c.boothsInd)} individuales + ${fmt(c.boothsDob)} dobles = ${fmt(total)} booths${c.boothsOtros ? ` · ${fmt(c.boothsOtros)} con otro número de asientos (no entran)` : ''}`,
  }
}

/** Fila del modelo (espacios, puestos y su dato) */
export const KPIS_PRINCIPALES = ['m2', 'puestos', 'densPuesto', 'densTotal', 'colab', 'social', 'verificados']
/** Fila de colaboradores (personas) */
export const KPIS_SECUNDARIOS = ['personas', 'ppp', 'asig', 'flot', 'salas', 'booths']

/* ---------------- Comparador de equipos (vicerrectoría o dirección) ---------------- */

export type NivelEquipo = 'vicerrectoria' | 'direccion'

export interface FilaEquipo {
  /** nombre del equipo: una vicerrectoría o una dirección */
  equipo: string
  /** vicerrectorías a las que pertenece (para su color y para filtrarla como «vicerrectoría|dirección») */
  padres: string[]
  personas: number
  /** personas por grupo (sub-rama de la capa «Empleados») */
  grupos: Record<string, number>
  flotantes: number
  direcciones: number
  espacios: number
  area: number
  areaWorkspace: number
  puestos: number
  pInd: number
  capColab: number
  edificios: string[]
  compartidos: number
  /** espacios del equipo con algún campo Por validar */
  porValidar: number
}

/**
 * Personas, m² y puestos por equipo (vicerrectoría o dirección). Las personas cuentan en el equipo de su fila de la
 * capa «Empleados» si su nivel tiene espacios visibles; el área
 * y los puestos son los de los espacios marcados con ese equipo. Un espacio de varios cuenta completo en cada uno o
 * repartido en partes iguales, según el parámetro «compartidos». Sin ranking: cada columna se ordena por separado.
 */
export function porEquipo(vis: Space[], people: Person[], p: Params, grupos?: Set<string>, nivel: NivelEquipo = 'vicerrectoria'): FilaEquipo[] {
  const dir = nivel === 'direccion'
  const ws = new Set(p.catWorkspace)
  const col = new Set(p.catColaboracion)
  const T = new Map<string, FilaEquipo & { dirs: Set<string>; eds: Set<string>; vrs: Map<string, number> }>()
  const get = (equipo: string) => {
    let t = T.get(equipo)
    if (!t) {
      t = { equipo, padres: [], personas: 0, grupos: {}, flotantes: 0, direcciones: 0, espacios: 0, area: 0, areaWorkspace: 0, puestos: 0, pInd: 0, capColab: 0, edificios: [], compartidos: 0, porValidar: 0, dirs: new Set(), eds: new Set(), vrs: new Map() }
      T.set(equipo, t)
    }
    return t
  }
  const padre = (t: { vrs: Map<string, number> }, vr: string) => esEquipo(vr) && t.vrs.set(vr, (t.vrs.get(vr) ?? 0) + 1)
  for (const s of vis) {
    const eqs = (dir ? s.dirT : s.vrT).filter(esEquipo)
    if (!eqs.length) continue
    const w = p.compartidos === 'repartido' ? 1 / eqs.length : 1
    for (const eq of eqs) {
      const t = get(eq)
      for (const vr of s.vrT) padre(t, vr)
      t.espacios++
      if (eqs.length > 1) t.compartidos++
      if (s.validacion === 'Por validar') t.porValidar++
      t.puestos += s.puestos * w
      if (s.cuentaArea) {
        t.area += s.area * w
        if (ws.has(s.categoria)) t.areaWorkspace += s.area * w
        if (col.has(s.categoria)) t.capColab += (s.capacidad ?? 0) * w
      }
      t.eds.add(s.edificio)
    }
  }
  const niveles = nivelesVisibles(vis)
  for (const x of personasVisibles(vis, people, grupos, niveles)) {
    const eq = dir ? x.direccion : x.vicerrectoria
    if (!eq || !esEquipo(eq)) continue
    const t = get(eq)
    if (x.vicerrectoria) padre(t, x.vicerrectoria)
    t.personas++
    t.grupos[x.grupo] = (t.grupos[x.grupo] ?? 0) + 1
    if (x.flotante) t.flotantes++
    t.pInd++
    t.eds.add(niveles.get(nivelDePersona(x))!.edificio)
    if (x.direccion) t.dirs.add(x.direccion)
  }
  return [...T.values()]
    .map(({ dirs, eds, vrs, ...t }) => ({
      ...t,
      padres: dir ? [...vrs.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v) : [t.equipo],
      direcciones: dirs.size,
      edificios: [...eds],
    }))
    .sort((a, b) => b.personas - a.personas || b.area - a.area)
}

/* ---------------- Edificio × nivel ---------------- */

export interface Celda {
  area: number
  espacios: number
  puestos: number
  personas: number
  pInd: number
  capColab: number
  flotantes: number
  sobrecupos: number
  /** m² de área útil (null: sin área útil en la carpeta o en ese nivel). */
  util: number | null
  /** Puestos de los niveles con área útil (el divisor de útil/puesto). */
  puestosUtil: number
  /** Algún nivel de la celda está incompleto en la vista: el área útil no se reparte. */
  parcial: boolean
}

export function edificioNivel(vis: Space[], people: Person[], p: Params, grupos?: Set<string>, util?: EntradaUtil | null) {
  const col = new Set(p.catColaboracion)
  const nueva = (): Celda => ({ area: 0, espacios: 0, puestos: 0, personas: 0, pInd: 0, capColab: 0, flotantes: 0, sobrecupos: 0, util: null, puestosUtil: 0, parcial: false })
  const G = new Map<string, Celda>()
  const T = new Map<string, Celda>()
  const niveles = new Map<string, number>()
  const cells = (b: string, n: string) => {
    const k = `${b}|${n}`
    if (!G.has(k)) G.set(k, nueva())
    if (!T.has(b)) T.set(b, nueva())
    return [G.get(k)!, T.get(b)!]
  }
  for (const s of vis) {
    niveles.set(s.nivel, Math.min(niveles.get(s.nivel) ?? 99, s.nivelOrden))
    for (const c of cells(s.edificio, s.nivel)) {
      c.espacios++
      if (s.cuentaArea) c.area += s.area
      c.puestos += s.puestos
      if (s.cuentaArea && col.has(s.categoria)) c.capColab += s.capacidad ?? 0
      if (s.puestos > 0 && s.nCuarto > s.puestos) c.sobrecupos++
    }
  }
  // las personas van a la celda de su nivel (con el edificio y nivel de sus espacios visibles)
  const conEspacios = nivelesVisibles(vis)
  for (const x of personasVisibles(vis, people, grupos, conEspacios)) {
    const s = conEspacios.get(nivelDePersona(x))!
    for (const c of cells(s.edificio, s.nivel)) {
      c.personas++
      if (x.flotante) c.flotantes++
      c.pInd++
    }
  }
  if (util) {
    const enModelo = new Map<string, number>()
    for (const s of util.todos) enModelo.set(s.nivelClave, (enModelo.get(s.nivelClave) ?? 0) + 1)
    for (const [k, c] of G) {
      const t = T.get(k.slice(0, k.lastIndexOf('|')))!
      if (c.espacios < (enModelo.get(k) ?? 0)) c.parcial = t.parcial = true
      const u = util.ligada.porNivel.get(k)
      if (u === undefined) continue
      c.util = u
      c.puestosUtil = c.puestos
      t.util = (t.util ?? 0) + u
      t.puestosUtil += c.puestos
    }
  }
  return { G, T, niveles }
}

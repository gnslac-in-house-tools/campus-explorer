// Stats gráficos con «drill» como en Power BI. Cuatro jerarquías (Categoría › Tipo de espacio, Vicerrectoría ›
// Dirección, Edificio › Nivel, Grupo › Tipo de espacio; esta última la abre también «Color: Grupo»), tres gráficas (treemap, donut, barras) y, en cada elemento, área (m²), % del área y
// personas. Clic en un elemento: entra a él (y filtra todo el tablero); ↑ sube un nivel; ⇊ muestra todo el siguiente
// nivel a la vez. Ctrl/⌘ + clic: suma o quita el elemento sin entrar (filtro cruzado).
import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent as RMouseEvent } from 'react'
import { useApp, type ColorBy, type FiltroKey, type StatsDim, type StatsGrafica, type StatsMedida } from '../../state/store.ts'
import { pasa, useLeyendaFiltro, useVista } from '../../state/derived.ts'
import { PAR, estadoPadre, padreEnFoco, toggleHijo, togglePadre } from '../../state/seleccion.ts'
import { arbol, arbolPor, SIN_DATO, type Nodo } from '../../engine/jerarquia.ts'
import type { Space } from '../../engine/types.ts'
import { CD_NO_APLICA } from '../../engine/ocupacion.ts'
import { fmt } from '../../engine/format.ts'
import { ordenEdificios, ordenNivel } from '../../engine/params.ts'
import { catVar, colorGrupo, edificioVar, esquema, nombreEdificio, ordenCategoria, paletaGrupos, paletaVicerrectorias } from '../colors.ts'
import { BotonIcono, Icon, Segmented } from '../controls.tsx'
import { useEncuadre } from '../scene/Viewport3D.tsx'

const DIMS: { value: StatsDim; label: string; padre: string; hijo: string; todos: string }[] = [
  { value: 'espacio', label: 'Tipo de espacio', padre: 'Categoría', hijo: 'Tipo de espacio', todos: 'Todas las categorías' },
  { value: 'organizacion', label: 'Vicerrectoría', padre: 'Vicerrectoría', hijo: 'Dirección', todos: 'Todas las vicerrectorías' },
  { value: 'edificio', label: 'Edificio', padre: 'Edificio', hijo: 'Nivel', todos: 'Todos los edificios' },
  { value: 'grupo', label: 'Grupo', padre: 'Grupo', hijo: 'Tipo de espacio', todos: 'Todos los grupos' },
]

/** Colores sin jerarquía propia: las Stats agrupan por las clases de su leyenda (las mismas del 3D) › Tipo de espacio. */
const NOMBRE_LEYENDA: Partial<Record<ColorBy, string>> = { ppp: 'Persona : puesto', personas: 'Personas', validacion: 'Validación' }
/** Las personas sin espacio conocido no tienen color: van juntas en su propio elemento. */
const SIN_UBICAR = 'Personas sin espacio ubicado'

/** Un elemento de la gráfica: un nodo con su color, si está elegido y si se atenúa. */
interface Marca {
  n: Nodo
  etiqueta: string
  color: string
  on: boolean
  tenue: boolean
  /** Para la vista expandida: los hijos de este padre. */
  hijos?: Marca[]
}

const valor = (n: Nodo, m: StatsMedida) => (m === 'area' ? n.area : n.personas)
const pctTxt = (v: number, t: number) => (t > 0 ? `${fmt((100 * v) / t, (100 * v) / t < 10 ? 1 : 0)} %` : '—')

export function Stats() {
  const v = useVista()
  const f = useApp((s) => s.filtros)
  const q = useApp((s) => s.busqueda)
  const soloVer = useApp((s) => s.soloVerificados)
  const st = useApp((s) => s.stats)
  const set = useApp((s) => s.set)
  const enfocar = useApp((s) => s.enfocar)
  const setStats = (x: Partial<typeof st>) => set({ stats: { ...st, ...x } })
  const colorBy = useApp((s) => s.colorBy)
  const params = useApp((s) => s.params)
  const lfFiltro = useLeyendaFiltro()
  const lfColores = useMemo(() => lfFiltro ?? [], [lfFiltro])
  // la jerarquía de la leyenda solo existe con un color sin jerarquía propia
  const nombreLeyenda = NOMBRE_LEYENDA[colorBy]
  const dimSt: StatsDim = st.dim === 'leyenda' && !nombreLeyenda ? 'espacio' : st.dim
  const dims = nombreLeyenda
    ? [...DIMS, { value: 'leyenda' as const, label: nombreLeyenda, padre: nombreLeyenda, hijo: 'Tipo de espacio', todos: `Todo (${nombreLeyenda.toLowerCase()})` }]
    : DIMS
  const dim = dims.find((d) => d.value === dimSt)!
  const [pk, hk]: [FiltroKey, FiltroKey] = dimSt === 'leyenda' ? ['categoria', 'tipo'] : PAR[dimSt]

  // leyenda del color: cada espacio en la clase de su color (la misma de la leyenda del 3D)
  const esqLeyenda = useMemo(() => (dimSt === 'leyenda' ? esquema(colorBy, v.pr.spaces, v.pr.people, params) : null), [dimSt, colorBy, v.pr, params])
  const claseDe = useMemo(() => {
    if (!esqLeyenda) return null
    const porColor = new Map(esqLeyenda.leyenda.map((l) => [l.color, l.etiqueta]))
    return (s: Space) => porColor.get(esqLeyenda.color(s)) ?? SIN_DATO
  }, [esqLeyenda])
  // las personas sin espacio, en un gris que ninguna de esas leyendas usa
  const colorDeClase = (p: string) => esqLeyenda?.leyenda.find((l) => l.etiqueta === p)?.color ?? 'var(--ink-tertiary)'
  const ordenClase = (p: string) => {
    const i = esqLeyenda?.leyenda.findIndex((l) => l.etiqueta === p) ?? -1
    return i < 0 ? 99 : i
  }

  // la gráfica no se filtra por su propia jerarquía: así los hermanos siguen a la vista (se atenúan, no desaparecen)
  const nodos = useMemo(() => {
    const qq = q.trim().toLowerCase()
    if (dimSt === 'leyenda') {
      if (!claseDe) return []
      // solo el tipo es de esta jerarquía (la clase sale del color, no de un filtro)
      const base = v.pr.spaces.filter((s) => pasa(s, f, qq, soloVer, ['tipo']))
      return arbolPor(
        base,
        v.pr.people,
        v.grupos,
        (s) => [[claseDe(s), s.nombre || SIN_DATO, 1]],
        (x) => (x.sp ? [claseDe(x.sp), x.sp.nombre || SIN_DATO] : [SIN_UBICAR, SIN_DATO]),
      )
    }
    const base = v.pr.spaces.filter((s) => pasa(s, f, qq, soloVer, [pk, hk]))
    return arbol(dimSt, base, v.pr.people, v.grupos)
  }, [v.pr, v.grupos, f, q, soloVer, dimSt, pk, hk, claseDe])

  const pal = useMemo(() => paletaVicerrectorias(v.pr.people), [v.pr])
  // los mismos tonos que «Color: Grupo» y «Ocupación por grupo»
  const palGrupos = useMemo(() => paletaGrupos(v.pr.spaces, params), [v.pr, params])
  const etiquetaNivel = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of v.pr.spaces) if (s.nivelEtiqueta !== s.nivel) m.set(`${s.edificio}|${s.nivel}`, `${s.nivel} · ${s.nivelEtiqueta}`)
    return m
  }, [v.pr])

  const colorPadre = (p: string) =>
    dimSt === 'leyenda' ? colorDeClase(p) : dimSt === 'espacio' ? catVar(p) : dimSt === 'edificio' ? edificioVar(p) : dimSt === 'grupo' ? (p === SIN_DATO ? 'var(--cat-pv)' : colorGrupo(p, palGrupos)) : p === SIN_DATO || p === 'Por validar' ? 'var(--cat-pv)' : (pal.get(p) ?? 'var(--cat-out)')
  const etiquetaPadre = (p: string) => (dimSt === 'edificio' ? nombreEdificio(p) : dimSt === 'grupo' && p === CD_NO_APLICA ? 'Sin grupo (no aplica)' : p)
  const etiquetaHijo = (n: Nodo) => (dimSt === 'edificio' ? (etiquetaNivel.get(n.key) ?? n.nombre) : n.nombre)
  const ordenPadres = (a: Nodo, b: Nodo) =>
    dimSt === 'espacio'
      ? ordenCategoria(a.key) - ordenCategoria(b.key)
      : dimSt === 'edificio'
      ? ordenEdificios(a.key, b.key)
      : dimSt === 'leyenda'
      ? ordenClase(a.key) - ordenClase(b.key)
      : valor(b, st.medida) - valor(a, st.medida)
  const ordenHijos = (a: Nodo, b: Nodo) => (dimSt === 'edificio' ? ordenNivel(a.nombre) - ordenNivel(b.nombre) : valor(b, st.medida) - valor(a, st.medida) || a.nombre.localeCompare(b.nombre))

  // ¿dentro de qué padre está el drill?
  const foco =
    dimSt === 'edificio'
      ? f.edificio.length === 1
        ? f.edificio[0]
        : null
      : dimSt === 'leyenda'
      ? lfColores.length === 1
        ? (esqLeyenda?.leyenda.find((l) => l.color === lfColores[0])?.etiqueta ?? null)
        : null
      : padreEnFoco(f, pk, hk)
  const nodoFoco = foco ? nodos.find((n) => n.key === foco) : undefined
  const nivel: 0 | 1 | 'todo' = nodoFoco ? 1 : st.expandir ? 'todo' : 0

  const padreOn = (p: string) =>
    dimSt === 'edificio' ? f.edificio.includes(p) : dimSt === 'leyenda' ? lfColores.includes(colorDeClase(p)) : estadoPadre(f, pk, hk, p) !== 'off'
  // un hijo está elegido si se eligió él (no basta con estar dentro del padre del drill)
  const hijoElegido = (n: Nodo) =>
    dimSt === 'edificio'
      ? f.edificio.includes(n.padre!) && f.nivel.includes(n.nombre)
      : dimSt === 'leyenda'
      ? padreOn(n.padre!) && f.tipo.some((k) => k.slice(k.indexOf('|') + 1) === n.nombre)
      : f[hk].includes(n.key)

  const marcas: Marca[] = useMemo(() => {
    const hijosDe = (p: Nodo, color: string): Marca[] => {
      const hs = [...p.hijos].sort(ordenHijos)
      const algun = hs.some(hijoElegido)
      // los hijos comparten el tono del padre; la intensidad alterna para separarlos (la etiqueta los nombra)
      return hs.map((h, i) => ({
        n: h,
        etiqueta: etiquetaHijo(h),
        color: `color-mix(in srgb, ${color} ${[100, 70, 50, 85, 60][i % 5]}%, var(--panel))`,
        on: hijoElegido(h),
        tenue: algun && !hijoElegido(h),
      }))
    }
    if (nivel === 1 && nodoFoco) return hijosDe(nodoFoco, colorPadre(nodoFoco.key))
    const ps = [...nodos].sort(ordenPadres)
    const algun = ps.some((p) => padreOn(p.key))
    return ps.map((p) => {
      const color = colorPadre(p.key)
      return { n: p, etiqueta: etiquetaPadre(p.key), color, on: padreOn(p.key), tenue: algun && !padreOn(p.key), hijos: nivel === 'todo' ? hijosDe(p, color) : undefined }
    })
    // las funciones de arriba dependen solo de lo listado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodos, nivel, nodoFoco, f, dimSt, st.medida, pal, palGrupos, etiquetaNivel, lfColores, esqLeyenda])

  const total = marcas.reduce((t, m) => ({ area: t.area + m.n.area, personas: t.personas + m.n.personas, puestos: t.puestos + m.n.puestos }), { area: 0, personas: 0, puestos: 0 })

  /** Lo marca `elegir`: el clic que sube hasta la sección ya eligió un elemento (no fue en un lugar vacío). */
  const clicEnMarca = useRef(false)
  /** Clic en un elemento: un padre → entrar (o, con Ctrl/⌘, sumarlo al filtro); un hijo → elegirlo o quitarlo. */
  const elegir = (m: Marca, e?: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }) => {
    clicEnMarca.current = true
    const multi = !!(e?.ctrlKey || e?.metaKey || e?.shiftKey)
    const n = m.n
    if (dimSt === 'edificio') {
      if (!n.padre) {
        if (multi) {
          const ed = f.edificio.includes(n.key) ? f.edificio.filter((x) => x !== n.key) : [...f.edificio, n.key]
          return ed.length <= 1 ? enfocar(ed[0] ?? null) : set({ filtros: { ...f, edificio: ed, nivel: [] } })
        }
        return enfocar(n.key)
      }
      const mismo = f.edificio.length === 1 && f.edificio[0] === n.padre
      const niveles = mismo ? (f.nivel.includes(n.nombre) ? f.nivel.filter((x) => x !== n.nombre) : multi ? [...f.nivel, n.nombre] : [n.nombre]) : [n.nombre]
      if (!mismo) enfocar(n.padre)
      const fs = useApp.getState().filtros
      return set({ filtros: { ...fs, nivel: niveles }, ...(niveles.length === 1 ? { planta: { edificio: n.padre, nivel: niveles[0] } } : {}) })
    }
    if (dimSt === 'leyenda') {
      // la clase es un filtro de la leyenda (el mismo que el clic en la leyenda del 3D); el tipo, el filtro de tipo
      const leyenda = (cs: string[]) => (cs.length ? { colorBy, colores: cs } : null)
      if (!n.padre) {
        const c = colorDeClase(n.key)
        const cs = multi ? (lfColores.includes(c) ? lfColores.filter((x) => x !== c) : [...lfColores, c]) : [c]
        return set({ leyendaFiltro: leyenda(cs), filtros: { ...f, tipo: [] } })
      }
      const claves = [...new Set(v.pr.spaces.filter((s) => s.nombre === n.nombre).map((s) => `${s.categoria}|${s.nombre}`))]
      const tipo = hijoElegido(n) ? f.tipo.filter((k) => !claves.includes(k)) : multi ? [...f.tipo, ...claves] : claves
      set({ leyendaFiltro: leyenda([colorDeClase(n.padre)]), filtros: { ...f, tipo } })
      useEncuadre.getState().pedir({ tipo: 'visibles' })
      return
    }
    if (!n.padre) return set({ filtros: multi ? togglePadre(f, pk, hk, n.key) : { ...f, [pk]: [n.key], [hk]: [] } })
    // un hijo (el nivel más fino): la cámara se acerca a los espacios que quedan
    elegirHijo(n, multi)
    useEncuadre.getState().pedir({ tipo: 'visibles' })
  }
  const elegirHijo = (n: Nodo, multi: boolean) => {
    const hermanos = (nodos.find((p) => p.key === n.padre)?.hijos ?? []).map((h) => h.key)
    // dentro del drill (el padre completo): el primer clic deja solo a este hijo
    if (n.padre && f[pk].includes(n.padre)) return set({ filtros: { ...f, [pk]: f[pk].filter((x) => x !== n.padre), [hk]: [...f[hk], n.key] } })
    if (multi || hijoElegido(n)) return set({ filtros: toggleHijo(f, pk, hk, n.key, hermanos) })
    // un clic simple en un hijo lo deja solo a él (como el clic en una barra de Power BI)
    return set({ filtros: { ...f, [pk]: [], [hk]: [n.key] } })
  }
  const subir = () => {
    if (dimSt === 'edificio') {
      enfocar(null)
      set({ filtros: { ...useApp.getState().filtros, nivel: [] } })
    } else if (dimSt === 'leyenda') set({ leyendaFiltro: null, filtros: { ...f, tipo: [] } })
    else set({ filtros: { ...f, [pk]: [], [hk]: [] } })
    if (st.expandir) setStats({ expandir: false })
  }
  // clic en un lugar vacío de Stats (no en un elemento, fila ni control): vuelve a todo, sin aislar nada
  const vacio = (e: RMouseEvent) => {
    const marca = clicEnMarca.current
    clicEnMarca.current = false
    if (marca || !hayFiltro) return
    if ((e.target as HTMLElement).closest('button, a, input, select, label, [role="radio"], [role="button"], [role="tab"]')) return
    subir()
  }
  const hayFiltro =
    dimSt === 'edificio' ? f.edificio.length + f.nivel.length > 0 : dimSt === 'leyenda' ? lfColores.length + f.tipo.length > 0 : f[pk].length + f[hk].length > 0

  const [tip, setTip] = useState<{ m: Marca; x: number; y: number } | null>(null)
  const caja = useRef<HTMLDivElement>(null)
  const hover = (m: Marca | null, e?: RMouseEvent) => {
    if (!m || !e || !caja.current) return setTip(null)
    const r = caja.current.getBoundingClientRect()
    setTip({ m, x: e.clientX - r.left, y: e.clientY - r.top })
  }
  const props = { marcas, medida: st.medida, total, elegir, hover }
  const nivelTxt = nivel === 1 ? dim.hijo : nivel === 'todo' ? `${dim.padre} › ${dim.hijo}` : dim.padre

  return (
    <section aria-labelledby="h-stats" className="border-b border-separator px-panel-pad py-4" onClick={vacio}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="h-stats" className="eyebrow">
          Stats
        </h2>
        <Segmented label="Jerarquía" size="sm" wrap value={dimSt} onChange={(d) => set({ stats: { ...st, dim: d, expandir: false } })} options={dims.map((d) => ({ value: d.value, label: d.label, title: `${d.padre} › ${d.hijo}` }))} />
      </header>

      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <Segmented<StatsGrafica>
          label="Gráfica"
          size="sm"
          value={st.grafica}
          onChange={(g) => setStats({ grafica: g })}
          options={[
            { value: 'treemap', label: 'Treemap' },
            { value: 'donut', label: 'Donut' },
            { value: 'barras', label: 'Barras' },
          ]}
        />
        <Segmented<StatsMedida>
          label="Tamaño por"
          size="sm"
          value={st.medida}
          onChange={(m) => setStats({ medida: m })}
          options={[
            { value: 'area', label: 'Área m²', title: 'El tamaño de cada elemento es su área' },
            { value: 'personas', label: 'Personas', title: 'El tamaño de cada elemento es su número de personas' },
          ]}
        />
        <span className="ml-auto flex items-center gap-1">
          <BotonDrill label="Subir un nivel" disabled={nivel === 0 && !hayFiltro} onClick={subir}>
            <Icon name="arrowUp" />
          </BotonDrill>
          <BotonDrill
            label={st.expandir ? 'Ver solo el primer nivel' : 'Ver todo el siguiente nivel'}
            active={st.expandir}
            disabled={nivel === 1}
            onClick={() => setStats({ expandir: !st.expandir })}
          >
            <Icon name="arrowsDown" />
          </BotonDrill>
        </span>
      </div>

      {/* ruta del drill */}
      <nav aria-label="Nivel del drill" className="mb-2 flex flex-wrap items-center gap-1 text-caption">
        <button onClick={subir} disabled={nivel === 0 && !hayFiltro} className="font-medium text-ink-secondary enabled:hover:text-ink enabled:hover:underline disabled:text-ink">
          {dim.todos}
        </button>
        {nodoFoco && (
          <>
            <span className="text-ink-tertiary">›</span>
            <span className="flex items-center gap-1 font-semibold">
              <span aria-hidden className="h-2 w-2 rounded-[2px]" style={{ background: colorPadre(nodoFoco.key) }} />
              {etiquetaPadre(nodoFoco.key)}
            </span>
          </>
        )}
        <span className="ml-auto text-ink-secondary">
          Nivel: <b className="font-medium text-ink">{nivelTxt}</b>
        </span>
      </nav>

      <div ref={caja} className="relative" onMouseLeave={() => setTip(null)}>
        {!marcas.length ? (
          <p className="py-8 text-center text-caption text-ink-secondary">Sin espacios con los filtros actuales</p>
        ) : st.grafica === 'treemap' ? (
          <Treemap {...props} />
        ) : st.grafica === 'donut' ? (
          <Donut {...props} />
        ) : (
          <Barras {...props} />
        )}
        {tip && <Tooltip {...tip} total={total} medida={st.medida} ancho={caja.current?.clientWidth ?? 300} />}
      </div>

      {st.grafica !== 'barras' && marcas.length > 0 && <Tabla {...props} />}

      <p className="mt-2 text-caption text-ink-tertiary">
        Clic en un elemento: {nivel === 0 ? `entra a ${dim.padre.toLowerCase()} y filtra el tablero` : 'lo elige y filtra el tablero'} · Ctrl/⌘ + clic: suma varios · % = parte del área mostrada
        {dimSt === 'organizacion' && '. Un espacio compartido se reparte en partes iguales; las personas cuentan en la vicerrectoría y dirección de su fila de la capa Empleados'}
        {dimSt === 'leyenda' && '. Las clases son las de la leyenda del modelo; las personas cuentan en el espacio donde están ubicadas (las demás, en «Personas sin espacio ubicado»)'}
        .
      </p>
    </section>
  )
}

const BotonDrill = BotonIcono

interface GraficaProps {
  marcas: Marca[]
  medida: StatsMedida
  total: { area: number; personas: number; puestos: number }
  elegir: (m: Marca, e?: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }) => void
  hover: (m: Marca | null, e?: RMouseEvent) => void
}

function Tooltip({ m, x, y, total, medida, ancho }: { m: Marca; x: number; y: number; total: GraficaProps['total']; medida: StatsMedida; ancho: number }) {
  const izq = x > ancho / 2
  return (
    <div
      role="tooltip"
      className="glass pointer-events-none absolute z-20 min-w-[11rem] px-3 py-2 text-caption"
      style={{ left: izq ? undefined : x + 12, right: izq ? ancho - x + 12 : undefined, top: y + 12 }}
    >
      <div className="mb-1 flex items-center gap-1.5 font-semibold">
        <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: m.color }} />
        {m.etiqueta}
      </div>
      <dl className="num grid grid-cols-[auto_auto] gap-x-3">
        <dt className="text-ink-secondary">Área</dt>
        <dd className={`text-right ${medida === 'area' ? 'font-semibold' : ''}`}>{fmt(m.n.area)} m²</dd>
        <dt className="text-ink-secondary">% del área</dt>
        <dd className="text-right font-semibold">{pctTxt(m.n.area, total.area)}</dd>
        <dt className="text-ink-secondary">Personas</dt>
        <dd className={`text-right ${medida === 'personas' ? 'font-semibold' : ''}`}>{fmt(m.n.personas)}</dd>
        <dt className="text-ink-secondary">Puestos</dt>
        <dd className="text-right">{fmt(m.n.puestos)}</dd>
      </dl>
      {m.hijos && <div className="mt-1 text-ink-secondary">{m.hijos.length} elementos en el siguiente nivel</div>}
    </div>
  )
}

/* ---------------- Treemap (squarified) ---------------- */

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Treemap «squarified» (Bruls et al.): filas que mantienen las proporciones de los rectángulos cerca de 1. */
function squarify<T>(items: { v: number; d: T }[], r: Rect): { d: T; r: Rect }[] {
  const out: { d: T; r: Rect }[] = []
  const xs = items.filter((i) => i.v > 0).sort((a, b) => b.v - a.v)
  const sum = xs.reduce((t, i) => t + i.v, 0)
  if (!sum || r.w <= 0 || r.h <= 0) return out
  const k = (r.w * r.h) / sum
  let rest = { ...r }
  let i = 0
  while (i < xs.length) {
    const lado = Math.min(rest.w, rest.h)
    let fila = [xs[i]]
    let peor = Infinity
    let j = i + 1
    const peorDe = (f: typeof fila) => {
      const s = f.reduce((t, x) => t + x.v * k, 0)
      const mx = Math.max(...f.map((x) => x.v * k))
      const mn = Math.min(...f.map((x) => x.v * k))
      return Math.max((lado * lado * mx) / (s * s), (s * s) / (lado * lado * mn))
    }
    peor = peorDe(fila)
    while (j < xs.length) {
      const prueba = [...fila, xs[j]]
      const p = peorDe(prueba)
      if (p > peor) break
      fila = prueba
      peor = p
      j++
    }
    const s = fila.reduce((t, x) => t + x.v * k, 0)
    const grosor = s / lado
    let pos = 0
    for (const x of fila) {
      const largo = (x.v * k) / grosor
      out.push({ d: x.d, r: rest.w >= rest.h ? { x: rest.x, y: rest.y + pos, w: grosor, h: largo } : { x: rest.x + pos, y: rest.y, w: largo, h: grosor } })
      pos += largo
    }
    rest = rest.w >= rest.h ? { x: rest.x + grosor, y: rest.y, w: rest.w - grosor, h: rest.h } : { x: rest.x, y: rest.y + grosor, w: rest.w, h: rest.h - grosor }
    i = j
  }
  return out
}

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function Treemap({ marcas, medida, total, elegir, hover }: GraficaProps) {
  const [ref, W] = useAncho<HTMLDivElement>()
  const H = 280
  const G = 2 // separación de 2 px entre rectángulos
  const celdas = useMemo(() => {
    const out: { m: Marca; r: Rect; padre?: boolean }[] = []
    for (const { d, r } of squarify(marcas.map((m) => ({ v: valor(m.n, medida), d: m })), { x: 0, y: 0, w: W, h: H })) {
      if (d.hijos?.length) {
        // expandido: el padre es un marco con su nombre arriba y sus hijos adentro
        out.push({ m: d, r, padre: true })
        const cab = r.h > 44 && r.w > 60 ? 18 : 0
        for (const c of squarify(d.hijos.map((h) => ({ v: valor(h.n, medida), d: h })), { x: r.x + G, y: r.y + cab + G, w: r.w - 2 * G, h: r.h - cab - 2 * G })) out.push({ m: c.d, r: c.r })
      } else out.push({ m: d, r })
    }
    return out
  }, [marcas, medida, W])
  return (
    <div ref={ref} className="relative w-full overflow-hidden rounded-control" style={{ height: H }} role="img" aria-label={`Treemap por ${medida === 'area' ? 'área' : 'personas'}; la tabla de abajo trae los valores`}>
      {W > 0 &&
        celdas.map(({ m, r, padre }) => {
          const w = r.w - G
          const h = r.h - G
          if (w <= 0 || h <= 0) return null
          const cabe = w > 64 && h > 30
          const cabe2 = w > 64 && h > 48
          return (
            <button
              key={m.n.key + (padre ? '#p' : '')}
              onClick={(e) => elegir(m, e)}
              onMouseMove={(e) => hover(m, e)}
              onMouseLeave={() => hover(null)}
              aria-label={`${m.etiqueta}: ${fmt(m.n.area)} m², ${pctTxt(m.n.area, total.area)} del área, ${fmt(m.n.personas)} personas`}
              aria-pressed={m.on}
              className={`absolute overflow-hidden rounded-[4px] text-left transition-[opacity,box-shadow] ${m.on ? 'ring-2 ring-ink ring-offset-1 ring-offset-[var(--panel)]' : ''}`}
              style={{
                left: r.x + G / 2,
                top: r.y + G / 2,
                width: w,
                height: h,
                background: padre ? 'var(--fill)' : m.color,
                opacity: m.tenue ? 0.3 : 1,
                zIndex: padre ? 0 : 1,
              }}
            >
              {padre ? (
                h > 44 && w > 60 && <span className="block truncate px-1.5 pt-0.5 text-[11px] font-semibold leading-4 text-ink">{m.etiqueta}</span>
              ) : (
                cabe && (
                  // texto en la tinta del sistema sobre una placa: legible sobre cualquier tono
                  <span className="m-1 inline-flex max-w-[calc(100%-0.5rem)] flex-col rounded-[3px] bg-[color-mix(in_srgb,var(--panel)_82%,transparent)] px-1.5 py-0.5 text-[11px] leading-[14px] text-ink">
                    <span className="truncate font-semibold">{m.etiqueta}</span>
                    <span className="num truncate text-ink-secondary">
                      {medida === 'area' ? `${fmt(m.n.area)} m² · ${pctTxt(m.n.area, total.area)}` : `${fmt(m.n.personas)} pers.`}
                    </span>
                    {cabe2 && <span className="num truncate text-ink-secondary">{medida === 'area' ? `${fmt(m.n.personas)} pers.` : `${fmt(m.n.area)} m² · ${pctTxt(m.n.area, total.area)}`}</span>}
                  </span>
                )
              )}
            </button>
          )
        })}
    </div>
  )
}

/* ---------------- Donut ---------------- */

function arco(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const p = (r: number, a: number) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`
  const grande = a1 - a0 > Math.PI ? 1 : 0
  if (a1 - a0 >= 2 * Math.PI - 1e-6) a1 = a0 + 2 * Math.PI - 1e-4
  return `M${p(r1, a0)}A${r1},${r1} 0 ${grande} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0},${r0} 0 ${grande} 0 ${p(r0, a0)}Z`
}

function Donut({ marcas, medida, total, elegir, hover }: GraficaProps) {
  const T = medida === 'area' ? total.area : total.personas
  const expandido = marcas.some((m) => m.hijos)
  const anillo = (ms: Marca[], r0: number, r1: number) => {
    let a = 0
    return ms.map((m) => {
      const da = T ? (2 * Math.PI * valor(m.n, medida)) / T : 0
      const d = da > 0 ? arco(100, 100, r0, r1, a, a + da) : ''
      const out = { m, d, a0: a }
      a += da
      return out
    })
  }
  const interior = anillo(marcas, expandido ? 44 : 58, expandido ? 64 : 92)
  const exterior = expandido ? anillo(marcas.flatMap((m) => m.hijos ?? []), 67, 94) : []
  return (
    <div className="flex justify-center">
      <svg viewBox="0 0 200 200" className="h-[260px] w-[260px]" role="img" aria-label={`Donut por ${medida === 'area' ? 'área' : 'personas'}; la tabla de abajo trae los valores`}>
        {[...interior, ...exterior].map(({ m, d }) =>
          d ? (
            <path
              key={m.n.key}
              d={d}
              fill={m.color}
              stroke="var(--panel)"
              strokeWidth={1.5}
              strokeLinejoin="round"
              opacity={m.tenue ? 0.3 : 1}
              className={`cursor-pointer transition-opacity hover:opacity-80 ${m.on ? '[stroke:var(--ink)] [stroke-width:2]' : ''}`}
              onClick={(e) => elegir(m, e)}
              onMouseMove={(e) => hover(m, e)}
              onMouseLeave={() => hover(null)}
            >
              <title>{`${m.etiqueta}: ${fmt(m.n.area)} m² · ${pctTxt(m.n.area, total.area)} · ${fmt(m.n.personas)} personas`}</title>
            </path>
          ) : null,
        )}
        <text x={100} y={95} textAnchor="middle" className="num fill-[var(--ink)] text-[19px] font-bold">
          {medida === 'area' ? fmt(total.area) : fmt(total.personas)}
        </text>
        <text x={100} y={112} textAnchor="middle" className="fill-[var(--ink-secondary)] text-[9px]">
          {medida === 'area' ? 'm² programados' : 'personas'}
        </text>
        <text x={100} y={124} textAnchor="middle" className="num fill-[var(--ink-secondary)] text-[9px]">
          {medida === 'area' ? `${fmt(total.personas)} personas` : `${fmt(total.area)} m²`}
        </text>
      </svg>
    </div>
  )
}

/* ---------------- Barras (y tabla) ---------------- */

function Fila({ m, medida, total, max, elegir, hover, sangria, barra }: { m: Marca; medida: StatsMedida; total: GraficaProps['total']; max: number; elegir: GraficaProps['elegir']; hover: GraficaProps['hover']; sangria?: boolean; barra: boolean }) {
  const v = valor(m.n, medida)
  return (
    <li>
      <button
        onClick={(e) => elegir(m, e)}
        onMouseMove={barra ? (e) => hover(m, e) : undefined}
        onMouseLeave={barra ? () => hover(null) : undefined}
        aria-pressed={m.on}
        className={`grid w-full items-center gap-x-2 rounded-control px-1 py-[3px] text-left text-caption hover:bg-hover ${m.on ? 'bg-hover' : ''} ${m.tenue ? 'opacity-45' : ''} ${
          barra ? 'grid-cols-[minmax(0,7rem)_minmax(2rem,1fr)_3.8rem_3.6rem_4rem]' : 'grid-cols-[minmax(0,1fr)_4.2rem_3.9rem_4.2rem]'
        }`}
      >
        <span className={`flex min-w-0 items-center gap-1.5 ${sangria ? 'pl-3' : ''}`}>
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: m.color }} />
          <span className={`truncate ${m.on ? 'font-semibold' : ''}`} title={m.etiqueta}>
            {m.etiqueta}
          </span>
        </span>
        {barra && (
          <span className="h-2.5">
            <span className="block h-full rounded-r-bar" style={{ width: `${max ? (100 * v) / max : 0}%`, minWidth: v > 0 ? 2 : 0, background: m.color }} />
          </span>
        )}
        <span className="num text-right">{fmt(m.n.area)}</span>
        <span className="num text-right font-semibold">{pctTxt(m.n.area, total.area)}</span>
        <span className="num text-right">{fmt(m.n.personas)}</span>
      </button>
    </li>
  )
}

function Encabezado({ barra }: { barra: boolean }) {
  return (
    <div className={`grid gap-x-2 px-1 pb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary ${barra ? 'grid-cols-[minmax(0,7rem)_minmax(2rem,1fr)_3.8rem_3.6rem_4rem]' : 'grid-cols-[minmax(0,1fr)_4.2rem_3.9rem_4.2rem]'}`}>
      <span />
      {barra && <span />}
      <span className="text-right">m²</span>
      <span className="text-right">% área</span>
      <span className="text-right">Personas</span>
    </div>
  )
}

function Lista({ marcas, medida, total, elegir, hover, barra }: GraficaProps & { barra: boolean }) {
  const todas = marcas.flatMap((m) => [m, ...(m.hijos ?? [])])
  const max = Math.max(...(marcas.some((m) => m.hijos) ? marcas.flatMap((m) => m.hijos ?? []) : marcas).map((m) => valor(m.n, medida)), 0)
  return (
    <div>
      <Encabezado barra={barra} />
      {/* alto fijo junto a la gráfica: menos filas no encogen la sección ni mueven lo de abajo */}
      <ul className={`${barra ? 'h-[18rem]' : 'h-[14rem]'} overflow-y-auto`} aria-label="Valores por elemento">
        {marcas.map((m) =>
          m.hijos ? (
            <li key={m.n.key}>
              <ul>
                <Fila m={m} medida={medida} total={total} max={0} elegir={elegir} hover={hover} barra={barra} />
                {m.hijos.map((h) => (
                  <Fila key={h.n.key} m={h} medida={medida} total={total} max={max} elegir={elegir} hover={hover} sangria barra={barra} />
                ))}
              </ul>
            </li>
          ) : (
            <Fila key={m.n.key} m={m} medida={medida} total={total} max={max} elegir={elegir} hover={hover} barra={barra} />
          ),
        )}
      </ul>
      <div className={`mt-1 grid gap-x-2 border-t border-separator px-1 pt-1 text-caption font-semibold ${barra ? 'grid-cols-[minmax(0,7rem)_minmax(2rem,1fr)_3.8rem_3.6rem_4rem]' : 'grid-cols-[minmax(0,1fr)_4.2rem_3.9rem_4.2rem]'}`}>
        <span>Total{todas.length > marcas.length ? '' : ` (${marcas.length})`}</span>
        {barra && <span />}
        <span className="num text-right">{fmt(total.area)}</span>
        <span className="num text-right">100 %</span>
        <span className="num text-right">{fmt(total.personas)}</span>
      </div>
    </div>
  )
}

const Barras = (p: GraficaProps) => <Lista {...p} barra />
const Tabla = (p: GraficaProps) => (
  <div className="mt-3">
    <Lista {...p} barra={false} />
  </div>
)

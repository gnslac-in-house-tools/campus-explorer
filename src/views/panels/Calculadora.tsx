// Calculadora: todas las reglas que mueven los KPIs, editables, con cada fórmula escrita y sustituida con los valores
// de la vista. Los cambios se guardan en el archivo de proyecto de la carpeta (y se deshacen con Ctrl+Z);
// «Restablecer» vuelve a los valores por defecto.
import { useMemo, useState, type ReactNode } from 'react'
import { useVista } from '../../state/derived.ts'
import { useApp } from '../../state/store.ts'
import { KPIS_PRINCIPALES, KPIS_SECUNDARIOS } from '../../engine/metrics.ts'
import { CATEGORIAS, type Referencia } from '../../engine/params.ts'
import type { ReglaPuesto } from '../../engine/types.ts'
import { fmt } from '../../engine/format.ts'
import { catVar } from '../colors.ts'
import { Chip, Icon } from '../controls.tsx'
import { useProyecto } from '../../state/proyecto.ts'


const REGLAS: { v: ReglaPuesto; l: string }[] = [
  { v: 'cero', l: '0' },
  { v: 'uno', l: '1 fijo' },
  { v: 'asientos', l: '= asientos' },
  { v: 'asientosMin1', l: '= máx(1, asientos)' },
]
type Clase = '' | 'salas' | 'booths' | 'touchdown' | 'comedores'
const CLASES: { v: Clase; l: string }[] = [
  { v: '', l: '—' },
  { v: 'salas', l: 'Sala' },
  { v: 'booths', l: 'Booth' },
  { v: 'touchdown', l: 'Touchdown' },
  { v: 'comedores', l: 'Comedor (social)' },
]

export function Calculadora() {
  const abierta = useApp((s) => s.calculadora)
  const set = useApp((s) => s.set)
  const reset = useApp((s) => s.resetParams)
  const escribible = useProyecto((s) => s.carpeta?.escribible ?? false)
  if (!abierta) return null
  return (
    <aside
      aria-label="Calculadora de KPIs"
      className="sheet-in panel fixed inset-0 z-40 flex flex-col overflow-hidden rounded-none shadow-sheet lg:absolute lg:inset-auto lg:bottom-gutter lg:right-gutter lg:top-0 lg:w-[min(46rem,calc(100%-2*var(--gutter)))] lg:rounded-panel"
    >
      <header className="flex items-center justify-between gap-3 border-b border-separator px-panel-pad py-3">
        <div>
          <h2 className="text-headline">Calculadora</h2>
          <p className="text-caption text-ink-secondary">
            Cada KPI con su fórmula y los valores de la vista. Cambia un parámetro y todo se recalcula.
            {escribible
              ? ' Tus cambios se guardan en el archivo de proyecto de la carpeta; Ctrl+Z los deshace.'
              : ' La carpeta es de solo lectura: los cambios se quedan en esta pestaña y no se guardan.'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={reset} className="pressable flex items-center gap-1.5 rounded-control px-2.5 py-1.5 text-label font-medium hover:bg-hover" title="Volver a los valores por defecto">
            <Icon name="reset" size={14} /> Restablecer
          </button>
          <button onClick={() => set({ calculadora: false })} className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cerrar calculadora">
            <Icon name="close" />
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Formulas />
        <Categorias />
        <Puestos />
        <Personas />
        <Umbrales />
        <Correcciones />
        <ValidacionArea />
      </div>
    </aside>
  )
}

function Bloque({ titulo, children, nota }: { titulo: string; children: ReactNode; nota?: string }) {
  return (
    <section className="border-b border-separator px-panel-pad py-4">
      <h3 className="eyebrow mb-1">{titulo}</h3>
      {nota && <p className="mb-3 text-caption text-ink-secondary">{nota}</p>}
      {children}
    </section>
  )
}

/* ---------------- KPIs y fórmulas ---------------- */

function Formulas() {
  const { kpis } = useVista()
  return (
    <Bloque titulo="KPIs y fórmulas">
      <ul className="divide-y divide-separator">
        {[...KPIS_PRINCIPALES, ...KPIS_SECUNDARIOS].map((id) => {
          const k = kpis[id]
          return (
            <li key={id} id={`kpi-${id}`} className="grid grid-cols-1 gap-1 py-2.5 target:bg-hover sm:grid-cols-[11rem_1fr] sm:gap-3">
              <div>
                <div className="text-label font-semibold">{k.label}</div>
                <div className="num text-headline">
                  {k.display} <span className="text-caption font-normal text-ink-secondary">{k.unit}</span>
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-caption">{k.formula}</div>
                <div className="formula mt-1 break-words rounded-control bg-panel-sunken px-2 py-1 text-ink-secondary">{k.sustitucion}</div>
              </div>
            </li>
          )
        })}
      </ul>
    </Bloque>
  )
}

/* ---------------- Categorías ---------------- */

type GrupoCat = 'catWorkspace' | 'catColaboracion' | 'catSocial' | 'catDensidadTotal' | 'catExcluidas'
const GRUPOS: { k: GrupoCat; l: string; t: string }[] = [
  { k: 'catWorkspace', l: 'Workspace', t: 'Su área entra en la densidad de puesto y sus personas en persona : puesto' },
  { k: 'catColaboracion', l: 'Colaboración', t: 'Su capacidad cuenta como asientos colaborativos' },
  { k: 'catSocial', l: 'Social', t: 'Su área cuenta en socialización' },
  { k: 'catDensidadTotal', l: 'Densidad total', t: 'Su área entra en la densidad total' },
  { k: 'catExcluidas', l: 'Excluida', t: 'No suma área ni puestos' },
]

function Categorias() {
  const p = useApp((s) => s.params)
  const setParams = useApp((s) => s.setParams)
  const { ag } = useVista()
  const toggle = (k: GrupoCat, c: string) =>
    setParams((x) => {
      x[k] = x[k].includes(c) ? x[k].filter((y) => y !== c) : [...x[k], c]
    })
  return (
    <Bloque titulo="Agrupación de categorías" nota="Qué categorías cuentan en cada KPI. La reunión pidió dos densidades: solo workspace, y workspace + colaboración + socialización.">
      <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[30rem] text-caption">
        <thead>
          <tr className="text-ink-secondary">
            <th className="py-1 text-left font-medium">Categoría</th>
            <th className="text-right font-medium">m²</th>
            {GRUPOS.map((g) => (
              <th key={g.k} className="px-1 text-center font-medium" title={g.t}>
                {g.l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-separator">
          {CATEGORIAS.map((c) => (
            <tr key={c}>
              <td className="py-1.5">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: catVar(c) }} aria-hidden />
                  {c}
                </span>
              </td>
              <td className="num text-right text-ink-secondary">{fmt(ag.areaCat.get(c) ?? 0)}</td>
              {GRUPOS.map((g) => (
                <td key={g.k} className="text-center">
                  <input type="checkbox" aria-label={`${c} en ${g.l}`} checked={p[g.k].includes(c)} onChange={() => toggle(g.k, c)} className="h-4 w-4 accent-[var(--ink)]" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <ListaTexto
        etiqueta="Zonas contenedoras (IDs, separadas por coma): ni área ni asientos"
        valor={p.zonasContenedoras}
        onChange={(v) => setParams((x) => void (x.zonasContenedoras = v))}
      />
    </Bloque>
  )
}

/* ---------------- Reglas de puestos y capacidad ---------------- */

function Puestos() {
  const p = useApp((s) => s.params)
  const setParams = useApp((s) => s.setParams)
  const { pr } = useVista()
  const [todos, setTodos] = useState(false)
  const nombres = useMemo(() => {
    const m = new Map<string, { n: number; cat: Map<string, number>; puestos: number }>()
    for (const s of pr.spaces) {
      const e = m.get(s.nombre) ?? { n: 0, cat: new Map(), puestos: 0 }
      e.n++
      e.puestos += s.puestos
      e.cat.set(s.categoria, (e.cat.get(s.categoria) ?? 0) + 1)
      m.set(s.nombre, e)
    }
    return [...m.entries()].map(([nombre, e]) => ({ nombre, n: e.n, puestos: e.puestos, cat: [...e.cat.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '' }))
  }, [pr])
  const relevante = (x: { nombre: string; cat: string }) =>
    todos || p.reglaPuesto[x.nombre] || p.capacidadNombres.includes(x.nombre) || ['Trabajo individual', 'Atención', 'Colaboración', 'Social'].includes(x.cat)
  const lista = nombres.filter(relevante).sort((a, b) => a.cat.localeCompare(b.cat) || b.n - a.n)
  const clase = (n: string): Clase => (p.salas.includes(n) ? 'salas' : p.booths.includes(n) ? 'booths' : p.touchdown.includes(n) ? 'touchdown' : p.comedores.includes(n) ? 'comedores' : '')
  const setClase = (n: string, c: Clase) =>
    setParams((x) => {
      for (const k of ['salas', 'booths', 'touchdown', 'comedores'] as const) x[k] = x[k].filter((y) => y !== n)
      if (c) x[c] = [...x[c], n]
    })
  return (
    <Bloque titulo="Puestos y capacidad por tipo de espacio" nota="Cuántos puestos da cada tipo (Nombre) según su número de asientos, y si sus asientos cuentan como capacidad colaborativa o social.">
      <div className="mb-2">
        <label className="flex items-center gap-2 text-caption">
          <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />
          Mostrar todos los tipos ({nombres.length})
        </label>
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[30rem] text-caption">
        <thead>
          <tr className="text-ink-secondary">
            <th className="py-1 text-left font-medium">Tipo de espacio</th>
            <th className="text-right font-medium">Esp.</th>
            <th className="px-2 text-left font-medium">Puestos</th>
            <th className="text-right font-medium">Σ</th>
            <th className="px-2 text-center font-medium" title="Sus asientos cuentan como capacidad">
              Capacidad
            </th>
            <th className="text-left font-medium">Clase</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-separator">
          {lista.map((x) => (
            <tr key={x.nombre}>
              <td className="py-1">
                <span className="flex items-center gap-1.5" title={x.cat}>
                  <span className="h-2 w-2 shrink-0 rounded-pill" style={{ background: catVar(x.cat) }} aria-hidden />
                  {x.nombre}
                </span>
              </td>
              <td className="num text-right text-ink-secondary">{x.n}</td>
              <td className="px-2">
                <select
                  aria-label={`Puestos de ${x.nombre}`}
                  value={p.reglaPuesto[x.nombre] ?? 'cero'}
                  onChange={(e) =>
                    setParams((y) => {
                      const v = e.target.value as ReglaPuesto
                      if (v === 'cero') delete y.reglaPuesto[x.nombre]
                      else y.reglaPuesto[x.nombre] = v
                    })
                  }
                  className="rounded-control border border-separator bg-panel px-1.5 py-0.5"
                >
                  {REGLAS.map((r) => (
                    <option key={r.v} value={r.v}>
                      {r.l}
                    </option>
                  ))}
                </select>
              </td>
              <td className="num text-right">{fmt(x.puestos)}</td>
              <td className="text-center">
                <input
                  type="checkbox"
                  aria-label={`Capacidad de ${x.nombre}`}
                  checked={p.capacidadNombres.includes(x.nombre)}
                  onChange={() =>
                    setParams((y) => {
                      y.capacidadNombres = y.capacidadNombres.includes(x.nombre) ? y.capacidadNombres.filter((z) => z !== x.nombre) : [...y.capacidadNombres, x.nombre]
                    })
                  }
                  className="h-4 w-4 accent-[var(--ink)]"
                />
              </td>
              <td>
                <select
                  aria-label={`Clase de ${x.nombre}`}
                  value={clase(x.nombre)}
                  onChange={(e) => setClase(x.nombre, e.target.value as Clase)}
                  className="rounded-control border border-separator bg-panel px-1.5 py-0.5"
                >
                  {CLASES.map((c) => (
                    <option key={c.v} value={c.v}>
                      {c.l}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </Bloque>
  )
}

/* ---------------- Personas ---------------- */

function Personas() {
  const p = useApp((s) => s.params)
  const setParams = useApp((s) => s.setParams)
  const { pr } = useVista()
  const alcances = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of pr.people) m.set(x.alcance || '(sin dato)', (m.get(x.alcance || '(sin dato)') ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [pr])
  return (
    <Bloque
      titulo="Personas"
      nota="Criterio de la reunión: se cuentan solo las personas con oficina o lugar de trabajo identificable. Enfermerías y personal de laboratorio sin oficina quedan fuera («Fuera de alcance» en la base)."
    >
      <div className="mb-1 text-caption font-medium">Alcance que cuenta como persona</div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {alcances.map(([a, n]) => (
          <Chip
            key={a}
            on={p.alcanceIncluido.includes(a)}
            count={n}
            onClick={() => setParams((x) => void (x.alcanceIncluido = x.alcanceIncluido.includes(a) ? x.alcanceIncluido.filter((y) => y !== a) : [...x.alcanceIncluido, a]))}
          >
            {a}
          </Chip>
        ))}
      </div>
      <label className="flex items-start gap-2 text-caption">
        <input type="checkbox" checked={p.ligarPorId} onChange={(e) => setParams((x) => void (x.ligarPorId = e.target.checked))} className="mt-[2px] h-4 w-4 accent-[var(--ink)]" />
        <span>
          Ligar por ID de espacio cuando el GUID de la base ya no existe en el modelo
          <span className="block text-ink-secondary">
            Hoy: {fmt(pr.ligas.guid)} por GUID · {fmt(pr.ligas.id)} por ID · {fmt(pr.ligas.sinEspacio)} sin espacio. Útil cuando el modelo se regeneró y los GUID cambiaron.
          </span>
        </span>
      </label>
    </Bloque>
  )
}

/* ---------------- Umbrales y referencias ---------------- */

function Numero({ etiqueta, valor, onChange, paso = 0.05, min = 0 }: { etiqueta: string; valor: number; onChange: (v: number) => void; paso?: number; min?: number }) {
  return (
    <label className="flex items-center justify-between gap-3 text-caption">
      <span>{etiqueta}</span>
      <input
        type="number"
        step={paso}
        min={min}
        value={valor}
        onChange={(e) => {
          const v = parseFloat(e.target.value)
          if (isFinite(v) && v > min) onChange(v)
        }}
        className="num w-20 rounded-control border border-separator bg-panel px-2 py-1 text-right"
      />
    </label>
  )
}

function Refs({ titulo, k, unidad }: { titulo: string; k: 'refDensidad' | 'refColaboracion' | 'refSocial' | 'refAsignacion'; unidad: string }) {
  const lista = useApp((s) => s.params[k])
  const setParams = useApp((s) => s.setParams)
  const upd = (fn: (l: Referencia[]) => Referencia[]) => setParams((x) => void (x[k] = fn(x[k])))
  return (
    <div>
      <div className="mb-1 text-caption font-medium">
        {titulo} <span className="font-normal text-ink-secondary">({unidad})</span>
      </div>
      {lista.map((r, i) => (
        <div key={i} className="mb-1 flex items-center gap-1.5">
          <input
            aria-label="Nombre de la referencia"
            value={r.nombre}
            onChange={(e) => upd((l) => l.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))}
            className="min-w-0 flex-1 rounded-control border border-separator bg-panel px-2 py-0.5 text-caption"
          />
          <input
            aria-label="Valor de la referencia"
            type="number"
            step="0.1"
            value={r.valor}
            onChange={(e) => {
              const v = parseFloat(e.target.value)
              if (isFinite(v)) upd((l) => l.map((x, j) => (j === i ? { ...x, valor: v } : x)))
            }}
            className="num w-16 rounded-control border border-separator bg-panel px-2 py-0.5 text-right text-caption"
          />
          <button aria-label="Quitar referencia" onClick={() => upd((l) => l.filter((_, j) => j !== i))} className="rounded-control p-1 text-ink-secondary hover:bg-hover hover:text-ink">
            <Icon name="close" size={12} />
          </button>
        </div>
      ))}
      <button onClick={() => upd((l) => [...l, { nombre: 'Nueva', valor: 0 }])} className="text-caption font-medium text-ink-secondary hover:text-ink">
        + Agregar
      </button>
    </div>
  )
}

function Umbrales() {
  const p = useApp((s) => s.params)
  const setParams = useApp((s) => s.setParams)
  return (
    <Bloque titulo="Umbrales y referencias">
      <div className="mb-4 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        <Numero etiqueta="Holgura desde 1 :" valor={p.holgura} onChange={(v) => setParams((x) => void (x.holgura = v))} />
        <Numero etiqueta="Presión por debajo de 1 :" valor={p.presion} onChange={(v) => setParams((x) => void (x.presion = v))} />
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <Refs titulo="Densidad" k="refDensidad" unidad="m²/puesto" />
        <Refs titulo="Colaboración" k="refColaboracion" unidad="asientos por puesto" />
        <Refs titulo="Socialización" k="refSocial" unidad="% del área" />
        <Refs titulo="Asignación" k="refAsignacion" unidad="% asignados" />
      </div>
    </Bloque>
  )
}

/* ---------------- Correcciones ---------------- */

function Correcciones() {
  const p = useApp((s) => s.params)
  const setParams = useApp((s) => s.setParams)
  return (
    <Bloque titulo="Correcciones confirmadas" nota="Ajustes al User Text del modelo que el equipo confirmó (traspaso). Desactívalos para ver el dato tal como viene del .3dm.">
      <ul className="space-y-1.5">
        {p.correcciones.map((c, i) => (
          <li key={c.id}>
            <label className="flex items-start gap-2 text-caption">
              <input
                type="checkbox"
                checked={c.activa}
                onChange={(e) => setParams((x) => void (x.correcciones[i].activa = e.target.checked))}
                className="mt-[2px] h-4 w-4 accent-[var(--ink)]"
              />
              <span>
                <b className="font-semibold">{c.id}</b> · {c.nota}
                <span className="block text-ink-secondary">
                  {Object.entries(c.campos)
                    .map(([k, v]) => `${k} = ${v}`)
                    .join(' · ')}
                  {c.tipologia ? ` · Tipología = ${c.tipologia}` : ''}
                </span>
              </span>
            </label>
          </li>
        ))}
        <li>
          <label className="flex items-start gap-2 text-caption">
            <input type="checkbox" checked={p.salasLlenar} onChange={(e) => setParams((x) => void (x.salasLlenar = e.target.checked))} className="mt-[2px] h-4 w-4 accent-[var(--ink)]" />
            <span>
              <b className="font-semibold">Regla de salas</b> · salas sin dueño heredan las vicerrectorías y direcciones de su edificio y nivel
              <span className="block text-ink-secondary">{p.salasLlenarNombres.join(', ')}</span>
            </span>
          </label>
        </li>
      </ul>
    </Bloque>
  )
}

/* ---------------- Validación del área ---------------- */

function ValidacionArea() {
  const { ag } = useVista()
  return (
    <Bloque titulo="Validación del área">
      <p className="text-caption">
        El área de cada espacio es la de su <b className="font-semibold">cara inferior</b> (la huella en planta): se toman las caras horizontales de la malla que miran
        hacia abajo en la cota más baja. No es la suma de todas las caras del sólido.
      </p>
      <div className="formula mt-2 rounded-control bg-panel-sunken px-2 py-1.5 text-ink-secondary">
        huella = {fmt(ag.area, 1)} m² · todas las caras = {fmt(ag.areaCaras, 1)} m² ({ag.area ? fmt(ag.areaCaras / ag.area, 1) : '—'}× la huella)
      </div>
    </Bloque>
  )
}

function ListaTexto({ etiqueta, valor, onChange }: { etiqueta: string; valor: string[]; onChange: (v: string[]) => void }) {
  const [t, setT] = useState(valor.join(', '))
  return (
    <label className="mt-3 block text-caption">
      <span className="mb-1 block">{etiqueta}</span>
      <input
        value={t}
        onChange={(e) => setT(e.target.value)}
        onBlur={() => onChange(t.split(',').map((x) => x.trim()).filter(Boolean))}
        className="w-full rounded-control border border-separator bg-panel px-2 py-1"
      />
    </label>
  )
}


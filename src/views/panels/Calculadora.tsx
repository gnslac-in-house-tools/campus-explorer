// Calculadora: todas las reglas que mueven los KPIs, editables. (La fórmula de cada KPI, escrita y sustituida con los
// valores de la vista, se ve al pasar el puntero sobre su cifra en la franja de KPIs.) Los cambios se guardan en el archivo de proyecto de la carpeta (y se deshacen con Ctrl+Z);
// «Restablecer» vuelve a los valores por defecto. Se abre como ventana emergente con fondo oscuro.
import { useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useVista } from '../../state/derived.ts'
import { tokens } from '../../engine/prepare.ts'
import { useApp } from '../../state/store.ts'
import { CATEGORIAS, type Referencia } from '../../engine/params.ts'
import type { ReglaPuesto } from '../../engine/types.ts'
import { fmt } from '../../engine/format.ts'
import { catVar } from '../colors.ts'
import { Icon } from '../controls.tsx'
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
  return createPortal(
    <div className="fixed inset-0 z-40 flex justify-center bg-black/60 p-4 pt-[6vh]" onClick={(e) => e.target === e.currentTarget && set({ calculadora: false })}>
      <div
        role="dialog"
        aria-modal
        aria-label="Calculadora de KPIs"
        className="sheet-in panel flex h-fit max-h-[88svh] w-[min(46rem,100%)] flex-col overflow-hidden shadow-sheet"
      >
        <header className="flex items-center justify-between gap-3 border-b border-separator px-panel-pad py-3">
          <div>
            <h2 className="text-headline">Calculadora</h2>
            <p className="text-caption text-ink-secondary">
              Las reglas que mueven los KPIs (su fórmula se ve al pasar el puntero sobre cada cifra). Cambia un parámetro y todo se recalcula.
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
          <Categorias />
          <Puestos />
          <Umbrales />
          <Agrupaciones />
          <Correcciones />
          <ValidacionArea />
        </div>
      </div>
    </div>,
    document.body,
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
      <div className="mb-4 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        <Numero etiqueta="Salas pequeñas hasta (asientos)" paso={1} valor={p.tamanoSalas[0]} onChange={(v) => setParams((x) => void (x.tamanoSalas = [Math.round(v), Math.max(Math.round(v), x.tamanoSalas[1])]))} />
        <Numero etiqueta="Salas medianas hasta (asientos)" paso={1} valor={p.tamanoSalas[1]} onChange={(v) => setParams((x) => void (x.tamanoSalas = [Math.min(x.tamanoSalas[0], Math.round(v)), Math.round(v)]))} />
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

/* ---------------- Edificios unidos y grupos de personal ---------------- */

function Agrupaciones() {
  const p = useApp((s) => s.params)
  const setParams = useApp((s) => s.setParams)
  const { pr } = useVista()
  // los valores de «CD Directivo» del modelo (cada uno por separado, aunque un espacio traiga varios)
  const valores = useMemo(() => {
    const v = new Set<string>()
    for (const s of pr.spaces) for (const t of tokens(s.cdDirectivo)) if (!['Por validar', 'No aplica', 'Compartido'].includes(t)) v.add(t)
    return [...v].sort((a, b) => a.localeCompare(b, 'es'))
  }, [pr])
  const [unidos, setUnidos] = useState(p.edificiosUnidos.map((g) => g.join(', ')).join('; '))
  return (
    <Bloque titulo="Edificios unidos y grupos" nota="Edificios que cuentan como uno solo en la vista y en las métricas, y el grupo de personal de cada CD Directivo (color «Grupo»).">
      <label className="block text-caption">
        <span className="mb-1 block">Edificios unidos (separa los grupos con «;», p. ej. «5, 6»)</span>
        <input
          value={unidos}
          onChange={(e) => setUnidos(e.target.value)}
          onBlur={() =>
            setParams(
              (x) =>
                void (x.edificiosUnidos = unidos
                  .split(';')
                  .map((g) => g.split(',').map((e) => e.trim()).filter(Boolean))
                  .filter((g) => g.length > 1)),
            )
          }
          className="w-full rounded-control border border-separator bg-panel px-2 py-1"
        />
      </label>
      <div className="mt-3 text-caption">
        <span className="mb-1 block">Grupo de cada CD Directivo (vacío: «Otros»)</span>
        <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
          {valores.map((v) => (
            <label key={v} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">{v}</span>
              <input
                aria-label={`Grupo de ${v}`}
                defaultValue={p.gruposPorCd[v] ?? ''}
                onBlur={(e) => {
                  const g = e.target.value.trim()
                  setParams((x) => {
                    const m = { ...x.gruposPorCd }
                    if (g) m[v] = g
                    else delete m[v]
                    x.gruposPorCd = m
                  })
                }}
                className="w-44 rounded-control border border-separator bg-panel px-2 py-0.5"
              />
            </label>
          ))}
        </div>
      </div>
      <ListaTexto
        etiqueta="Tipos de espacio de todos los grupos («Compartidos» en el color «Grupo» y en «Empleados»; separa con comas)"
        valor={p.compartidosPorNombre ?? []}
        onChange={(v) => setParams((x) => void (x.compartidosPorNombre = v))}
      />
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


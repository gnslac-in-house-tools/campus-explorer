// Panel de la pestaña Modelo: ficha del espacio elegido (solo en pantallas chicas; en escritorio flota sobre el visor), Stats (treemap, donut o barras con drill), referencias y
// edificio × nivel.
import { useMemo, useState } from 'react'
import { useVista } from '../../state/derived.ts'
import { useApp } from '../../state/store.ts'
import { fmt } from '../../engine/format.ts'
import { edificioNivel, type Celda } from '../../engine/metrics.ts'
import { ordenEdificios, ordenNivel, type Referencia } from '../../engine/params.ts'
import { nombreEdificio } from '../colors.ts'
import { Icon, Section, Selector } from '../controls.tsx'
import { Stats } from './Stats.tsx'
import { FichaPanel } from '../FichaEspacio.tsx'

export function ModeloPanel() {
  return (
    <>
      <FichaPanel />
      <Alerta />
      <Stats />
      <Referencias />
      <EdificioNivel />
    </>
  )
}

/* ---------------- Alerta ---------------- */

function Alerta() {
  const { ag } = useVista()
  if (!ag.alertas.length) return null
  return (
    <div role="status" className="mx-panel-pad mt-3 flex gap-2 rounded-control bg-earth-soft px-3 py-2 text-caption">
      <span className="mt-[1px] text-earth">
        <Icon name="alert" size={14} />
      </span>
      <span>
        <b className="font-semibold">Espacios con personas y sin puestos</b> (asientos por validar):{' '}
        {ag.alertas.map((s, i) => (
          <span key={s.guid}>
            {i > 0 && ' · '}
            <button className="font-medium underline underline-offset-2" onClick={() => useApp.getState().set({ seleccion: s.guid })}>
              {s.id}
            </button>{' '}
            ({s.nCuarto} pers.)
          </span>
        ))}
      </span>
    </div>
  )
}

/* ---------------- Referencias (bullet charts) ---------------- */

function Bullet({ label, formula, valor, texto, unidad, max, refs, fmtRef, banda }: {
  label: string
  formula: string
  valor: number | null
  texto: string
  unidad: string
  max: number
  refs: Referencia[]
  fmtRef: (v: number) => string
  banda?: [number, number]
}) {
  const x = (v: number) => `${Math.min(100, Math.max(0, (100 * v) / max))}%`
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-label font-semibold">{label}</span>
        <span className="num text-headline">
          {texto} <span className="text-caption font-normal text-ink-secondary">{unidad}</span>
        </span>
      </div>
      <div className="formula mb-1.5 text-ink-secondary">{formula}</div>
      <div className="relative h-3" role="img" aria-label={`${label}: ${texto} contra ${refs.map((r) => `${r.nombre} ${fmtRef(r.valor)}`).join(', ')}`}>
        <div className="absolute inset-y-[4px] left-0 right-0 rounded-pill bg-fill" />
        {banda && <div className="absolute inset-y-[2px] rounded-[2px] bg-grid-soft" style={{ left: x(banda[0]), width: `calc(${x(banda[1])} - ${x(banda[0])})` }} />}
        {valor != null && <div className="absolute inset-y-[4px] left-0 rounded-r-bar bg-ink" style={{ width: x(valor) }} />}
        {refs.map((r) => (
          <span key={r.nombre} className="absolute top-0 h-3 w-[2px] rounded-pill bg-ink-secondary" style={{ left: `calc(${x(r.valor)} - 1px)` }} />
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 text-caption text-ink-secondary">
        {refs.map((r) => (
          <span key={r.nombre}>
            {r.nombre} <span className="num">{fmtRef(r.valor)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

function Referencias() {
  const { ag, kpis } = useVista()
  const p = useApp((s) => s.params)
  const filtrado = useApp((s) => Object.values(s.filtros).some((f) => f.length) || !!s.busqueda || s.soloVerificados)
  return (
    <Section title="Referencias" id="h-ref" aside={<span className="text-caption text-ink-secondary">{filtrado ? 'vista filtrada' : 'todo el campus'}</span>}>
      <div className="divide-y divide-separator">
        <Bullet
          label={kpis.densTotal.label}
          formula={ag.densUtil ? 'área útil ÷ puestos (por edificio y nivel)' : `área ${p.catDensidadTotal.join(' + ')} ÷ puestos`}
          valor={kpis.densTotal.value}
          texto={kpis.densTotal.display}
          unidad="m²/puesto"
          max={35}
          refs={p.refDensidad}
          fmtRef={(v) => fmt(v)}
        />
        <Bullet
          label="Colaboración"
          formula="asientos colaborativos por puesto"
          valor={kpis.colab.value}
          texto={kpis.colab.display}
          unidad="puesto : asiento"
          max={2}
          refs={p.refColaboracion}
          fmtRef={(v) => `1 : ${fmt(v, 1)}`}
          banda={[Math.min(...p.refColaboracion.map((r) => r.valor)), Math.max(...p.refColaboracion.map((r) => r.valor))]}
        />
        <Bullet
          label="Socialización"
          formula={`área ${p.catSocial.join(' + ')} ÷ área programada`}
          valor={kpis.social.value}
          texto={`${kpis.social.display} %`}
          unidad="del área"
          max={40}
          refs={p.refSocial}
          fmtRef={(v) => `${fmt(v)} %`}
        />
        <Bullet
          label="Asignación"
          formula="asignados ÷ (asignados + flotantes)"
          valor={kpis.asig.value}
          texto={`${kpis.asig.display} %`}
          unidad="asignados"
          max={100}
          refs={p.refAsignacion}
          fmtRef={(v) => `${fmt(v)} %`}
        />
        <Bullet
          label="Persona : puesto"
          formula="personas en workspace : puestos"
          valor={ag.puestos ? ag.pInd / ag.puestos : null}
          texto={kpis.ppp.display}
          unidad={kpis.ppp.estadoTexto ?? ''}
          max={2}
          refs={[
            { nombre: 'holgura desde', valor: 1 / p.holgura },
            { nombre: 'presión desde', valor: 1 / p.presion },
          ]}
          fmtRef={(v) => `1 : ${fmt(1 / v, 2)}`}
        />
      </div>
      <p className="mt-2 text-caption text-ink-tertiary">
        {ag.densUtil
          ? 'La densidad usa el área útil por nivel; las referencias son en área bruta: compárense con cuidado.'
          : 'Las referencias de densidad son en área bruta; la del modelo es neta: no son directamente comparables.'}
      </p>
    </Section>
  )
}

/* ---------------- Edificio × nivel ---------------- */

const METRICAS: { k: string; l: string; v: (c: Celda) => number | null; t: (c: Celda) => string }[] = [
  { k: 'm2', l: 'm²', v: (c) => c.area, t: (c) => fmt(c.area) },
  { k: 'pu', l: 'Puestos', v: (c) => c.puestos, t: (c) => fmt(c.puestos) },
  { k: 'per', l: 'Personas', v: (c) => c.personas, t: (c) => fmt(c.personas) },
  { k: 'dens', l: 'm²/puesto', v: (c) => (c.puestos ? c.area / c.puestos : null), t: (c) => (c.puestos ? fmt(c.area / c.puestos, 1) : '—') },
  // persona : puesto: en la celda solo la x de «1 : x» (el «1 :» partía las celdas en dos renglones); va en la nota
  { k: 'ppp', l: 'Persona : puesto', v: (c) => (c.puestos ? c.pInd / c.puestos : null), t: (c) => (c.puestos && c.pInd ? fmt(c.puestos / c.pInd, 1) : '—') },
  { k: 'flot', l: '% flot.', v: (c) => (c.personas ? (100 * c.flotantes) / c.personas : null), t: (c) => (c.personas ? `${fmt((100 * c.flotantes) / c.personas)}%` : '—') },
]

/** Solo si la carpeta trae el Excel de área útil (es por nivel completo: en un nivel partido por un filtro, «—»). */
const utilDe = (c: Celda) => (c.parcial ? null : c.util)
const METRICAS_UTIL: typeof METRICAS = [
  { k: 'util', l: 'Área útil', v: utilDe, t: (c) => (utilDe(c) == null ? '—' : fmt(utilDe(c)!)) },
  {
    k: 'dutil',
    l: 'Útil/puesto',
    v: (c) => (utilDe(c) != null && c.puestosUtil ? utilDe(c)! / c.puestosUtil : null),
    t: (c) => (utilDe(c) != null && c.puestosUtil ? fmt(utilDe(c)! / c.puestosUtil, 1) : '—'),
  },
]

function EdificioNivel() {
  const { vis, pr, grupos, util } = useVista()
  const p = useApp((s) => s.params)
  const [m, setM] = useState('m2')
  const set = useApp((s) => s.set)
  const setFiltro = useApp((s) => s.setFiltro)
  const { G, T, niveles } = useMemo(() => edificioNivel(vis, pr.people, p, grupos, util), [vis, pr, p, grupos, util])
  const metricas = util ? [...METRICAS, ...METRICAS_UTIL] : METRICAS
  const met = metricas.find((x) => x.k === m) ?? metricas[0]
  const cols = [...niveles.keys()].sort((a, b) => ordenNivel(a) - ordenNivel(b) || a.localeCompare(b))
  const filas = [...T.keys()].sort(ordenEdificios)
  const vals = [...G.values()].map(met.v).filter((x): x is number => x != null && isFinite(x))
  const mx = Math.max(...vals, 0)
  const paso = (v: number | null) => (v == null || !mx ? 0 : Math.min(5, Math.ceil((5 * Math.max(0, v)) / mx)))
  return (
    <Section
      title="Edificio × nivel"
      id="h-edn"
      aside={<Selector etiqueta="Métrica" label="Métrica de la tabla" value={m} onChange={setM} options={metricas.map((x) => ({ value: x.k, label: x.l }))} />}
    >
      <div className="overflow-x-auto">
        <table className="num w-full border-separate border-spacing-[2px] whitespace-nowrap text-caption">
          <thead>
            <tr>
              <th className="text-left font-medium text-ink-secondary">Edificio</th>
              {cols.map((c) => (
                <th key={c} className="px-1 font-medium text-ink-secondary">
                  {c}
                </th>
              ))}
              <th className="px-1 font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((b) => (
              <tr key={b}>
                <td className="whitespace-nowrap pr-2 font-medium">{nombreEdificio(b)}</td>
                {cols.map((c) => {
                  const x = G.get(`${b}|${c}`)
                  if (!x) return <td key={c} />
                  const st = paso(met.v(x))
                  return (
                    <td key={c} className="p-0">
                      <button
                        className="w-full rounded-[4px] px-1 py-1 text-center hover:ring-1 hover:ring-ink"
                        style={{ background: `var(--seq-${st})`, color: `var(--seq-ink-${st})` }}
                        title={`${nombreEdificio(b)} · ${c}\n${met.l}: ${met.t(x)}\n${fmt(x.espacios)} espacios · ${fmt(x.area)} m² · ${fmt(x.puestos)} puestos · ${fmt(x.personas)} personas\nClic: ver la planta`}
                        onClick={() => {
                          useApp.getState().enfocar(b)
                          setFiltro('nivel', [c])
                          const v = useApp.getState().vista
                          set({ planta: { edificio: b, nivel: c }, vista: v === 'planta' ? 'planta' : 'dividida' })
                        }}
                      >
                        {met.t(x)}
                      </button>
                    </td>
                  )
                })}
                <td className="px-1 text-center font-semibold">{met.t(T.get(b)!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-caption text-ink-tertiary">
        {m === 'ppp' ? 'Cada celda es la x de 1 persona : x puestos; más intenso = más personas por puesto.' : 'Más intenso = valor más alto.'}
        {m === 'util' || m === 'dutil' ? ' El área útil es por nivel completo: con filtros que parten un nivel, «—».' : ''} Clic en una celda: filtra ese nivel y abre su planta.
      </p>
    </Section>
  )
}

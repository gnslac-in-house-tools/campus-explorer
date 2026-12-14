// Panel de la pestaña «Recorridos», al estilo del Campus Access Explorer: accesibilidad peatonal a espacios y
// servicios. Arriba los controles (edificio, umbral, isócronas, servicios visibles) y cinco vistas:
// - Explorar edificio: categorías accesibles al umbral y el servicio más cercano de cada una (o todas las opciones).
// - Matriz: el destino más cercano por categoría para cada edificio.
// - Hallazgos: rankings por indicador, perfil del edificio, fortalezas y oportunidades.
// - Oportunidades: servicios nuevos hipotéticos (opciones A, B y C) según las deficiencias de cada umbral.
// - Método y datos: reglas, supuestos editables y la simulación (apagar o agregar destinos); todo se guarda en los
//   parámetros del proyecto (Ctrl+Z deshace).
import { useState, type ReactNode } from 'react'
import { useApp } from '../../state/store.ts'
import { nombreSitio, oportunidadesDe, unidadElegida, useAccesibilidad, useSelRecorrido, type Vista } from '../../state/recorridos.ts'
import { TIPOS, nombreTipo, recorridosDe, type Grupo, type ParamsRecorridos } from '../../engine/recorridos.ts'
import {
  accesibles,
  bandaT,
  CAT,
  cambioRanking,
  categoriaDe,
  dentro,
  desdeAcceso,
  esFila,
  evaluables,
  filasDe,
  glifoDe,
  hallazgos,
  indicadores,
  isocrona,
  mejor,
  OPCIONES,
  ranking,
  UMBRALES,
  type Accesibilidad,
  type Cat,
  type Fila,
  type Tarjeta,
  type Unidad,
} from '../../engine/accesibilidad.ts'
import { CARGA_DE_ENTRADAS } from '../../io/embebido.ts'
import { Icon, Section, Segmented } from '../controls.tsx'
import { BANDA, ChipMin, GlifoSvg, Insignia, metros, min1, min2, NUEVO } from '../recorridos/estilo.tsx'

/** Cambia los parámetros de recorridos del proyecto. */
function cambiar(fn: (p: ParamsRecorridos) => void) {
  useApp.getState().setParams((p) => {
    const r = recorridosDe(p.recorridos)
    fn(r)
    p.recorridos = r
  })
}

const VISTAS: { value: Vista; label: string }[] = [
  { value: 'exp', label: 'Explorar' },
  { value: 'mat', label: 'Matriz' },
  { value: 'hal', label: 'Hallazgos' },
  { value: 'opp', label: 'Oportunidades' },
  { value: 'met', label: 'Método' },
]

const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-MX', { minimumFractionDigits: 1 })

export function RecorridosPanel() {
  const a = useAccesibilidad()
  const vista = useSelRecorrido((s) => s.vista)
  if (!a) return <SinRecorridos />
  return (
    <>
      <Controles a={a} />
      <div className="px-panel-pad pb-4">
        {vista === 'exp' && <Explorar a={a} />}
        {vista === 'mat' && <Matriz a={a} />}
        {vista === 'hal' && <Hallazgos a={a} />}
        {vista === 'opp' && <Oportunidades a={a} />}
        {vista === 'met' && <Metodo a={a} />}
      </div>
    </>
  )
}

function SinRecorridos() {
  return (
    <Section title="Recorridos">
      <p className="text-label">Esta carpeta no trae recorridos.</p>
      <p className="mt-2 text-caption text-ink-secondary">
        {CARGA_DE_ENTRADAS
          ? 'Conecta el modelo de distancias en Carpeta → Archivos de entrada → «Distancias y circulación». La app lee sus puntos y su red peatonal y los guarda como recorridos.json en la carpeta (eso es lo que viaja en el HTML).'
          : 'Se agregan en desarrollo, desde el modelo de distancias.'}
      </p>
    </Section>
  )
}

// ---------------------------------------------------------------- piezas

function Tarjeta({ children, className = '', onClick, on }: { children: ReactNode; className?: string; onClick?: () => void; on?: boolean }) {
  return (
    <div
      onClick={onClick}
      className={`mb-3 rounded-[10px] border bg-panel px-3.5 py-3 ${on ? 'border-[#3E63DD] shadow-[inset_0_0_0_1px_#3E63DD]' : 'border-separator'} ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {children}
    </div>
  )
}
const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-2 text-label font-semibold">{children}</h3>
const Nota = ({ children, className = '' }: { children: ReactNode; className?: string }) => <p className={`text-caption text-ink-secondary ${className}`}>{children}</p>
const Aviso = ({ children }: { children: ReactNode }) => (
  <span className="my-1 inline-block rounded-[5px] border border-dashed border-ink-tertiary bg-panel-sunken px-2 py-0.5 text-[11.5px] font-semibold">{children}</span>
)

function Select<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="min-w-0 max-w-full rounded-control border border-separator bg-panel px-2 py-1 text-label"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

// ---------------------------------------------------------------- controles

function Controles({ a }: { a: Accesibilidad }) {
  const s = useSelRecorrido()
  const u = unidadElegida(a, s.unidad)
  return (
    <div className="sticky top-[var(--alto-barra-visor)] z-10 border-b border-separator bg-panel px-panel-pad pb-2 pt-3">
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 text-caption text-ink-secondary ${s.vista === 'opp' ? 'hidden' : ''}`}>
        {s.vista !== 'opp' && (
          <label className="flex min-w-0 items-center gap-1.5">
            Edificio
            <Select
              label="Edificio"
              value={u?.k ?? ''}
              onChange={(v) => s.set({ unidad: v, sel: null })}
              options={a.unidades.map((x) => ({ value: x.k, label: `${x.nombre}${isocrona(a, x) ? '' : ' · Sin datos'}` }))}
            />
          </label>
        )}
        {s.vista !== 'opp' && (
          <span className="flex items-center gap-1.5">
            Umbral
            <Segmented label="Umbral" size="sm" value={String(s.umbral)} onChange={(v) => s.set({ umbral: +v })} options={UMBRALES.map((t) => ({ value: String(t), label: `${t} min` }))} />
          </span>
        )}
        {(s.vista === 'exp' || s.vista === 'hal' || s.vista === 'met') && (
          <>
            <span className="flex items-center gap-1.5">
              Isócronas
              <Segmented label="Isócronas" size="sm" value={s.iso} onChange={(v) => s.set({ iso: v })} options={[{ value: 'full', label: 'Completa' }, { value: 'thr', label: 'Hasta el umbral' }]} />
            </span>
            <span className="flex items-center gap-1.5">
              Servicios
              <Segmented label="Servicios visibles" size="sm" value={s.vis} onChange={(v) => s.set({ vis: v, sel: null })} options={[{ value: 'near', label: 'Más cercanos' }, { value: 'all', label: 'Todas las opciones' }]} />
            </span>
          </>
        )}
      </div>
      {s.vis === 'all' && s.vista === 'exp' && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {a.cats.map((c) => {
            const on = !s.ocultas.includes(c)
            return (
              <button
                key={c}
                aria-pressed={on}
                onClick={() => s.set({ ocultas: on ? [...s.ocultas, c] : s.ocultas.filter((x) => x !== c) })}
                className={`pressable inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-caption ${on ? 'border-ink bg-ink text-on-ink' : 'border-separator bg-panel'}`}
              >
                <GlifoSvg g={CAT[c].glifo} size={13} />
                {CAT[c].plural}
              </button>
            )
          })}
        </div>
      )}
      <div role="tablist" aria-label="Vistas de recorridos" className={`flex flex-wrap gap-x-0.5 ${s.vista === 'opp' ? '' : 'mt-2.5 border-t border-separator pt-1'}`}>
        {VISTAS.map((v) => {
          const on = v.value === s.vista
          return (
            <button
              key={v.value}
              role="tab"
              aria-selected={on}
              onClick={() => s.set({ vista: v.value, sel: null, matC: null })}
              className={`pressable relative px-2 py-1.5 text-caption font-medium ${on ? 'text-ink' : 'text-ink-secondary hover:text-ink'}`}
            >
              {v.label}
              {on && <span aria-hidden className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-pill bg-ink" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function SinDatos({ u }: { u: Unidad }) {
  return (
    <Tarjeta>
      <h2 className="font-display mb-1 text-headline">{u.nombre}</h2>
      <Nota>
        <b className="text-ink">Sin datos</b> como origen: su punto no está conectado a la red peatonal del modelo de distancias.
      </Nota>
    </Tarjeta>
  )
}

// ---------------------------------------------------------------- 1 · explorar

function Explorar({ a }: { a: Accesibilidad }) {
  const s = useSelRecorrido()
  const u = unidadElegida(a, s.unidad)
  if (!u) return null
  if (!isocrona(a, u)) return <SinDatos u={u} />
  const th = s.umbral
  const ev = evaluables(a, u)
  const acc = accesibles(a, u, th)
  const pct = ev.length ? Math.round((acc.length / ev.length) * 100) : 0
  const sinEv = a.cats.length - ev.length
  const bases = u.ids.map((id) => a.res.bases.find((b) => b.id === id)!)
  const R = filasDe(a, u)
  const fila = (f: Fila, extra?: ReactNode) => (
    <FilaServicio key={f.destino.id} a={a} u={u} f={f} extra={extra} on={s.sel === f.destino.id} indiv={s.indiv} onClick={() => s.set({ sel: s.sel === f.destino.id ? null : f.destino.id })} />
  )
  return (
    <>
      <Tarjeta>
        <h2 className="mb-0.5 text-headline">{u.nombre}</h2>
        <Nota>
          {bases[0]?.attrs.POBLACION || '—'} · nivel de trabajo {bases.map((b) => (b.nivel === null ? 'sin registrar' : b.nivel)).join(' y ')}
          {u.ids.length > 1 ? ` · promedio simple de ${bases.map((b) => b.nombre).join(' y ')}` : ''}
        </Nota>
        {desdeAcceso(a, u) && <Aviso>Tiempo desde acceso · sin circulación vertical de origen</Aviso>}
        <div className="mb-2 mt-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[12px] font-semibold tracking-[.06em]">SERVICIOS ACCESIBLES A {th} MINUTOS</span>
          <span className="whitespace-nowrap rounded-pill border border-separator px-2 py-0.5 text-[11.5px] text-ink-secondary" title={`Categorías con al menos un destino a ≤ ${th} min ÷ categorías evaluables`}>
            {acc.length} de {ev.length} · {pct}%{sinEv ? ` · ${sinEv} sin evaluar` : ''}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {a.cats.map((c) => {
            const b = mejor(a, u, c)
            const st = !b ? -1 : dentro(b.tot, th) ? bandaT(b.tot) : 0
            const on = !!b && s.sel === b.destino.id
            return (
              <button
                key={c}
                disabled={!b}
                aria-pressed={on}
                title={b ? `${b.destino.nombre} · ${nombreSitio(a, b.destino.edificio)}` : 'Sin datos'}
                onClick={() => b && s.set({ sel: on ? null : b.destino.id })}
                className={`flex min-h-[44px] flex-col items-center gap-0.5 rounded-[9px] border bg-panel px-1 pb-1.5 pt-2 text-center hover:bg-hover ${on ? 'border-ink shadow-[inset_0_0_0_1px_var(--ink)]' : 'border-separator'}`}
              >
                <Insignia g={CAT[c].glifo} b={st} />
                <span className={`mt-0.5 text-[11px] font-semibold leading-tight ${st === 0 ? 'text-ink-secondary' : ''}`}>{CAT[c].nombre}</span>
                <span className={`num whitespace-nowrap text-[12px] font-bold ${st === 0 ? 'text-ink-secondary' : ''}`}>{b ? `${min1(b.tot)} min` : 'Sin datos'}</span>
                {b?.enSitio && <span className="-mt-0.5 text-[10px] font-semibold">en sitio</span>}
                <span className="text-[10px] text-ink-secondary">{!b ? '—' : st > 0 ? 'Dentro del umbral' : 'Fuera del umbral'}</span>
              </button>
            )
          })}
        </div>
        {u.ids.length > 1 && (
          <button
            aria-pressed={s.indiv}
            onClick={() => s.set({ indiv: !s.indiv })}
            className={`pressable mt-2 rounded-pill border px-2.5 py-1 text-caption ${s.indiv ? 'border-ink bg-ink text-on-ink' : 'border-separator'}`}
          >
            Ver valores individuales de {bases.map((b) => b.nombre).join(' y ')}
          </button>
        )}
      </Tarjeta>
      <Tarjeta>
        <H3>
          {s.vis === 'near' ? 'Más cercano por categoría' : 'Todas las opciones'} <span className="font-normal text-ink-secondary">· clic para ver la ruta</span>
        </H3>
        <ul>
          {s.vis === 'near'
            ? a.cats.map((c) => {
                const b = mejor(a, u, c)
                if (!b) return null
                let extra: ReactNode = null
                if (c === 'HEALTH') {
                  const o = R.filter((f): f is Fila => esFila(f) && f.cat === 'HEALTH' && f.destino.id !== b.destino.id).sort((p, q) => p.tot - q.tot)[0]
                  if (o) extra = <span className="text-ink-secondary"> · otra: {o.destino.nombre} {min1(o.tot)} min</span>
                }
                return fila(b, extra)
              })
            : a.cats
                .filter((c) => !s.ocultas.includes(c))
                .map((c) => (
                  <li key={c}>
                    <div className="pb-0.5 pt-2 text-caption font-semibold">{CAT[c].plural}</div>
                    <ul>
                      {R.filter((f): f is Fila => esFila(f) && f.cat === c)
                        .sort((p, q) => p.tot - q.tot)
                        .map((f) => fila(f))}
                      {R.filter((f) => !esFila(f) && f.cat === c).map((f) => (
                        <li key={f.destino.id} className="flex items-center gap-2 border-b border-separator py-1.5 text-caption">
                          <GlifoSvg g={glifoDe(f.destino)} size={13} />
                          <span className="min-w-0 flex-1 truncate">{f.destino.nombre}</span>
                          <ChipMin t={null} />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
        </ul>
        <Nota className="mt-1.5">«Más cercano» = menor tiempo total sin redondear. Todas las rutas se calculan con la red del modelo de distancias.</Nota>
      </Tarjeta>
    </>
  )
}

function FilaServicio({ a, u, f, extra, on, indiv, onClick }: { a: Accesibilidad; u: Unidad; f: Fila; extra?: ReactNode; on: boolean; indiv: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className={`flex w-full items-center gap-2 border-b border-separator px-1 py-1.5 text-left text-caption hover:bg-hover ${on ? 'bg-hover shadow-[inset_3px_0_0_var(--ink)]' : ''}`}>
        <GlifoSvg g={glifoDe(f.destino)} size={13} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">
            {f.destino.nombre}
            {extra}
          </span>
          <span className="block truncate text-ink-secondary">{nombreSitio(a, f.destino.edificio)}</span>
        </span>
        <ChipMin t={f.tot} enSitio={f.enSitio} />
        <span className="num w-12 shrink-0 text-right text-ink-secondary">{f.enSitio ? 'en sitio' : `${metros(f.dist)} m`}</span>
      </button>
      {indiv &&
        f.partes?.map((p, i) => (
          <div key={i} className="flex items-center gap-2 border-b border-separator py-1 pl-6 pr-1 text-caption text-ink-secondary">
            <span className="min-w-0 flex-1 truncate">{a.res.bases.find((b) => b.id === u.ids[i])?.nombre}</span>
            <span className="num">{min2(p.tot)} min</span>
            <span className="num w-12 text-right">{p.enSitio ? 'en sitio' : `${metros(p.dist)} m`}</span>
          </div>
        ))}
    </li>
  )
}

// ---------------------------------------------------------------- 2 · matriz

function Matriz({ a }: { a: Accesibilidad }) {
  const s = useSelRecorrido()
  const u = unidadElegida(a, s.unidad)
  return (
    <>
      <Tarjeta>
        <H3>Destino más cercano por categoría</H3>
        <Nota>Una fila por edificio; los unidos, con el promedio simple. Clic en una fila para su isócrona; en una celda para la ruta.</Nota>
        <div className="mt-2 overflow-x-auto">
          <table className="min-w-[760px] border-separate border-spacing-[3px] text-[11.5px]">
            <thead>
              <tr className="text-ink-secondary">
                <th className="px-1 text-left font-medium">Edificio</th>
                {a.cats.map((c) => (
                  <th key={c} className="px-1 text-left font-medium">
                    <GlifoSvg g={CAT[c].glifo} size={13} /> {CAT[c].nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.unidades.map((v) => {
                const on = v.k === u?.k
                const hay = !!isocrona(a, v)
                return (
                  <tr key={v.k}>
                    <td
                      onClick={() => s.set({ unidad: v.k, matC: null, sel: null })}
                      className={`cursor-pointer whitespace-nowrap rounded-[6px] bg-panel-sunken px-1.5 py-1.5 align-top font-semibold ${on ? 'shadow-[inset_3px_0_0_var(--ink)]' : ''}`}
                    >
                      {v.nombre}
                      {desdeAcceso(a, v) && <span className="block font-normal text-ink-secondary">desde acceso</span>}
                    </td>
                    {a.cats.map((c) => {
                      const r = hay ? mejor(a, v, c) : null
                      if (!r)
                        return (
                          <td key={c} className="rounded-[6px] border border-dashed border-separator px-1.5 py-1.5 align-top text-ink-secondary">
                            Sin datos
                          </td>
                        )
                      const b = bandaT(r.tot)
                      const elegida = on && s.matC === c
                      const titulo = r.partes
                        ? r.partes.map((p, i) => `${a.res.bases.find((x) => x.id === v.ids[i])?.nombre}: ${p.destino.nombre} ${min2(p.tot)} min`).join(' · ')
                        : `${min2(r.tot)} min sin redondear · ${r.enSitio ? 'en el mismo edificio' : `${metros(r.dist)} m`}`
                      return (
                        <td
                          key={c}
                          title={titulo}
                          onClick={() => s.set({ unidad: v.k, matC: c })}
                          className="cursor-pointer rounded-[6px] px-1.5 py-1.5 align-top leading-tight"
                          style={{ background: BANDA[b], color: b === 1 || b === 5 ? '#fff' : '#1b1b1b', outline: elegida ? '2px solid var(--ink)' : undefined, outlineOffset: -2 }}
                        >
                          {r.destino.nombre}
                          <small className="block text-[12px] font-bold">
                            {min1(r.tot)} min{r.partes ? ' (prom.)' : ''}
                            {r.enSitio ? ' · en sitio' : ''}
                          </small>
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <Nota className="mt-2">«desde acceso»: el edificio no tiene nivel de trabajo registrado, así que sus tiempos no incluyen la bajada desde un puesto.</Nota>
      </Tarjeta>
      {u && u.ids.length > 1 && (
        <Tarjeta>
          <H3>{u.nombre} · desglose</H3>
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="text-ink-secondary">
                  <th className="border-b border-separator py-1 text-left font-medium">Categoría</th>
                  {u.ids.map((id) => (
                    <th key={id} className="border-b border-separator py-1 text-right font-medium">
                      {a.res.bases.find((b) => b.id === id)?.nombre}
                    </th>
                  ))}
                  <th className="border-b border-separator py-1 text-right font-medium">Promedio</th>
                </tr>
              </thead>
              <tbody>
                {a.cats.map((c) => {
                  const r = mejor(a, u, c)
                  if (!r) return null
                  return (
                    <tr key={c}>
                      <td className="border-b border-separator py-1">{CAT[c].nombre}</td>
                      {r.partes?.map((p, i) => (
                        <td key={i} className="num border-b border-separator py-1 text-right">
                          {p.destino.nombre} · {min2(p.tot)}
                        </td>
                      ))}
                      <td className="border-b border-separator py-1 text-right">
                        <ChipMin t={r.tot} enSitio={r.enSitio} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      )}
    </>
  )
}

// ---------------------------------------------------------------- 3 · hallazgos

function Hallazgos({ a }: { a: Accesibilidad }) {
  const s = useSelRecorrido()
  const th = s.umbral
  const u = unidadElegida(a, s.unidad)
  const inds = indicadores(a)
  const rk = inds.find((x) => x.k === s.rk) ?? inds[0]
  const vals = ranking(a, rk, th)
  const mx = rk.max ? rk.max(a) : Math.max(...vals.map((o) => o.x), rk.tiempo ? 8 : 1)
  const sinDatos = a.unidades.filter((v) => !isocrona(a, v))
  return (
    <>
      <Tarjeta>
        <div className="mb-1.5">
          <Select label="Indicador" value={rk.k} onChange={(v) => s.set({ rk: v })} options={inds.map((x) => ({ value: x.k, label: x.nombre }))} />
        </div>
        <Nota>
          <b className="text-ink">{rk.nombre}</b> · {rk.desc(th)}
        </Nota>
        <div className="mt-2 flex flex-col gap-0.5">
          {vals.map((o, i) => (
            <button
              key={o.u.k}
              onClick={() => s.set({ unidad: o.u.k, sel: null })}
              className={`grid grid-cols-[minmax(0,8.5em)_minmax(0,1fr)_5em] items-center gap-2 rounded-[5px] px-1 py-1 text-left text-caption hover:bg-hover ${o.u.k === u?.k ? 'bg-hover shadow-[inset_3px_0_0_var(--ink)]' : ''}`}
            >
              <span className="truncate">
                <span className="text-ink-secondary">{i + 1}</span> {o.u.nombre}
                {desdeAcceso(a, o.u) ? <span className="text-ink-secondary"> †</span> : null}
              </span>
              <span className="relative h-3 rounded-[2px] bg-panel-sunken">
                <i className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${Math.max(2, (o.x / mx) * 100)}%`, background: rk.tiempo ? BANDA[bandaT(o.x)] : 'var(--ink)' }} />
                {rk.tiempo && <b className="absolute -bottom-[3px] -top-[3px] border-l-[1.5px] border-dashed border-ink" style={{ left: `${Math.min(th / mx, 1) * 100}%` }} />}
              </span>
              <span className="num whitespace-nowrap text-right font-semibold">{rk.tiempo ? `${min1(o.x)} min` : (rk.fmt?.(o.x, a, o.u) ?? o.x)}</span>
            </button>
          ))}
        </div>
        <Nota className="mt-1.5">
          {rk.tiempo ? `Color por intervalo de caminabilidad; línea: umbral de ${th} min. ` : ''}
          {sinDatos.length ? `Sin datos: ${sinDatos.map((v) => v.nombre).join(', ')}. ` : ''}† Tiempo desde acceso · sin circulación vertical de origen.
        </Nota>
      </Tarjeta>
      {u && isocrona(a, u) ? <PerfilYHallazgos a={a} u={u} th={th} /> : u ? <SinDatos u={u} /> : null}
    </>
  )
}

function PerfilYHallazgos({ a, u, th }: { a: Accesibilidad; u: Unidad; th: number }) {
  const s = useSelRecorrido()
  const mx = 10
  const { fortalezas, oportunidades } = hallazgos(a, u, th)
  const tarjeta = (x: Tarjeta, i: number) => (
    <div key={i} className="flex items-start gap-2 rounded-[8px] border border-separator px-2 py-1.5 text-caption leading-snug">
      {x.glifo ? (
        <Insignia g={x.glifo} b={x.banda} size={28} />
      ) : (
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-panel-sunken text-[12px] font-bold">{x.banda === 1 ? '＋' : '↗'}</span>
      )}
      <div className="min-w-0">
        <b className="block text-[12.5px]">{x.titulo}</b>
        <span className="block text-[14px] font-bold">{x.valor}</span>
        <span className="text-ink-secondary">{x.extra}</span>
      </div>
    </div>
  )
  return (
    <>
      <Tarjeta>
        <H3>
          Perfil de accesibilidad · {u.nombre} <span className="font-normal text-ink-secondary">· clic en una categoría para su ruta</span>
        </H3>
        <div className="grid grid-cols-[minmax(0,9em)_minmax(0,1fr)_4em] gap-2 text-[10px] text-ink-secondary">
          <span />
          <span className="relative h-3.5">
            {[0, 2, 4, 6, 8, 10].map((t) => (
              <i key={t} className="absolute -translate-x-1/2 not-italic" style={{ left: `${(t / mx) * 100}%` }}>
                {t}
              </i>
            ))}
          </span>
          <span />
        </div>
        {a.cats.map((c) => {
          const b = mejor(a, u, c)
          return (
            <button
              key={c}
              disabled={!b}
              onClick={() => b && s.set({ sel: b.destino.id })}
              className={`grid w-full grid-cols-[minmax(0,9em)_minmax(0,1fr)_4em] items-center gap-2 rounded-[5px] px-0.5 py-0.5 text-left text-caption hover:bg-hover ${b && s.sel === b.destino.id ? 'bg-hover' : ''}`}
            >
              <span className="truncate">
                <GlifoSvg g={CAT[c].glifo} size={14} /> {CAT[c].nombre}
              </span>
              <span className="relative h-2.5 rounded-[2px] bg-panel-sunken">
                {b && <i className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${(Math.min(b.tot, mx) / mx) * 100}%`, background: BANDA[bandaT(b.tot)] }} />}
                <b className="absolute -bottom-[3px] -top-[3px] border-l-[1.5px] border-dashed border-ink" style={{ left: `${(th / mx) * 100}%` }} />
              </span>
              <span className="num whitespace-nowrap text-right font-semibold">{b ? min1(b.tot) : 'Sin datos'}</span>
            </button>
          )
        })}
        <Nota className="mt-1">Línea vertical: umbral de {th} min. Escala hasta 10 min.</Nota>
        {desdeAcceso(a, u) && <Aviso>Tiempo desde acceso · sin circulación vertical de origen</Aviso>}
      </Tarjeta>
      <Tarjeta>
        <H3>FORTALEZAS</H3>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{fortalezas.length ? fortalezas.map(tarjeta) : <Nota>Sin fortalezas con estas reglas.</Nota>}</div>
        <div className="mt-3">
          <H3>OPORTUNIDADES</H3>
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{oportunidades.length ? oportunidades.map(tarjeta) : <Nota>Sin oportunidades con estas reglas.</Nota>}</div>
        <Nota className="mt-2">
          Reglas: dentro del edificio = servicio en el mismo edificio; cercano = ≤ 2 min; alta diversidad = ≥ 75 % de categorías evaluables; varias opciones = ≥ 2 a ≤ umbral; tiempo alto = entre los 3 mayores del campus;
          dependencia = 3 o más servicios fuera del edificio.
        </Nota>
      </Tarjeta>
    </>
  )
}

// ---------------------------------------------------------------- 4 · oportunidades

function Oportunidades({ a }: { a: Accesibilidad }) {
  const s = useSelRecorrido()
  const { sim, sol } = oportunidadesDe(a)
  const svc = sim.svc
  if (!svc.length) return <Nota className="pt-3">El modelo no tiene servicios de cafetería, restaurante, comedor ni salud que comparar.</Nota>
  const nU = a.unidades.length
  const vi = s.oV
  const so = vi ? sol[vi - 1] : null
  const mc = svc.includes(s.oMap) ? s.oMap : svc[0]
  const sitio = (id: string) => nombreSitio(a, id)
  const dlt = (v: number, b: number, menorMejor: boolean, dec: boolean) => {
    const d = v - b
    if (Math.abs(d) < 0.05) return <span className="ml-1 text-[11px] font-bold text-ink-secondary">=</span>
    const bueno = menorMejor ? d < 0 : d > 0
    return (
      <span className="ml-1 text-[11px] font-bold" style={{ color: bueno ? BANDA[1] : BANDA[5] }}>
        {d > 0 ? '+' : '−'}
        {dec ? f1(Math.abs(d)) : Math.abs(Math.round(d))}
      </span>
    )
  }
  return (
    <>
      <Tarjeta>
        <H3>Deficiencias actuales</H3>
        <div className="grid grid-cols-3 gap-1.5">
          {OPCIONES.map((o) => {
            const b = sim.evaluar([], o.th)
            return (
              <div key={o.k} className="flex flex-col gap-0.5 rounded-[8px] border border-separator px-2 py-1.5 text-caption">
                <b className="text-[14px]">{o.th} min</b>
                <span>
                  {b.low.length} de {nU} edificios con alguna categoría de servicio fuera del umbral
                </span>
                <span className="text-ink-secondary">{svc.map((c) => `${CAT[c].plural} ${b.cov[c]}/${nU}`).join(' · ')}</span>
              </div>
            )
          })}
        </div>
        <Nota className="mt-1.5">
          Las opciones se generan automáticamente a partir de estas deficiencias. Cada una agrega servicios mientras cada servicio nuevo sume cobertura. Ningún edificio recibe un servicio que ya tiene ni dos de la misma categoría.
        </Nota>
      </Tarjeta>
      <Tarjeta>
        <div className="grid grid-cols-2 gap-1.5 xl:grid-cols-4">
          {[null, ...OPCIONES].map((o, i) => (
            <button
              key={i}
              aria-pressed={i === vi}
              onClick={() => s.set({ oV: i })}
              className={`min-h-[44px] rounded-[8px] border bg-panel p-2 text-left text-caption ${i === vi ? 'border-ink shadow-[inset_0_0_0_1px_var(--ink)]' : 'border-separator'}`}
            >
              <b className="block text-[12.5px]">{o ? o.nombre.split(' · ')[0] : 'Actual'}</b>
              {o ? (
                <>
                  {o.nombre.split(' · ')[1]} · {o.th} min
                  <br />
                  {sol[i - 1].e.pares.length} servicios nuevos
                </>
              ) : (
                'Servicios existentes'
              )}
            </button>
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-caption text-ink-secondary">
          Cobertura en el mapa
          <Segmented label="Cobertura en el mapa" size="sm" wrap value={mc} onChange={(v) => s.set({ oMap: v as Cat })} options={svc.map((c) => ({ value: c, label: CAT[c].plural }))} />
        </div>
      </Tarjeta>
      {sol.map((x, i) => {
        const e = x.e
        const b = x.base
        return (
          <Tarjeta key={x.o.k} on={vi === i + 1} onClick={() => s.set({ oV: i + 1 })}>
            <H3>
              {x.o.nombre.toUpperCase()}{' '}
              <span className="font-normal text-ink-secondary">
                · {x.o.desc.toLowerCase()} · umbral {x.o.th} min
              </span>
            </H3>
            {e.pares.length ? (
              <ul className="my-1 text-label">
                {e.pares.map((p) => (
                  <li key={`${p.c}${p.s}`} className="py-0.5">
                    <span className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-pill align-[-5px]" style={{ background: NUEVO }}>
                      <GlifoSvg g={CAT[p.c].glifo} color="#fff" size={13} />
                    </span>
                    {CAT[p.c].nombre} → <b>{sitio(p.s)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <Nota>No hay deficiencias que un servicio nuevo pueda resolver a {x.o.th} min.</Nota>
            )}
            <div className="mt-1.5 grid grid-cols-[auto_auto_auto] items-baseline gap-x-2.5 gap-y-0.5 text-caption">
              <span className="text-ink-secondary">Diversidad promedio</span>
              <b className="whitespace-nowrap">
                {f1(b.div)} → {f1(e.div)}
              </b>
              {dlt(e.div, b.div, false, true)}
              <span className="text-ink-secondary">Edificios con baja accesibilidad</span>
              <b className="whitespace-nowrap">
                {b.low.length} → {e.low.length}
              </b>
              {dlt(e.low.length, b.low.length, true, false)}
              <span className="text-ink-secondary">Tiempo promedio a servicios</span>
              <b className="whitespace-nowrap">
                {f1(b.mtAll)} → {f1(e.mtAll)} min
              </b>
              {dlt(e.mtAll, b.mtAll, true, true)}
            </div>
            <div className="mt-2 flex flex-col gap-1.5">
              {svc.map((c) => (
                <div key={c} className="grid grid-cols-[8em_minmax(0,1fr)_5em] items-center gap-2 text-caption">
                  <span className="truncate">
                    <GlifoSvg g={CAT[c].glifo} size={14} /> {CAT[c].plural}
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <span className="block h-2 min-w-[2px] rounded-r-[3px] bg-fill" style={{ width: `${(b.cov[c]! / nU) * 100}%` }} />
                    <span className="block h-2 min-w-[2px] rounded-r-[3px] bg-ink" style={{ width: `${(e.cov[c]! / nU) * 100}%` }} />
                  </div>
                  <span className="num whitespace-nowrap text-right">
                    {b.cov[c]} → <b>{e.cov[c]}</b>/{nU}
                  </span>
                </div>
              ))}
            </div>
            <Nota className="mt-1.5">
              {e.low.length
                ? `Siguen con baja accesibilidad: ${e.low
                    .map(
                      (y) =>
                        `${y.u.nombre} (${svc
                          .filter((c) => !dentro(y.t[c]!, x.o.th))
                          .map((c) => `${CAT[c].plural.toLowerCase()} ${f1(y.t[c]!)} min`)
                          .join(', ')})`,
                    )
                    .join('; ')}.`
                : 'Con esta opción ningún edificio queda con categorías de servicio fuera del umbral.'}
            </Nota>
          </Tarjeta>
        )
      })}
      <Nota className="-mt-1 mb-3">
        <span className="mr-1 inline-block h-2 w-3 rounded-[2px] bg-fill" /> Actual <span className="mx-1 inline-block h-2 w-3 rounded-[2px] bg-ink" /> Con la opción · edificios con acceso dentro del umbral de cada opción.
      </Nota>
      {so && <CambioRanking a={a} so={so} />}
      <Nota>
        Oportunidades espaciales preliminares: servicio nuevo en planta baja de un edificio existente; tiempos con la misma red y las mismas reglas. No se asume espacio disponible ni factibilidad arquitectónica; no se eliminan
        servicios. {nU} unidades de análisis; los edificios unidos cuentan como una.
      </Nota>
    </>
  )
}

function CambioRanking({ a, so }: { a: Accesibilidad; so: ReturnType<typeof oportunidadesDe>['sol'][number] }) {
  const s = useSelRecorrido()
  const svc = oportunidadesDe(a).sim.svc
  const opciones: { value: string; label: string }[] = [
    { value: 'div', label: 'Mayor diversidad de servicios' },
    ...svc.map((c) => ({ value: c, label: `Mejor acceso a ${CAT[c].plural.toLowerCase()}` })),
    { value: 'out', label: 'Menos categorías fuera del umbral' },
  ]
  const key = opciones.some((o) => o.value === s.oRk) ? s.oRk : 'div'
  const L = cambioRanking(so.e, so.base, key)
  const esT = svc.includes(key as Cat)
  const tope = (v: number) => Math.min(v, 20)
  const mx = key === 'div' || key === 'out' ? a.cats.length : Math.max(...L.map((x) => Math.max(tope(x.a), tope(x.n))), so.o.th)
  const fmtv = (v: number) => (esT ? `${min1(tope(v))} min` : key === 'div' ? `${v} de ${a.cats.length}` : String(v))
  return (
    <Tarjeta>
      <H3>Cómo cambian los rankings · {so.o.nombre}</H3>
      <div className="mb-1.5">
        <Select label="Indicador" value={key} onChange={(v) => s.set({ oRk: v })} options={opciones} />
      </div>
      <div className="flex flex-col gap-0.5">
        {L.map((x, i) => {
          const dr = x.ra - x.rn
          return (
            <div key={x.u.k} className="grid grid-cols-[minmax(0,8.5em)_minmax(0,1fr)_8.6em] items-center gap-2 px-1 py-1 text-caption">
              <span className="truncate">
                <span className="text-ink-secondary">{i + 1}</span> {x.u.nombre}{' '}
                {dr > 0 ? (
                  <span className="text-[11px] font-bold" style={{ color: BANDA[1] }}>
                    ▲{dr}
                  </span>
                ) : dr < 0 ? (
                  <span className="text-[11px] font-bold" style={{ color: BANDA[5] }}>
                    ▼{-dr}
                  </span>
                ) : null}
              </span>
              <span className="relative h-3 rounded-[2px] bg-panel-sunken">
                <i className="absolute inset-y-0 left-0 rounded-r-[4px] bg-fill" style={{ width: `${Math.max(2, (tope(x.a) / mx) * 100)}%` }} />
                <i className="absolute left-0 top-[3px] h-1.5 rounded-r-[4px]" style={{ width: `${Math.max(2, (tope(x.n) / mx) * 100)}%`, background: esT ? BANDA[bandaT(x.n)] : 'var(--ink)' }} />
                {esT && <b className="absolute -bottom-[3px] -top-[3px] border-l-[1.5px] border-dashed border-ink" style={{ left: `${Math.min(so.o.th / mx, 1) * 100}%` }} />}
              </span>
              <span className="num whitespace-nowrap text-right font-semibold">
                {x.a === x.n ? (
                  fmtv(x.n)
                ) : (
                  <>
                    <span className="font-normal text-ink-secondary">{fmtv(x.a)} →</span> {fmtv(x.n)}
                  </>
                )}
              </span>
            </div>
          )
        })}
      </div>
      <Nota className="mt-1.5">Barra gris: actual; barra sólida: con la opción. ▲ = sube en el ranking. Umbral de la opción: {so.o.th} min.</Nota>
    </Tarjeta>
  )
}

// ---------------------------------------------------------------- 5 · método y datos

function Metodo({ a }: { a: Accesibilidad }) {
  const p = a.res.params
  const res = a.res
  const unidas = a.unidades.filter((u) => u.ids.length > 1)
  const sinNivel = a.unidades.filter((u) => desdeAcceso(a, u))
  const total = [...a.filas.values()].reduce((n, fs) => n + fs.filter(esFila).length, 0)
  const archivo = useApp((s) => s.data?.recorridos)
  return (
    <>
      <Tarjeta>
        <H3>Modelo vigente</H3>
        <ul className="list-disc pl-4 text-caption">
          <li>
            Modelo de distancias «{archivo?.archivo ?? '—'}»: {res.bases.length} puntos de edificios, {res.destinos.filter((d) => !d.edificio).length} destinos exteriores y {archivo?.red.length ?? 0} polilíneas de
            red.
          </li>
          <li>
            Red: {res.red.nodos.length} nodos; los ramales en T y los cruces se convierten en nodos. Cada punto se conecta al nodo más cercano a menos de 1 m.
          </li>
          <li>
            {a.unidades.length} unidades de análisis · {total} rutas edificio → destino.
            {unidas.length ? ` Unidos (promedio simple): ${unidas.map((u) => u.nombre).join(', ')}.` : ''}
          </li>
        </ul>
      </Tarjeta>
      <Tarjeta>
        <H3>Reglas</H3>
        <ul className="list-disc pl-4 text-caption">
          <li>
            {p.velocidad} m/min; {p.minPorNivel} min por nivel; PB = {p.pb}, sótanos negativos; redondeo visual a 0.5 min. Los umbrales se comparan con el valor sin redondear.
          </li>
          <li>Otro edificio: bajar del nivel de trabajo a PB + caminar por la red + subir al nivel del servicio. Mismo edificio: |nivel de trabajo − nivel del servicio| × min por nivel.</li>
          <li>
            «Más cercano» = menor tiempo total.{sinNivel.length ? ` Sin nivel de trabajo registrado (tiempos desde el acceso): ${sinNivel.map((u) => u.nombre).join(', ')}.` : ''}
          </li>
          <li>Oportunidades: tres opciones a partir de las deficiencias actuales (A a 2 min, B a 4 y C a 6). Cada servicio nuevo va en la PB de un edificio existente; búsqueda en haz mientras cada servicio sume cobertura (máximo 6 en A y 4 en B y C).</li>
          <li>Sin personas, demanda ni ponderaciones. Velocidad constante; circulación vertical simplificada; sin recorridos interiores, espera de elevadores, congestión, clima ni horarios.</li>
        </ul>
      </Tarjeta>
      <Supuestos />
      <Simulacion a={a} />
      <Avisos a={a} />
    </>
  )
}

function Numero({ etiqueta, valor, paso, onChange, unidad }: { etiqueta: string; valor: number; paso: number; unidad: string; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-caption">
      <span>{etiqueta}</span>
      <span className="inline-flex items-center gap-1.5">
        <input
          type="number"
          step={paso}
          min={0}
          value={valor}
          onChange={(e) => {
            const v = parseFloat(e.target.value)
            if (isFinite(v) && v >= 0) onChange(v)
          }}
          className="num w-20 rounded-control border border-separator bg-panel px-2 py-1 text-right"
        />
        <span className="w-12 text-ink-secondary">{unidad}</span>
      </span>
    </label>
  )
}

function Supuestos() {
  const p = recorridosDe(useApp((s) => s.params.recorridos))
  return (
    <Tarjeta>
      <H3>Supuestos</H3>
      <div className="space-y-2">
        <Numero etiqueta="Velocidad caminando" valor={p.velocidad} paso={1} unidad="m/min" onChange={(v) => v > 0 && cambiar((x) => void (x.velocidad = v))} />
        <Numero etiqueta="Tiempo por nivel" valor={p.minPorNivel} paso={0.1} unidad="min" onChange={(v) => cambiar((x) => void (x.minPorNivel = v))} />
      </div>
      <Nota className="mt-2">Planta baja = nivel {p.pb}. Los cambios se guardan en el proyecto; Ctrl+Z los deshace.</Nota>
    </Tarjeta>
  )
}

const GRUPOS: { value: Grupo; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'FACULTY', label: 'Facultad' },
  { value: 'ADMIN', label: 'Admin.' },
]

function Simulacion({ a }: { a: Accesibilidad }) {
  const res = a.res
  const orden = TIPOS.map((t) => t.tipo)
  const destinos = [...res.destinos].sort((x, y) => orden.indexOf(x.tipo) - orden.indexOf(y.tipo) || x.nombre.localeCompare(y.nombre, 'es'))
  const nombreBase = (id: string | null) => (id ? (res.bases.find((b) => b.id === id)?.nombre ?? id) : 'Exterior')
  return (
    <Tarjeta>
      <H3>Simulación: destinos</H3>
      <Nota className="mb-2">Apaga un destino para ver cómo cambian los tiempos sin él, o agrega un servicio en otro edificio.</Nota>
      <ul className="space-y-0.5">
        {destinos.map((d) => (
          <li key={d.id} className="flex items-center gap-2 text-caption">
            <input
              type="checkbox"
              checked={!d.apagado}
              aria-label={`${d.nombre}: cuenta`}
              onChange={() => cambiar((p) => void (p.apagados = d.apagado ? p.apagados.filter((x) => x !== d.id) : [...p.apagados, d.id]))}
            />
            {categoriaDe(d) ? <GlifoSvg g={glifoDe(d)} size={13} /> : <span className="w-[13px]" />}
            <span className={`min-w-0 flex-1 truncate ${d.apagado ? 'text-ink-tertiary line-through' : ''}`} title={`${nombreTipo(d.tipo)} · ${nombreBase(d.edificio)} · nivel ${d.nivel}`}>
              {d.nombre}
            </span>
            {d.fuente === 'parametro' ? (
              <>
                <input
                  type="number"
                  step={0.5}
                  value={d.nivel}
                  aria-label={`${d.nombre}: nivel`}
                  title="Nivel"
                  onChange={(e) => {
                    const v = parseFloat(e.target.value)
                    if (isFinite(v)) cambiar((p) => void (p.servicios = p.servicios.map((s) => (s.id === d.id ? { ...s, nivel: v } : s))))
                  }}
                  className="num w-14 rounded-control border border-separator bg-panel px-1.5 py-0.5 text-right"
                />
                <button
                  onClick={() => cambiar((p) => void ((p.servicios = p.servicios.filter((s) => s.id !== d.id)), (p.apagados = p.apagados.filter((x) => x !== d.id))))}
                  className="pressable rounded-control p-0.5 text-ink-secondary hover:bg-hover hover:text-ink"
                  aria-label={`Quitar ${d.nombre}`}
                  title="Quitar"
                >
                  <Icon name="close" size={12} />
                </button>
              </>
            ) : (
              <span className="text-ink-tertiary">{d.fuente === 'punto' ? 'punto' : `nivel ${d.nivel}`}</span>
            )}
          </li>
        ))}
      </ul>
      <NuevoServicio a={a} />
    </Tarjeta>
  )
}

function NuevoServicio({ a }: { a: Accesibilidad }) {
  const res = a.res
  const [tipo, setTipo] = useState('CAFE')
  const [edificio, setEdificio] = useState('')
  const [nivel, setNivel] = useState(1)
  const [grupo, setGrupo] = useState<Grupo>('ALL')
  const ed = edificio || res.bases[0]?.id || ''
  const agregar = () => {
    const b = res.bases.find((x) => x.id === ed)
    if (!b) return
    cambiar((p) => {
      const base = `SIM_${tipo}_${b.id}`
      let id = base
      for (let k = 2; p.servicios.some((s) => s.id === id) || res.destinos.some((d) => d.id === id); k++) id = `${base}_${k}`
      p.servicios = [...p.servicios, { id, nombre: `${nombreTipo(tipo)} ${b.nombre} (simulado)`, tipo, edificio: b.id, nivel, grupo }]
    })
  }
  const campo = 'rounded-control border border-separator bg-panel px-1.5 py-1 text-caption'
  return (
    <div className="mt-3 rounded-control bg-panel-sunken p-2">
      <div className="mb-1.5 text-caption font-semibold">Agregar servicio</div>
      <div className="flex flex-wrap items-center gap-1.5">
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={campo} aria-label="Tipo">
          {TIPOS.filter((t) => t.tipo !== 'PARKING' && t.tipo !== 'ACCESS' && t.tipo !== 'HEALTH').map((t) => (
            <option key={t.tipo} value={t.tipo}>
              {t.nombre}
            </option>
          ))}
        </select>
        <select value={ed} onChange={(e) => setEdificio(e.target.value)} className={`${campo} min-w-0 flex-1`} aria-label="Edificio">
          {res.bases.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nombre}
            </option>
          ))}
        </select>
        <input type="number" step={0.5} value={nivel} onChange={(e) => isFinite(parseFloat(e.target.value)) && setNivel(parseFloat(e.target.value))} className={`num w-14 text-right ${campo}`} aria-label="Nivel" title="Nivel" />
        <select value={grupo} onChange={(e) => setGrupo(e.target.value as Grupo)} className={campo} aria-label="Para quién">
          {GRUPOS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
        <button onClick={agregar} className="pressable rounded-control bg-ink px-2.5 py-1 text-caption font-medium text-on-ink">
          Agregar
        </button>
      </div>
    </div>
  )
}

function Avisos({ a }: { a: Accesibilidad }) {
  const res = a.res
  const pendientes = [...res.bases.map((b) => ({ nombre: b.nombre, attrs: b.attrs })), ...res.destinos.filter((d) => d.fuente === 'punto').map((d) => ({ nombre: d.nombre, attrs: d.attrs }))].filter(
    (x) => x.attrs.ESTADO_DATO && x.attrs.ESTADO_DATO.toUpperCase() !== 'LISTO',
  )
  if (!res.avisos.length && !pendientes.length) return null
  return (
    <Tarjeta>
      <H3>Puntos por completar en el modelo</H3>
      <ul className="space-y-1 text-caption">
        {pendientes.map((x) => (
          <li key={x.nombre}>
            <span className="font-medium">{x.nombre}</span>: <span className="text-ink-secondary">{x.attrs.ESTADO_DATO.toLowerCase()}</span>
            {x.attrs.NOTAS && <span className="text-ink-tertiary"> · {x.attrs.NOTAS}</span>}
          </li>
        ))}
        {res.avisos.map((t) => (
          <li key={t} className="text-status-over">
            {t}
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}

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
import { BANDA, BANDAS, ChipMin, GlifoSvg, Insignia, metros, min1, min2, NUEVO, TINTA } from '../recorridos/estilo.tsx'

/** Cambia los parámetros de recorridos del proyecto. */
function cambiar(fn: (p: ParamsRecorridos) => void) {
  useApp.getState().setParams((p) => {
    const r = recorridosDe(p.recorridos)
    fn(r)
    p.recorridos = r
  })
}

const VISTAS: { value: Vista; label: string; title: string }[] = [
  { value: 'exp', label: 'Explorar', title: 'Explorar edificio: servicios accesibles y el más cercano de cada categoría' },
  { value: 'mat', label: 'Matriz', title: 'Matriz de accesibilidad: minutos al más cercano, por edificio y categoría' },
  { value: 'hal', label: 'Hallazgos', title: 'Hallazgos: rankings, perfil, fortalezas y oportunidades' },
  { value: 'opp', label: 'Ubicación', title: 'Oportunidades de ubicación: servicios nuevos propuestos (opciones A, B y C)' },
  { value: 'met', label: 'Método', title: 'Método y datos: reglas, supuestos y simulación' },
]

/** Encabezado corto de cada categoría en la matriz. */
const CORTO: Record<Cat, string> = { CAFE: 'Café', RESTAURANT: 'Rest.', DINING: 'Com.', HEALTH: 'Salud', ACCESS: 'Acc.', PARK_A: 'E. adm.', PARK_F: 'E. prof.', PARK: 'Estac.', TEACHING: 'Aulas' }

const f1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-MX', { minimumFractionDigits: 1 })

export function RecorridosPanel() {
  const a = useAccesibilidad()
  const vista = useSelRecorrido((s) => s.vista)
  if (!a) return <SinRecorridos />
  return (
    <>
      <Controles a={a} />
      <div className="px-panel-pad">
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

/** Bloque del panel: sección con divisor, como el resto de las pestañas. Con `onClick`, una tarjeta que se elige. */
function Tarjeta({ children, className = '', onClick, on }: { children: ReactNode; className?: string; onClick?: () => void; on?: boolean }) {
  if (onClick)
    return (
      <div
        role="button"
        tabIndex={0}
        aria-pressed={!!on}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onClick()
          }
        }}
        className={`mb-2 cursor-pointer rounded-control border px-3 py-2.5 transition-colors hover:bg-hover ${on ? '' : 'border-separator'} ${className}`}
        style={on ? { borderColor: NUEVO, boxShadow: `inset 0 0 0 1px ${NUEVO}` } : undefined}
      >
        {children}
      </div>
    )
  return <section className={`border-b border-separator py-4 last:border-b-0 ${className}`}>{children}</section>
}
/** Título de bloque: etiqueta en mayúsculas pequeñas y, a la derecha, una pista o un control. */
const H3 = ({ children, aside }: { children: ReactNode; aside?: ReactNode }) => (
  <header className="mb-2.5 flex items-baseline justify-between gap-3">
    <h3 className="eyebrow">{children}</h3>
    {aside && <span className="shrink-0 text-caption text-ink-tertiary">{aside}</span>}
  </header>
)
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
      className="w-full min-w-0 rounded-control border border-separator bg-panel px-2 py-1 text-label"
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

function Fila2({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <>
      <span className="eyebrow self-center">{etiqueta}</span>
      <div className="min-w-0">{children}</div>
    </>
  )
}

function Controles({ a }: { a: Accesibilidad }) {
  const s = useSelRecorrido()
  const u = unidadElegida(a, s.unidad)
  const conMapa = s.vista === 'exp' || s.vista === 'hal' || s.vista === 'met'
  return (
    <div className="sticky top-[var(--alto-barra-visor)] z-10 border-b border-separator bg-panel px-panel-pad pt-3">
      {s.vista !== 'opp' && (
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 gap-y-1.5 pb-2.5">
          <Fila2 etiqueta="Edificio">
            <Select
              label="Edificio"
              value={u?.k ?? ''}
              onChange={(v) => s.set({ unidad: v, sel: null })}
              options={a.unidades.map((x) => ({ value: x.k, label: `${x.nombre}${isocrona(a, x) ? '' : ' · sin datos'}` }))}
            />
          </Fila2>
          <Fila2 etiqueta="Umbral">
            <Segmented label="Umbral" size="sm" value={String(s.umbral)} onChange={(v) => s.set({ umbral: +v })} options={UMBRALES.map((t) => ({ value: String(t), label: `${t} min` }))} />
          </Fila2>
          {conMapa && (
            <>
              <Fila2 etiqueta="Isócrona">
                <Segmented label="Isócrona" size="sm" value={s.iso} onChange={(v) => s.set({ iso: v })} options={[{ value: 'full', label: 'Completa' }, { value: 'thr', label: 'Hasta el umbral' }]} />
              </Fila2>
              <Fila2 etiqueta="Servicios">
                <Segmented label="Servicios visibles" size="sm" value={s.vis} onChange={(v) => s.set({ vis: v, sel: null })} options={[{ value: 'near', label: 'Más cercanos' }, { value: 'all', label: 'Todos' }]} />
              </Fila2>
            </>
          )}
        </div>
      )}
      {s.vis === 'all' && s.vista === 'exp' && (
        <div className="flex flex-wrap gap-1 pb-2.5">
          {a.cats.map((c) => {
            const on = !s.ocultas.includes(c)
            return (
              <button
                key={c}
                aria-pressed={on}
                onClick={() => s.set({ ocultas: on ? [...s.ocultas, c] : s.ocultas.filter((x) => x !== c) })}
                className={`pressable inline-flex items-center gap-1 rounded-pill px-2 py-[3px] text-caption font-medium ${on ? 'bg-hover text-ink' : 'text-ink-tertiary line-through hover:text-ink-secondary'}`}
              >
                <GlifoSvg g={CAT[c].glifo} size={12} />
                {CAT[c].plural}
              </button>
            )
          })}
        </div>
      )}
      <div role="tablist" aria-label="Vistas de recorridos" className="-mx-1 flex border-t border-separator">
        {VISTAS.map((v) => {
          const on = v.value === s.vista
          return (
            <button
              key={v.value}
              role="tab"
              aria-selected={on}
              title={v.title}
              onClick={() => s.set({ vista: v.value, sel: null, matC: null })}
              className={`pressable relative min-w-0 flex-1 truncate px-1 py-2 text-caption font-medium ${on ? 'text-ink' : 'text-ink-secondary hover:text-ink'}`}
            >
              {v.label}
              {on && <span aria-hidden className="absolute inset-x-2 bottom-0 h-[2px] rounded-pill bg-ink" />}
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
        <h2 className="text-headline">{u.nombre}</h2>
        <Nota className="mt-0.5">
          {bases[0]?.attrs.POBLACION || '—'} · nivel de trabajo {bases.map((b) => (b.nivel === null ? 'sin registrar' : b.nivel)).join(' y ')}
          {u.ids.length > 1 ? ` · promedio de ${bases.map((b) => b.nombre).join(' y ')}` : ''}
        </Nota>
        {desdeAcceso(a, u) && <Aviso>Tiempo desde acceso · sin circulación vertical de origen</Aviso>}
        <div className="mt-3" title={`Categorías con al menos un destino a ≤ ${th} min ÷ categorías evaluables`}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-caption text-ink-secondary">
              Accesibles a {th} min{sinEv ? ` · ${sinEv} sin evaluar` : ''}
            </span>
            <span className="num text-label">
              <b className="text-title font-semibold">{acc.length}</b>
              <span className="text-ink-secondary"> de {ev.length} · {pct} %</span>
            </span>
          </div>
          <div className="mt-1.5 flex h-1.5 gap-[2px]" aria-hidden>
            {ev.map((c) => {
              const b = mejor(a, u, c)!
              const ok = dentro(b.tot, th)
              return <span key={c} className="flex-1 rounded-pill" style={{ background: ok ? BANDA[bandaT(b.tot)] : 'var(--fill)' }} />
            })}
          </div>
        </div>
      </Tarjeta>
      <Tarjeta>
        <H3 aside="clic: ruta en el mapa">Más cercano por categoría</H3>
        <div className="grid grid-cols-4 gap-1">
          {a.cats.map((c) => {
            const b = mejor(a, u, c)
            const st = !b ? -1 : dentro(b.tot, th) ? bandaT(b.tot) : 0
            const on = !!b && s.sel === b.destino.id
            return (
              <button
                key={c}
                disabled={!b}
                aria-pressed={on}
                title={b ? `${b.destino.nombre} · ${nombreSitio(a, b.destino.edificio)}${st === 0 ? ` · fuera del umbral de ${th} min` : ''}` : 'Sin datos'}
                onClick={() => b && s.set({ sel: on ? null : b.destino.id })}
                className={`pressable flex min-h-[44px] flex-col items-center gap-1 rounded-control px-1 pb-2 pt-2.5 text-center transition-colors disabled:opacity-40 ${on ? 'bg-hover shadow-[inset_0_0_0_1.5px_var(--ink)]' : 'hover:bg-hover'}`}
              >
                <Insignia g={CAT[c].glifo} b={st} size={32} />
                <span className={`text-[11px] font-medium leading-tight ${st === 0 ? 'text-ink-secondary' : ''}`}>{CAT[c].nombre}</span>
                <span className={`num whitespace-nowrap text-label font-semibold leading-none ${st === 0 ? 'text-ink-secondary' : ''}`}>
                  {b ? min1(b.tot) : '—'}
                  <span className="text-[10px] font-normal text-ink-secondary"> min</span>
                </span>
                <span className="h-3 text-[10px] leading-3 text-ink-tertiary">{b?.enSitio ? 'en sitio' : st === 0 ? 'fuera' : ''}</span>
              </button>
            )
          })}
        </div>
        {u.ids.length > 1 && (
          <button
            aria-pressed={s.indiv}
            onClick={() => s.set({ indiv: !s.indiv })}
            className={`pressable mt-2 rounded-pill px-2.5 py-1 text-caption font-medium ${s.indiv ? 'bg-hover text-ink' : 'text-ink-secondary hover:bg-hover hover:text-ink'}`}
          >
            {s.indiv ? '✓ ' : ''}Valores de {bases.map((b) => b.nombre).join(' y ')} por separado
          </button>
        )}
      </Tarjeta>
      <Tarjeta>
        <H3 aside={s.vis === 'near' ? 'menor tiempo de cada una' : `${s.ocultas.length ? 'categorías filtradas' : 'todas las categorías'}`}>{s.vis === 'near' ? 'Detalle' : 'Todas las opciones'}</H3>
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
                    <div className="pb-1 pt-3 text-caption font-semibold text-ink-secondary first:pt-0">{CAT[c].plural}</div>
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
        <Nota className="mt-2 text-ink-tertiary">«Más cercano» = menor tiempo total sin redondear, sobre la red del modelo de distancias.</Nota>
      </Tarjeta>
    </>
  )
}

function FilaServicio({ a, u, f, extra, on, indiv, onClick }: { a: Accesibilidad; u: Unidad; f: Fila; extra?: ReactNode; on: boolean; indiv: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className={`pressable flex w-full items-center gap-2 rounded-control px-1.5 py-1 text-left text-caption hover:bg-hover ${on ? 'bg-hover shadow-[inset_2px_0_0_var(--ink)]' : ''}`}>
        <span className="text-ink-secondary">
          <GlifoSvg g={glifoDe(f.destino)} size={14} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-label">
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
          <div key={i} className="flex items-center gap-2 py-0.5 pl-7 pr-1.5 text-caption text-ink-secondary">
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
        <H3 aside="minutos al más cercano">Matriz de accesibilidad</H3>
        <table className="w-full table-fixed border-separate border-spacing-[2px] text-caption">
          <thead>
            <tr className="text-ink-secondary">
              <th className="w-[30%]" />
              {a.cats.map((c) => (
                <th key={c} className="pb-1 font-normal" title={CAT[c].nombre}>
                  <span className="sr-only">{CAT[c].nombre}</span>
                  <span className="flex flex-col items-center gap-0.5" aria-hidden>
                    <GlifoSvg g={CAT[c].glifo} size={14} />
                    <span className="text-[9.5px] leading-none">{CORTO[c]}</span>
                  </span>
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
                  <th
                    scope="row"
                    onClick={() => s.set({ unidad: v.k, matC: null, sel: null })}
                    className={`cursor-pointer truncate rounded-[4px] px-1 py-1 text-left font-normal hover:bg-hover ${on ? 'font-semibold text-ink shadow-[inset_2px_0_0_var(--ink)]' : 'text-ink'}`}
                    title={`${v.nombre}${desdeAcceso(a, v) ? ' · tiempos desde el acceso' : ''}`}
                  >
                    {v.nombre}
                    {desdeAcceso(a, v) && <span className="text-ink-tertiary"> †</span>}
                  </th>
                  {a.cats.map((c) => {
                    const r = hay ? mejor(a, v, c) : null
                    if (!r)
                      return (
                        <td key={c} className="rounded-[4px] text-center text-ink-tertiary" title="Sin datos">
                          ·
                        </td>
                      )
                    const b = bandaT(r.tot)
                    const elegida = on && s.matC === c
                    const titulo = r.partes
                      ? `${CAT[c].nombre}: ${r.partes.map((p, k) => `${a.res.bases.find((x) => x.id === v.ids[k])?.nombre} → ${p.destino.nombre} ${min2(p.tot)} min`).join(' · ')}`
                      : `${CAT[c].nombre}: ${r.destino.nombre} · ${min2(r.tot)} min${r.enSitio ? ' · en el mismo edificio' : ` · ${metros(r.dist)} m`}`
                    return (
                      <td
                        key={c}
                        title={titulo}
                        onClick={() => s.set({ unidad: v.k, matC: c, sel: r.destino.id })}
                        className="num cursor-pointer rounded-[4px] py-1 text-center font-semibold transition-transform hover:scale-[1.06]"
                        style={{ background: BANDA[b], color: TINTA[b], outline: elegida ? '2px solid var(--ink)' : undefined, outlineOffset: 1 }}
                      >
                        {r.enSitio ? <span title="en sitio">●</span> : min1(r.tot)}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-secondary">
          {BANDAS.map((b) => (
            <span key={b.k} className="inline-flex items-center gap-1">
              <span className="h-2.5 w-3.5 rounded-[3px]" style={{ background: BANDA[b.k] }} />
              {b.etiqueta.replace(' min', '')}
            </span>
          ))}
          <span>min · ● en sitio</span>
        </div>
        <Nota className="mt-2 text-ink-tertiary">
          Clic en un edificio para su isócrona; en una celda para la ruta. Unidos: promedio simple.{a.unidades.some((v) => desdeAcceso(a, v)) ? ' † Sin nivel de trabajo: tiempo desde el acceso.' : ''}
        </Nota>
        {u && s.matC && (() => {
          const r = mejor(a, u, s.matC)
          return r ? (
            <div className="mt-3 flex items-center gap-2 rounded-control bg-panel-sunken px-2.5 py-2 text-caption">
              <Insignia g={CAT[s.matC].glifo} b={bandaT(r.tot)} size={28} />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-label">{r.destino.nombre}</b>
                <span className="text-ink-secondary">
                  desde {u.nombre} · {r.enSitio ? 'en el mismo edificio' : `${metros(r.dist)} m`}
                </span>
              </span>
              <ChipMin t={r.tot} />
            </div>
          ) : null
        })()}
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
              <span className="relative h-2 rounded-pill bg-fill">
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
    <li key={i} className="flex items-center gap-2.5 py-2">
      {x.glifo ? (
        <Insignia g={x.glifo} b={x.banda} size={26} />
      ) : (
        <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-pill bg-panel-sunken text-[12px] font-bold">{x.banda === 1 ? '＋' : '↗'}</span>
      )}
      <div className="min-w-0 flex-1">
        <div className="text-label font-medium leading-snug">{x.titulo}</div>
        <div className="text-caption leading-snug text-ink-secondary">{x.extra}</div>
      </div>
      <span className="num shrink-0 whitespace-nowrap text-label font-semibold">{x.valor}</span>
    </li>
  )
  return (
    <>
      <Tarjeta>
        <H3 aside="clic: ruta en el mapa">Perfil · {u.nombre}</H3>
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
        <H3>Fortalezas</H3>
        <ul className="divide-y divide-separator">{fortalezas.length ? fortalezas.map(tarjeta) : <li><Nota>Sin fortalezas con estas reglas.</Nota></li>}</ul>
        <div className="mt-3">
          <H3>Oportunidades</H3>
        </div>
        <ul className="divide-y divide-separator">{oportunidades.length ? oportunidades.map(tarjeta) : <li><Nota>Sin oportunidades con estas reglas.</Nota></li>}</ul>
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
        <H3 aside="edificios con el servicio a tiempo">Deficiencias actuales</H3>
        <table className="w-full table-fixed text-caption">
          <thead>
            <tr className="text-ink-secondary">
              <th className="w-[22%] pb-1 text-left font-normal">Umbral</th>
              <th className="pb-1 text-left font-normal">Con faltantes</th>
              {svc.map((c) => (
                <th key={c} className="pb-1 text-center font-normal" title={CAT[c].plural}>
                  <span className="flex justify-center">
                    <GlifoSvg g={CAT[c].glifo} size={14} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {OPCIONES.map((o) => {
              const b = sim.evaluar([], o.th)
              return (
                <tr key={o.k} className="border-t border-separator">
                  <td className="num py-1.5 font-semibold">{o.th} min</td>
                  <td className="num py-1.5">
                    <b className={b.low.length ? '' : 'text-ink-secondary'}>{b.low.length}</b>
                    <span className="text-ink-secondary"> de {nU}</span>
                  </td>
                  {svc.map((c) => {
                    const n = b.cov[c] ?? 0
                    return (
                      <td key={c} className="py-1.5 text-center" title={`${CAT[c].plural}: ${n} de ${nU} edificios a ≤ ${o.th} min`}>
                        <span className="num">{n}</span>
                        <span className="mx-auto mt-0.5 block h-1 w-8 overflow-hidden rounded-pill bg-fill">
                          <span className="block h-full rounded-pill bg-ink" style={{ width: `${(n / Math.max(1, nU)) * 100}%` }} />
                        </span>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        <Nota className="mt-2 text-ink-tertiary">
          Las opciones salen de estas deficiencias: cada una agrega servicios mientras cada uno sume cobertura. Ningún edificio recibe un servicio que ya tiene ni dos de la misma categoría.
        </Nota>
      </Tarjeta>
      <Tarjeta>
        <H3>En el mapa</H3>
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 gap-y-1.5">
          <Fila2 etiqueta="Escenario">
            <Segmented
              label="Escenario"
              size="sm"
              wrap
              value={String(vi)}
              onChange={(v) => s.set({ oV: +v })}
              options={[
                { value: '0', label: 'Actual', title: 'Servicios existentes' },
                ...OPCIONES.map((o, k) => ({ value: String(k + 1), label: `Opción ${o.k}`, title: `${o.nombre} · ${o.th} min · ${sol[k].e.pares.length} servicios nuevos` })),
              ]}
            />
          </Fila2>
          <Fila2 etiqueta="Cobertura">
            <Segmented label="Cobertura en el mapa" size="sm" wrap value={mc} onChange={(v) => s.set({ oMap: v as Cat })} options={svc.map((c) => ({ value: c, label: CAT[c].plural }))} />
          </Fila2>
        </div>
      </Tarjeta>
      <Tarjeta>
        <H3 aside="clic: verla en el mapa">Opciones propuestas</H3>
      {sol.map((x, i) => {
        const e = x.e
        const b = x.base
        return (
          <Tarjeta key={x.o.k} on={vi === i + 1} onClick={() => s.set({ oV: i + 1 })}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="text-label font-semibold">{x.o.nombre}</span>
              <span className="whitespace-nowrap text-caption text-ink-secondary">
                {x.o.desc} · {x.o.th} min
              </span>
            </div>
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
                <div key={c} className="grid grid-cols-[7rem_minmax(0,1fr)_4.2em] items-center gap-2 text-caption">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="text-ink-secondary">
                      <GlifoSvg g={CAT[c].glifo} size={13} />
                    </span>
                    <span className="truncate">{CAT[c].plural}</span>
                  </span>
                  <div className="relative h-2 rounded-pill bg-fill">
                    <span className="absolute inset-y-0 left-0 rounded-pill bg-ink" style={{ width: `${Math.max(2, (e.cov[c]! / nU) * 100)}%` }} />
                    <span className="absolute inset-y-0 left-0 rounded-pill bg-ink-tertiary" style={{ width: `${Math.max(2, (b.cov[c]! / nU) * 100)}%` }} />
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
        <Nota className="mt-1 text-ink-tertiary">
          <span className="mr-1 inline-block h-2 w-3 rounded-pill bg-ink-tertiary" /> Actual <span className="mx-1 inline-block h-2 w-3 rounded-pill bg-ink" /> Con la opción · edificios con el servicio dentro del umbral de cada opción.
        </Nota>
      </Tarjeta>
      {so && <CambioRanking a={a} so={so} />}
      <Nota className="py-4 text-ink-tertiary">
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
              <span className="relative h-2 rounded-pill bg-fill">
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

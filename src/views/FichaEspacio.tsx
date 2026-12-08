// Ficha del espacio elegido. En escritorio flota sobre el visor y se arrastra por su encabezado (como en el Explorer
// original); en pantallas chicas va al inicio del panel, debajo del visor.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useVista } from '../state/derived.ts'
import { useApp } from '../state/store.ts'
import { useProyecto } from '../state/proyecto.ts'
import { caracteristicasDe } from '../engine/datos/capas.ts'
import { fmt, ratio } from '../engine/format.ts'
import type { Space } from '../engine/types.ts'
import { catVar, nombreEdificio } from './colors.ts'
import { Icon } from './controls.tsx'
import { useEncuadre } from './scene/Viewport3D.tsx'

const useEspacio = () => {
  const { pr } = useVista()
  const sel = useApp((s) => s.seleccion)
  return sel ? pr.spaces.find((x) => x.guid === sel) ?? null : null
}

/** Lectura persona : puesto del cuarto (misma regla que el original: con dato confirmado o con estimados). */
function lectura(s: Space): { texto: string; tono?: 'crit' | 'warn' } | null {
  if (s.puestos > 0 && s.nCuarto > 0) {
    const r = s.nCuarto / s.puestos
    if (s.nAM > s.puestos)
      return { texto: `Más personas que puestos con dato confirmado (${s.nAM} con confianza Alta/Media para ${s.puestos} puestos): comparten puestos o se turnan. Es un hallazgo, no un error.`, tono: 'crit' }
    if (r > 1) return { texto: 'Más personas que puestos, pero incluye personas con confianza Baja (estimadas). No se afirma sobrecupo en este cuarto: usa los totales por equipo, edificio o nivel.', tono: 'warn' }
    return { texto: r < 0.8 ? 'Holgura: 1 : 1.25 o más (puestos por persona).' : 'Equilibrio: entre 1 : 1 y 1 : 1.25.' }
  }
  if (s.puestosPorValidar) return { texto: 'Número de asientos Por validar: los puestos cuentan 0 hasta validarse.', tono: 'warn' }
  return null
}

const TONO = { crit: 'var(--st-crit)', warn: 'var(--st-warn)' }

function Etiqueta({ children, tono }: { children: ReactNode; tono?: 'crit' | 'warn' }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-pill border px-2 py-[1px] text-caption font-medium"
      style={tono ? { borderColor: TONO[tono], background: `color-mix(in srgb, ${TONO[tono]} 14%, transparent)` } : { borderColor: 'var(--separator)' }}
    >
      {tono && <Icon name="alert" size={12} />}
      {children}
    </span>
  )
}

function Barra({ label, n, total }: { label: string; n: number; total: number }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-2 py-[2px] text-caption">
      <span className="truncate text-ink-secondary">{label}</span>
      <span className="h-[6px] overflow-hidden rounded-pill bg-separator">
        <span className="block h-full rounded-pill bg-ink-secondary" style={{ width: `${total ? (100 * n) / total : 0}%` }} />
      </span>
      <span className="num text-right font-medium">{n}</span>
    </div>
  )
}

/** Los campos que la capa «Espacios» (ligas por ID aprobadas) le da al espacio, con lo que traía el .3dm si difiere. */
function Caracteristicas({ guid }: { guid: string }) {
  const data = useApp((x) => x.data)
  const ligas = useProyecto((x) => x.h.presente.ligas)
  const capas = useProyecto((x) => x.h.presente.capas)
  const lista = useMemo(() => {
    const raw = data?.spaces.find((r) => r.guid === guid)
    return raw ? caracteristicasDe(guid, raw.attrs, ligas, capas) : []
  }, [data, guid, ligas, capas])
  if (!lista.length) return null
  return (
    <>
      <h3 className="eyebrow mt-3">Características</h3>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-[3px] text-caption">
        {lista.map((c) => (
          <div key={c.campo} className="contents">
            <dt className="text-ink-secondary">{c.campo}</dt>
            <dd className="min-w-0 break-words text-right">
              <span className="font-medium">{c.valor || '—'}</span>
              {c.anterior !== null && <span className="block text-ink-secondary">antes en el .3dm: {c.anterior || 'vacío'}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}

/** El contenido de la ficha. `arrastre` va en el encabezado (la ficha flotante se mueve desde ahí). */
export function ContenidoFicha({ s, arrastre }: { s: Space; arrastre?: (e: React.PointerEvent) => void }) {
  const set = useApp((x) => x.set)
  const pv = s.validacion === 'Por validar'
  const enCuarto = s.gente.filter((p) => !p.errorUbicacion)
  const nErr = s.gente.length - enCuarto.length
  const nFlot = enCuarto.filter((p) => p.flotante).length
  const conf = { Alta: 0, Media: 0, Baja: 0 } as Record<string, number>
  for (const p of enCuarto) if (p.confianza in conf) conf[p.confianza]++
  const lect = lectura(s)
  const geoRevisar = s.area < 1
  const compartido = s.vrT.length > 1 || s.dirT.length > 1
  const dato = (k: string, v: ReactNode, tip?: string) => (
    <div title={tip} className="min-w-0">
      <div className="eyebrow truncate">{k}</div>
      <div className="num whitespace-nowrap text-headline">{v}</div>
    </div>
  )
  const attr = (k: string, v: string) => (
    <>
      <dt className="text-ink-secondary">{k}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{v || '—'}</dd>
    </>
  )
  return (
    <>
      <header onPointerDown={arrastre} className={`flex items-center justify-between gap-2 border-b border-separator px-4 py-2 ${arrastre ? 'cursor-grab touch-none select-none active:cursor-grabbing' : ''}`}>
        <span className="eyebrow truncate">
          Ficha · {nombreEdificio(s.edificio)} · {s.nivel}
        </span>
        <div className="flex shrink-0 gap-0.5" onPointerDown={(e) => e.stopPropagation()}>
          <button className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Acercar al espacio" title="Acercar al espacio" onClick={() => useEncuadre.getState().pedir({ tipo: 'espacio', key: s.guid })}>
            <Icon name="frame" size={14} />
          </button>
          <button className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cerrar ficha" title="Cerrar (Esc)" onClick={() => set({ seleccion: null })}>
            <Icon name="close" size={14} />
          </button>
        </div>
      </header>
      <div className="px-4 py-3">
        <div className="num text-caption text-ink-secondary">{s.id}</div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: catVar(s.categoria) }} />
          <h2 className="text-headline">{s.nombre}</h2>
          <span className="text-caption text-ink-secondary">{s.categoria}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {pv ? <Etiqueta tono="warn">Por validar</Etiqueta> : <Etiqueta>✓ Completo</Etiqueta>}
          {geoRevisar && <Etiqueta tono="crit">Geometría por revisar</Etiqueta>}
          {compartido && <Etiqueta>Compartido entre equipos</Etiqueta>}
          {s.zona && <Etiqueta>Zona contenedora</Etiqueta>}
        </div>

        <div className="mt-3 grid grid-cols-[1.2fr_0.8fr_1.2fr] gap-2">
          {dato(
            'Área',
            <>
              {fmt(s.area, 2)} <small className="text-caption text-ink-secondary">m²</small>
            </>,
            'Huella en planta (área programada neta)',
          )}
          {dato('Puestos', fmt(s.puestos), 'Reglas de puestos por tipo de espacio')}
          {dato('Pers. : puesto', s.puestos > 0 ? (s.nCuarto ? ratio(s.nCuarto, s.puestos) : '0 pers.') : '—', 'Personas del cuarto (sin errores de ubicación) : puestos, normalizado a 1 persona')}
        </div>
        {lect && (
          <p className="mt-2 rounded-control border-l-[3px] bg-panel-sunken px-2.5 py-1.5 text-caption" style={{ borderColor: lect.tono ? TONO[lect.tono] : 'var(--st-good)' }}>
            {lect.texto}
          </p>
        )}

        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-[3px] text-caption">
          {attr('Asientos', s.asientosTxt)}
          {attr('Capacidad', s.capacidad != null ? String(s.capacidad) : 'No aplica')}
          {attr('Reservable', s.reservable)}
          {attr('Vicerrectoría', s.vicerrectoria)}
          {attr('Dirección', s.direccion)}
          {attr('Edificio', nombreEdificio(s.edificio))}
          {attr('Nivel', s.nivelEtiqueta && s.nivelEtiqueta !== s.nivel ? `${s.nivel} · ${s.nivelEtiqueta}` : s.nivel)}
          {attr('Tipología', s.tipologia)}
        </dl>

        <Caracteristicas guid={s.guid} />

        {(pv || geoRevisar || s.notas.length > 0) && (
          <>
            <h3 className="eyebrow mt-3">{pv ? 'Por validar' : 'Notas'}</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-caption">
              {s.motivos.map((m) => (
                <li key={m}>{m}</li>
              ))}
              {geoRevisar && <li>Geometría: área {fmt(s.area, 2)} m² &lt; 1</li>}
              {s.notas.map((n) => (
                <li key={n} className="text-ink-secondary">
                  {n}
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="eyebrow mt-3">Personas asignadas (en alcance)</h3>
        {s.gente.length ? (
          <>
            <div className="mt-1">
              <Barra label="Administrativo" n={enCuarto.filter((p) => p.grupo === 'Administrativo').length} total={enCuarto.length} />
              <Barra label="Profesor" n={enCuarto.filter((p) => p.grupo === 'Profesor').length} total={enCuarto.length} />
            </div>
            <div className="mt-2 text-caption text-ink-secondary">Por confianza</div>
            <div>
              <Barra label="Alta · ID exacto" n={conf.Alta} total={enCuarto.length} />
              <Barra label="Media · padre" n={conf.Media} total={enCuarto.length} />
              <Barra label="Baja · estimado" n={conf.Baja} total={enCuarto.length} />
            </div>
            <p className="mt-1.5 text-caption text-ink-secondary">
              Flotantes: {nFlot} de {enCuarto.length}
              {nErr > 0 && <span style={{ color: 'var(--st-crit)' }}> · {nErr} con error de ubicación (no cuentan en este cuarto)</span>}
            </p>
            <details className="mt-1.5 text-caption">
              <summary className="cursor-pointer font-medium">
                Ver {s.gente.length} persona{s.gente.length === 1 ? '' : 's'}
              </summary>
              <table className="mt-1 w-full border-collapse">
                <thead>
                  <tr className="text-left text-ink-secondary">
                    <th className="py-1 pr-2 font-medium">Persona</th>
                    <th className="py-1 pr-2 font-medium">Grupo</th>
                    <th className="py-1 pr-2 font-medium">Confianza</th>
                    <th className="py-1 font-medium">Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {s.gente.map((p, i) => (
                    <tr key={`${p.persona}-${i}`} className="border-t border-separator align-top">
                      <td className="num py-1 pr-2">{p.persona}</td>
                      <td className="py-1 pr-2">{p.grupo}</td>
                      <td className="py-1 pr-2">{p.confianza}</td>
                      <td className="py-1 text-ink-secondary">
                        {[p.flotante && 'Flotante', p.errorUbicacion && p.observacion, p.nivel && p.nivel !== s.nivel && `Nivel en base: ${p.nivel}`, p.tipoUso === 'Compartido' && 'Uso compartido']
                          .filter(Boolean)
                          .join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ) : (
          <p className="mt-1 text-caption text-ink-secondary">Sin personas asignadas.</p>
        )}
        <p className="mt-3 border-t border-separator pt-2 text-caption text-ink-tertiary">Área programada neta. «Persona : puesto» no mide el uso real: no hay datos de asistencia.</p>
      </div>
    </>
  )
}

/** Posición de la ficha flotante (se recuerda entre selecciones mientras la página siga abierta). */
let ultima: { x: number; y: number } | null = null

/** Ficha flotante sobre el visor (solo escritorio). Va dentro del contenedor `relative` del visor. */
export function FichaFlotante() {
  const s = useEspacio()
  const caja = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(ultima)
  // sin posición guardada: arriba a la derecha del visor
  useLayoutEffect(() => {
    if (!s || pos || !caja.current?.parentElement) return
    const w = caja.current.parentElement.clientWidth
    setPos({ x: Math.max(12, w - caja.current.offsetWidth - 12), y: 12 })
  }, [s, pos])
  // si el visor se achica, la ficha no se queda fuera
  useEffect(() => {
    const p = caja.current?.parentElement
    if (!p) return
    const ro = new ResizeObserver(() => setPos((q) => (q && caja.current ? { x: Math.max(0, Math.min(q.x, p.clientWidth - caja.current.offsetWidth)), y: Math.max(0, Math.min(q.y, p.clientHeight - 48)) } : q)))
    ro.observe(p)
    return () => ro.disconnect()
  }, [s])
  if (!s) return null
  const arrastre = (e: React.PointerEvent) => {
    const el = caja.current
    const p = el?.parentElement
    if (!el || !p || e.button !== 0) return
    const r = el.getBoundingClientRect()
    const dx = e.clientX - r.left
    const dy = e.clientY - r.top
    const h = e.currentTarget as HTMLElement
    try {
      h.setPointerCapture(e.pointerId)
    } catch {
      // puntero ya liberado: se arrastra sin captura
    }
    const mover = (ev: PointerEvent) => {
      const vp = p.getBoundingClientRect()
      const q = { x: Math.max(0, Math.min(vp.width - r.width, ev.clientX - vp.left - dx)), y: Math.max(0, Math.min(vp.height - 48, ev.clientY - vp.top - dy)) }
      ultima = q
      setPos(q)
    }
    const soltar = () => {
      h.removeEventListener('pointermove', mover)
      h.removeEventListener('pointerup', soltar)
      h.removeEventListener('pointercancel', soltar)
    }
    h.addEventListener('pointermove', mover)
    h.addEventListener('pointerup', soltar)
    h.addEventListener('pointercancel', soltar)
  }
  return (
    <section
      ref={caja}
      aria-label="Ficha del espacio"
      className="glass sheet-in pointer-events-auto absolute z-20 hidden w-[22rem] overflow-y-auto overscroll-contain lg:block"
      style={{ left: pos?.x ?? 0, top: pos?.y ?? 12, maxHeight: `calc(100% - ${(pos?.y ?? 12) + 12}px)`, visibility: pos ? 'visible' : 'hidden' }}
    >
      <ContenidoFicha s={s} arrastre={arrastre} />
    </section>
  )
}

/** La ficha dentro del panel, para pantallas chicas (en escritorio flota sobre el visor). */
export function FichaPanel() {
  const s = useEspacio()
  if (!s) return null
  return (
    <section aria-label="Espacio seleccionado" className="sheet-in border-b border-separator bg-panel-sunken lg:hidden">
      <ContenidoFicha s={s} />
    </section>
  )
}

// Franja de KPIs en dos filas: la del modelo (m², puestos, densidades, colaboración, socialización y datos
// verificados, con su barra de avance en amarillo) y, en gris, la de colaboradores (personas, persona : puesto, asignación, %
// flotantes) con el conteo de salas y booths, compacta (una línea) por omisión y que la flechita junto a «Colaboradores» expande.
// Las cifras siguen a la selección (un espacio) o, sin ella, a los filtros. Al pasar el puntero (o al dar clic, en
// pantallas táctiles) sobre una cifra se abre un panel con de dónde sale: su fórmula y la cuenta. Se cierra al alejarse.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { KPIS_PRINCIPALES, KPIS_SECUNDARIOS, type Kpi } from '../engine/metrics.ts'
import { useVista } from '../state/derived.ts'
import { useApp } from '../state/store.ts'
import { Estado, Icon } from './controls.tsx'
import { anilloFoco, useAlcance, useFoco } from './Foco.tsx'
import { catVar, edificioVar } from './colors.ts'

/** Panel con de dónde sale una cifra (fórmula y cuenta; nombre y valor ya están en la ficha), debajo de ella o encima. */
function InfoKpi({ k, ancla }: { k: Kpi; ancla: HTMLElement }) {
  const r = ancla.getBoundingClientRect()
  const ancho = Math.min(360, window.innerWidth - 16)
  const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8))
  const abajo = r.bottom + 220 < window.innerHeight
  return createPortal(
    <div
      role="tooltip"
      id={`info-${k.id}`}
      className="panel pointer-events-none fixed z-50 p-3 shadow-sheet"
      style={{ left, width: ancho, ...(abajo ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) }}
    >
      <div className="text-caption">{k.formula}</div>
      <div className="formula mt-1 break-words rounded-control bg-panel-sunken px-2 py-1 text-ink-secondary">{k.sustitucion}</div>
    </div>,
    document.body,
  )
}

/** Abre el panel de una cifra al pasar el puntero, al enfocarla o al darle clic; se cierra al alejarse. */
function useInfo() {
  const ref = useRef<HTMLDivElement>(null)
  const [abierta, setAbierta] = useState(false)
  useEffect(() => {
    if (!abierta) return
    const cerrar = () => setAbierta(false)
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    // en táctil no hay «alejarse»: se cierra al tocar fuera o al desplazar
    const fuera = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && cerrar()
    window.addEventListener('keydown', tecla)
    window.addEventListener('pointerdown', fuera)
    window.addEventListener('scroll', cerrar, true)
    window.addEventListener('resize', cerrar)
    return () => {
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('pointerdown', fuera)
      window.removeEventListener('scroll', cerrar, true)
      window.removeEventListener('resize', cerrar)
    }
  }, [abierta])
  const props = {
    ref,
    tabIndex: 0,
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && setAbierta(true),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === 'mouse' && setAbierta(false),
    onClick: () => setAbierta(true),
    onFocus: () => setAbierta(true),
    onBlur: () => setAbierta(false),
  }
  return { ref, abierta, props }
}

function Celda({ k, grande, acento, compacta }: { k: Kpi; grande?: boolean; acento?: boolean; compacta?: boolean }) {
  // la barra de avance siempre está en su celda (vacía sin dato), para que la franja no cambie de alto
  const avance = acento ? (k.value != null ? Math.max(0, Math.min(100, k.value)) : 0) : null
  const { ref, abierta, props } = useInfo()
  const info = abierta && ref.current && <InfoKpi k={k} ancla={ref.current} />
  // compacta: una sola línea (nombre, cifra y unidad), un tercio de la altura de las celdas del modelo
  if (compacta)
    return (
      <div {...props} aria-describedby={abierta ? `info-${k.id}` : undefined} className="flex min-w-0 cursor-help items-baseline gap-1.5 rounded-control bg-panel-sunken px-3 py-1.5 text-left hover:bg-hover sm:px-4 lg:min-w-[9.5rem] lg:flex-1">
        <span className="eyebrow min-w-0 truncate lg:shrink-0 lg:overflow-visible">{k.label}</span>
        {k.partes ? (
          <span className="num ml-auto flex items-baseline gap-2 whitespace-nowrap lg:ml-0">
            {k.partes.map((x) => (
              <span key={x.etiqueta} title={`${x.valor} ${x.etiqueta}`}>
                <span className="text-label font-semibold">{x.valor}</span> <span className="text-caption text-ink-secondary">{x.corta}</span>
              </span>
            ))}
          </span>
        ) : (
          <>
            <span className="num ml-auto whitespace-nowrap text-label font-semibold lg:ml-0">{k.display}</span>
            {k.unit && <span className="hidden truncate text-caption text-ink-secondary xl:inline">{k.unit}</span>}
          </>
        )}
        {info}
      </div>
    )
  return (
    <div
      {...props}
      aria-describedby={abierta ? `info-${k.id}` : undefined}
      className="group relative flex min-w-0 cursor-help flex-col items-start gap-0.5 rounded-control bg-panel px-3 py-2.5 text-left hover:bg-hover sm:px-4 lg:min-w-[9.5rem] lg:flex-1"
    >
      <span className="eyebrow">{k.label}</span>
      {k.partes ? (
        <span className="num flex items-baseline gap-3 text-title">
          {k.partes.map((x) => (
            <span key={x.etiqueta} className="flex items-baseline gap-1">
              <span>{x.valor}</span>
              <span className="text-[0.45em] font-medium tracking-normal text-ink-secondary">{x.etiqueta}</span>
            </span>
          ))}
        </span>
      ) : (
        <span className={`num flex items-baseline gap-1.5 ${grande ? 'text-hero' : 'text-title'}`}>
          <span>{k.display}</span>
          {k.unit && <span className="text-[0.45em] font-medium tracking-normal text-ink-secondary">{k.unit}</span>}
        </span>
      )}
      {avance != null && (
        // el amarillo solo en la barra: el dato verificado es la confianza de todo lo demás
        <span aria-hidden className="my-0.5 h-[3px] w-full overflow-hidden rounded-pill bg-separator">
          <span className="block h-full rounded-pill" style={{ width: `${avance}%`, background: 'var(--st-warn)' }} />
        </span>
      )}
      <span className="line-clamp-2 text-caption text-ink-tertiary lg:line-clamp-1">{k.estado ? <Estado estado={k.estado} texto={k.sub} /> : k.sub}</span>
      {info}
    </div>
  )
}

/** Flechita junto a «Colaboradores»: expande o compacta esa fila (gira hacia arriba al expandir). */
function BotonColaboradores() {
  const mas = useApp((s) => s.masKpis)
  const set = useApp((s) => s.set)
  const texto = mas ? 'Compactar colaboradores' : 'Expandir colaboradores'
  return (
    <button
      onClick={() => set({ masKpis: !mas })}
      aria-expanded={mas}
      aria-controls="kpis-colaboradores"
      aria-label={texto}
      title={texto}
      className="pressable ml-auto grid h-[24px] w-[24px] shrink-0 place-items-center rounded-control text-ink-secondary hover:bg-hover hover:text-ink"
    >
      <span className={`grid place-items-center transition-transform ${mas ? 'rotate-180' : ''}`}>
        <Icon name="chevron" size={14} />
      </span>
    </button>
  )
}

/** Primera celda: de qué son las cifras (un espacio elegido, los filtros o todo el campus) y cómo regresar. */
function Alcance() {
  const { sel } = useVista()
  const alc = useAlcance()
  const foco = useFoco()
  const set = useApp((s) => s.set)
  const limpiar = useApp((s) => s.limpiarFiltros)
  const color = sel ? catVar(sel.categoria) : foco ? edificioVar(foco) : alc ? 'var(--ink)' : 'var(--fill)'
  const eyebrow = sel ? 'Espacio elegido' : alc ? 'Cifras de' : 'Cifras de'
  const titulo = sel ? sel.id : alc ? alc.titulo : 'Todo el campus'
  const detalle = sel ? sel.nombre : alc ? alc.detalle : 'sin filtros'
  const quitar = sel ? () => set({ seleccion: null }) : alc ? limpiar : null
  return (
    // ancho fijo en escritorio: cambiar de «Todo el campus» a un nombre largo no recorre las cifras de al lado
    <div className="col-span-full flex shrink-0 items-center gap-2 bg-panel px-4 py-2.5 lg:w-[13rem]" role="status" aria-live="polite">
      <span aria-hidden className="h-[34px] w-1 shrink-0 rounded-pill" style={{ background: color }} />
      <div className="flex min-w-0 flex-col">
        <span className="eyebrow">{eyebrow}</span>
        <span className="truncate text-headline">{titulo}</span>
        {/* el renglón del detalle siempre existe (vacío si no hay): la franja no cambia de alto */}
        <span className="truncate text-caption text-ink-secondary">{detalle || '\u00a0'}</span>
      </div>
      {quitar && (
        <button
          onClick={quitar}
          aria-label={sel ? 'Quitar la selección' : 'Quitar los filtros'}
          title={sel ? 'Quitar la selección (Esc)' : 'Quitar los filtros (Esc)'}
          className="pressable grid h-[24px] w-[24px] shrink-0 place-items-center rounded-pill text-ink-secondary hover:bg-hover hover:text-ink"
        >
          <Icon name="close" size={12} />
        </button>
      )}
    </div>
  )
}

export function KpiStrip() {
  const { kpisVista: kpis } = useVista()
  const mas = useApp((s) => s.masKpis)
  const foco = useFoco()
  return (
    <section aria-label="Indicadores de la vista" className="panel mx-gutter shrink-0 overflow-hidden" style={anilloFoco(foco)}>
      {/* fila del modelo. Celular: rejilla de 2 (3 en tableta) con líneas de 1px; escritorio: una fila sin divisiones (el aire separa) */}
      <div className="grid grid-cols-2 gap-px bg-separator sm:grid-cols-3 lg:flex lg:items-stretch lg:gap-0 lg:bg-transparent lg:overflow-x-auto lg:no-scrollbar">
        <Alcance />
        {KPIS_PRINCIPALES.map((id, i) => (
          <Celda key={id} k={kpis[id]} grande={i === 0} acento={id === 'verificados'} />
        ))}
      </div>
      {/* fila de colaboradores, en gris: compacta (una línea) por omisión; el botón de «Cifras de» la expande */}
      <div
        id="kpis-colaboradores"
        className="grid grid-cols-2 gap-px border-t border-separator bg-separator sm:grid-cols-3 lg:flex lg:items-stretch lg:gap-0 lg:overflow-x-auto lg:bg-panel-sunken lg:no-scrollbar [&>button]:bg-panel-sunken"
      >
        <div className={`col-span-full flex shrink-0 items-center gap-2 bg-panel-sunken px-4 lg:w-[13rem] ${mas ? 'py-1.5 lg:py-0' : 'py-1.5'}`}>
          <Icon name="people" size={mas ? 16 : 14} />
          {/* la aclaración (de dónde salen y que no es asistencia) va al pasar el puntero, no a la vista */}
          <span className="eyebrow cursor-help" title="Personas de la capa Empleados, por nivel. No es asistencia.">
            Colaboradores
          </span>
          <BotonColaboradores />
        </div>
        {KPIS_SECUNDARIOS.map((id) => (
          <Celda key={id} k={kpis[id]} compacta={!mas} />
        ))}
      </div>
    </section>
  )
}

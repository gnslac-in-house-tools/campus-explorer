// Franja de KPIs en dos filas: la del modelo (m², puestos, densidades, colaboración, socialización y datos
// verificados, con acento amarillo) y, en gris, la de colaboradores (personas, persona : puesto, asignación, %
// flotantes, puestos sin persona y sobrecupos), compacta (una línea) por omisión y que el botón bajo «Cifras de» expande.
// Las cifras siguen a la selección (un espacio) o, sin ella, a los filtros. Clic en una cifra: su
// fórmula en la calculadora.
import { KPIS_PRINCIPALES, KPIS_SECUNDARIOS, type Kpi } from '../engine/metrics.ts'
import { useVista } from '../state/derived.ts'
import { useApp } from '../state/store.ts'
import { Estado, Icon } from './controls.tsx'
import { anilloFoco, useAlcance, useFoco } from './Foco.tsx'
import { catVar, edificioVar } from './colors.ts'

function Celda({ k, grande, acento, compacta }: { k: Kpi; grande?: boolean; acento?: boolean; compacta?: boolean }) {
  const abrir = () => {
    useApp.getState().set({ calculadora: true })
    requestAnimationFrame(() => document.getElementById(`kpi-${k.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }
  const avance = acento && k.value != null ? Math.max(0, Math.min(100, k.value)) : null
  const tip = `${k.formula}
${k.sustitucion}

Clic: ver y ajustar en la calculadora`
  // compacta: una sola línea (nombre, cifra y unidad), un tercio de la altura de las celdas del modelo
  if (compacta)
    return (
      <button onClick={abrir} title={`${k.sub}

${tip}`} className="flex min-w-0 items-baseline gap-1.5 bg-panel-sunken px-3 py-1.5 text-left transition hover:bg-hover sm:px-4 lg:min-w-[9.5rem] lg:flex-1">
        <span className="eyebrow min-w-0 truncate lg:shrink-0 lg:overflow-visible">{k.label}</span>
        <span className="num ml-auto whitespace-nowrap text-label font-semibold lg:ml-0">{k.display}</span>
        {k.unit && <span className="hidden truncate text-caption text-ink-secondary xl:inline">{k.unit}</span>}
      </button>
    )
  return (
    <button
      onClick={abrir}
      title={tip}
      className={`group relative flex min-w-0 flex-col items-start gap-0.5 px-3 py-2.5 text-left transition hover:bg-hover sm:px-4 lg:min-w-[9.5rem] lg:flex-1 ${acento ? 'bg-[color-mix(in_srgb,var(--st-warn)_9%,var(--panel))]' : 'bg-panel'}`}
    >
      {/* acento amarillo: el dato verificado es la confianza de todo lo demás */}
      {acento && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: 'var(--st-warn)' }} />}
      <span className="eyebrow">{k.label}</span>
      <span className={`num flex items-baseline gap-1.5 ${grande ? 'text-hero' : 'text-title'}`}>
        <span>{k.display}</span>
        {k.unit && <span className="text-[0.45em] font-medium tracking-normal text-ink-secondary">{k.unit}</span>}
      </span>
      {avance != null && (
        <span aria-hidden className="my-0.5 h-[4px] w-full overflow-hidden rounded-pill bg-separator">
          <span className="block h-full rounded-pill" style={{ width: `${avance}%`, background: 'var(--st-warn)' }} />
        </span>
      )}
      <span className="line-clamp-2 text-caption text-ink-secondary lg:line-clamp-1">{k.estado ? <Estado estado={k.estado} texto={k.sub} /> : k.sub}</span>
    </button>
  )
}

/** Expande o compacta la fila de colaboradores (va debajo de «Cifras de…»). */
function BotonColaboradores() {
  const mas = useApp((s) => s.masKpis)
  const set = useApp((s) => s.set)
  return (
    <button
      onClick={() => set({ masKpis: !mas })}
      aria-expanded={mas}
      aria-controls="kpis-colaboradores"
      className="pressable mt-1 flex w-fit items-center gap-1 whitespace-nowrap rounded-pill border border-separator px-2 py-[1px] text-caption font-medium text-ink-secondary hover:bg-hover hover:text-ink"
    >
      <Icon name="people" size={12} />
      {mas ? 'Compactar colaboradores' : 'Expandir colaboradores'}
      <span className={`transition ${mas ? 'rotate-180' : ''}`}>
        <Icon name="chevron" size={12} />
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
    <div className="col-span-full flex shrink-0 items-center gap-2 bg-panel px-4 py-2.5 lg:max-w-[17rem]" role="status" aria-live="polite">
      <span aria-hidden className="h-[34px] w-1 shrink-0 rounded-pill" style={{ background: color }} />
      <div className="flex min-w-0 flex-col">
        <span className="eyebrow">{eyebrow}</span>
        <span className="truncate text-headline">{titulo}</span>
        {detalle && <span className="truncate text-caption text-ink-secondary">{detalle}</span>}
        <BotonColaboradores />
      </div>
      {quitar && (
        <button
          onClick={quitar}
          aria-label={sel ? 'Quitar la selección' : 'Quitar los filtros'}
          title={sel ? 'Quitar la selección (Esc)' : 'Quitar los filtros'}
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
      {/* fila del modelo. Celular: rejilla de 2 (3 en tableta) con líneas de 1px; escritorio: una fila */}
      <div className="grid grid-cols-2 gap-px bg-separator sm:grid-cols-3 lg:flex lg:items-stretch lg:gap-0 lg:divide-x lg:divide-separator lg:bg-transparent lg:overflow-x-auto lg:no-scrollbar">
        <Alcance />
        {KPIS_PRINCIPALES.map((id, i) => (
          <Celda key={id} k={kpis[id]} grande={i === 0} acento={id === 'verificados'} />
        ))}
      </div>
      {/* fila de colaboradores, en gris: compacta (una línea) por omisión; el botón de «Cifras de» la expande */}
      <div
        id="kpis-colaboradores"
        className="grid grid-cols-2 gap-px border-t border-separator bg-separator sm:grid-cols-3 lg:flex lg:items-stretch lg:gap-0 lg:divide-x lg:divide-separator lg:overflow-x-auto lg:bg-panel-sunken lg:no-scrollbar [&>button]:bg-panel-sunken"
      >
        <div className={`col-span-full hidden shrink-0 items-center gap-2 px-4 lg:flex lg:w-[17rem] lg:max-w-[17rem] ${mas ? '' : 'py-1.5'}`}>
          <Icon name="people" size={mas ? 16 : 14} />
          <div className={`flex min-w-0 ${mas ? 'flex-col' : 'items-baseline gap-2'}`}>
            <span className="eyebrow">Colaboradores</span>
            <span className="truncate text-caption text-ink-secondary">{mas ? 'capa Empleados, por nivel · no es asistencia' : 'no es asistencia'}</span>
          </div>
        </div>
        {KPIS_SECUNDARIOS.map((id) => (
          <Celda key={id} k={kpis[id]} compacta={!mas} />
        ))}
      </div>
    </section>
  )
}

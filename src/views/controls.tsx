// Controles base al estilo de gfit: segmentado, chip, botón de barra, íconos de trazo (SVG, sin emoji).
import type { ReactNode } from 'react'

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
  wrap = false,
}: {
  value: T
  options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]
  onChange: (v: T) => void
  label: string
  size?: 'sm' | 'md'
  /** Que las opciones bajen de renglón si no caben (en paneles angostos). */
  wrap?: boolean
}) {
  return (
    // sin riel de fondo: las opciones en gris y la elegida con un fondo tenue (el riel con pastilla blanca hacía ruido)
    <div role="radiogroup" aria-label={label} className={`inline-flex max-w-full flex-wrap gap-0.5 ${wrap ? '' : 'shrink-0 flex-nowrap'}`}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`pressable whitespace-nowrap rounded-segment-pill font-medium ${size === 'sm' ? 'px-2 py-[3px] text-caption' : 'px-3 py-1 text-label'} ${
              on ? 'bg-hover text-ink' : 'text-ink-secondary hover:bg-hover hover:text-ink'
            } disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink-secondary`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Selector compacto «Etiqueta Valor ⌄» para listas largas de opciones (en vez de un segmentado con todas a la vista).
 * Mide siempre lo que su opción más larga: cambiar de opción no mueve lo que está a su lado.
 */
export function Selector<T extends string>({
  etiqueta,
  label,
  value,
  options,
  onChange,
  size = 'sm',
}: {
  etiqueta: string
  label: string
  value: T
  options: { value: T; label: string; title?: string }[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
}) {
  const md = size === 'md'
  return (
    <label className={`pressable relative inline-flex w-fit shrink-0 items-center gap-1.5 rounded-control hover:bg-hover ${md ? 'h-[30px] pl-2.5 pr-7 text-label' : 'h-[28px] pl-2 pr-6 text-caption'}`}>
      <span className="text-ink-secondary">{etiqueta}</span>
      {/* el ancho: todas las opciones en la misma celda, invisibles; el selector ocupa la más ancha */}
      <span className="inline-grid">
        {options.map((o) => (
          <span key={o.value} aria-hidden className="invisible col-start-1 row-start-1 h-0 whitespace-nowrap font-medium">
            {o.label}
          </span>
        ))}
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          aria-label={label}
          className="col-start-1 row-start-1 w-full cursor-pointer appearance-none bg-transparent font-medium text-ink outline-none"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} title={o.title}>
              {o.label}
            </option>
          ))}
        </select>
      </span>
      <span aria-hidden className={`pointer-events-none absolute text-ink-secondary ${md ? 'right-2' : 'right-1.5'}`}>
        <Icon name="chevron" size={md ? 14 : 13} />
      </span>
    </label>
  )
}

/** Botón de ícono sin caja: gris, con fondo tenue al pasar el puntero o si está activo. */
export function BotonIcono({ label, onClick, children, active, disabled }: { label: string; onClick: () => void; children: ReactNode; active?: boolean; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      className={`pressable grid h-[28px] w-[28px] shrink-0 place-items-center rounded-control ${active ? 'bg-hover text-ink' : 'text-ink-secondary hover:bg-hover hover:text-ink'} disabled:opacity-35 disabled:hover:bg-transparent`}
    >
      {children}
    </button>
  )
}

export function Chip({ on, onClick, children, count, color }: { on: boolean; onClick: () => void; children: ReactNode; count?: number; color?: string }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={`pressable inline-flex min-h-[28px] items-center gap-1.5 rounded-pill border px-2.5 text-caption font-medium ${
        on ? 'border-ink bg-ink text-on-ink' : 'border-separator bg-panel text-ink hover:bg-hover'
      }`}
    >
      {color && <span aria-hidden className="h-2 w-2 shrink-0 rounded-pill" style={{ background: color }} />}
      <span className="truncate">{children}</span>
      {count != null && <span className={`num ${on ? 'text-on-ink opacity-70' : 'text-ink-secondary'}`}>{count}</span>}
    </button>
  )
}

export function BarButton({
  onClick,
  children,
  active,
  label,
  disabled,
}: {
  onClick: () => void
  children: ReactNode
  active?: boolean
  label: string
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      className={`pressable relative inline-flex h-[32px] min-w-[32px] items-center justify-center gap-1.5 rounded-control px-2 text-label font-medium ${
        active ? 'bg-hover text-ink' : 'text-ink hover:bg-hover'
      } disabled:opacity-40`}
    >
      {children}
    </button>
  )
}

const PATHS: Record<string, ReactNode> = {
  filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  calc: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8M8 12h2M12 12h0.01M15 12h1M8 16h2M12 16h0.01M15 16h1" />
    </>
  ),
  upload: <path d="M12 16V4m0 0-4 4m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  frame: <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />,
  reset: <path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" />,
  check: <path d="m5 12 5 5 9-10" />,
  alert: <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  layers: <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" />,
  people: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 6.5M21 20a6 6 0 0 0-3.5-5.4" />,
  arrowUp: <path d="M12 19V5m0 0-6 6m6-6 6 6" />,
  arrowsDown: <path d="m7 5 5 5 5-5M7 13l5 5 5-5" />,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />,
  table: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M3 14h18M9 9v11" />
    </>
  ),
}

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  )
}

/** Cabecera de sección en el panel. */
export function Section({ title, aside, children, id }: { title: string; aside?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="border-b border-separator px-panel-pad py-4 last:border-b-0">
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 id={id} className="eyebrow">
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  )
}

/** Indicador de estado: siempre ícono + texto, nunca solo color. */
export function Estado({ estado, texto }: { estado?: 'good' | 'warn' | 'crit'; texto: string }) {
  if (!estado) return <span className="text-ink-secondary">{texto}</span>
  // texto en los tonos de estado de gfit (≥ 4.5:1), no en los de marca de datos
  const c = estado === 'good' ? 'var(--status-within)' : estado === 'warn' ? 'var(--ink-secondary)' : 'var(--status-over)'
  const glyph = estado === 'good' ? '▼' : estado === 'crit' ? '▲' : '●'
  return (
    <span className="inline-flex items-center gap-1 font-medium" style={{ color: estado === 'warn' ? undefined : c }}>
      <span aria-hidden>{glyph}</span>
      {texto}
    </span>
  )
}

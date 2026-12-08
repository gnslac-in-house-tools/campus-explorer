// Tabla de una vista (madre, rama o sub-rama), virtualizada a mano: filas de 28 px, solo las visibles más 10 de
// margen, encabezado fijo y ancho de columna por contenido (hasta 320 px). Opcional: botón por encabezado
// (filtro), fila de vacías bajo los encabezados y selección de filas.
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Vista } from '../../engine/datos/recetas.ts'
import { fmt } from '../../engine/format.ts'
import { ALTO_FILA, anchosColumnas, rangoVisible } from './logica.ts'

const ANCHO_NUMERO = 56

export interface SeleccionFilas {
  /** Índices de fila de la vista. */
  marcadas: Set<number>
  onCambiar: (s: Set<number>) => void
}

export function TablaDatos({
  vista,
  encabezado,
  vacias,
  seleccion,
  vacio,
}: {
  vista: Vista
  /** Algo más en la celda de encabezado (el botón de filtro). */
  encabezado?: (columna: string) => ReactNode
  /** Vacías por columna: una fila bajo los encabezados. */
  vacias?: Record<string, number>
  seleccion?: SeleccionFilas
  /** Qué decir si no hay columnas. */
  vacio?: ReactNode
}) {
  const { tabla, llaves } = vista
  const caja = useRef<HTMLDivElement>(null)
  const [scroll, setScroll] = useState(0)
  const [alto, setAlto] = useState(600)
  const ultima = useRef<number | null>(null)

  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    setAlto(el.clientHeight)
    const ro = new ResizeObserver(() => setAlto(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const anchos = useMemo(() => anchosColumnas(tabla), [tabla])
  const total = anchos.reduce((a, b) => a + b, ANCHO_NUMERO)
  const filasEncabezado = vacias ? 2 : 1
  const { desde, hasta } = rangoVisible(Math.max(0, scroll - filasEncabezado * ALTO_FILA), alto, ALTO_FILA, tabla.filas.length)

  const marcar = (i: number, rango: boolean) => {
    if (!seleccion) return
    const s = new Set(seleccion.marcadas)
    if (rango && ultima.current !== null) {
      const [a, b] = ultima.current < i ? [ultima.current, i] : [i, ultima.current]
      for (let k = a; k <= b; k++) s.add(k)
    } else if (s.has(i)) s.delete(i)
    else s.add(i)
    ultima.current = i
    seleccion.onCambiar(s)
  }
  const todas = !!seleccion && seleccion.marcadas.size > 0 && seleccion.marcadas.size === tabla.filas.length

  return (
    <div ref={caja} className="relative h-full overflow-auto bg-panel" onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
      {!tabla.columnas.length ? (
        <div className="grid h-full place-items-center p-6 text-body text-ink-secondary">{vacio ?? 'Sin columnas.'}</div>
      ) : (
        <table className="border-separate border-spacing-0 text-caption" style={{ width: total, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: ANCHO_NUMERO }} />
            {anchos.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr style={{ height: ALTO_FILA }}>
              <th className="sticky left-0 top-0 z-30 border-b border-r border-separator bg-panel-sunken px-2 text-left font-medium text-ink-secondary">
                {seleccion ? (
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todas las filas"
                    checked={todas}
                    onChange={() => seleccion.onCambiar(todas ? new Set() : new Set(tabla.filas.map((_, i) => i)))}
                    className="h-3.5 w-3.5 accent-[var(--ink)]"
                  />
                ) : (
                  '#'
                )}
              </th>
              {tabla.columnas.map((c) => (
                <th key={c} className="sticky top-0 z-20 border-b border-r border-separator bg-panel-sunken px-2 text-left font-semibold" title={c}>
                  <div className="flex items-center gap-1">
                    <span className="min-w-0 flex-1 truncate">{c}</span>
                    {encabezado?.(c)}
                  </div>
                </th>
              ))}
            </tr>
            {vacias && (
              <tr style={{ height: ALTO_FILA }}>
                <th
                  className="sticky left-0 z-30 border-b border-r border-separator bg-panel-sunken px-2 text-left font-normal text-ink-secondary"
                  style={{ top: ALTO_FILA }}
                  title="Celdas vacías por columna"
                >
                  vacías
                </th>
                {tabla.columnas.map((c) => (
                  <th
                    key={c}
                    className={`sticky z-20 border-b border-r border-separator bg-panel-sunken px-2 text-left font-normal num ${vacias[c] ? 'text-ink' : 'text-ink-secondary'}`}
                    style={{ top: ALTO_FILA }}
                  >
                    {vacias[c] ? fmt(vacias[c]) : '—'}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {desde > 0 && <tr style={{ height: desde * ALTO_FILA }} aria-hidden />}
            {tabla.filas.slice(desde, hasta).map((f, k) => {
              const i = desde + k
              const on = seleccion?.marcadas.has(i) ?? false
              return (
                <tr
                  key={i}
                  style={{ height: ALTO_FILA }}
                  className={on ? 'bg-grid-soft' : 'hover:bg-hover'}
                  onClick={seleccion ? (e) => marcar(i, e.shiftKey) : undefined}
                >
                  <td className="sticky left-0 z-10 truncate border-b border-r border-separator bg-panel-sunken px-2 text-ink-secondary num" title={`Llave de fila: ${llaves[i]}`}>
                    {seleccion ? (
                      <label className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={on}
                          aria-label={`Seleccionar fila ${i + 1}`}
                          onChange={(e) => marcar(i, (e.nativeEvent as MouseEvent).shiftKey)}
                          className="h-3.5 w-3.5 accent-[var(--ink)]"
                        />
                        {i + 1}
                      </label>
                    ) : (
                      i + 1
                    )}
                  </td>
                  {f.map((v, j) => (
                    <td key={j} className="truncate border-b border-r border-separator px-2" title={v.length > 30 ? v : undefined}>
                      {v}
                    </td>
                  ))}
                </tr>
              )
            })}
            {hasta < tabla.filas.length && <tr style={{ height: (tabla.filas.length - hasta) * ALTO_FILA }} aria-hidden />}
          </tbody>
        </table>
      )}
      {!!tabla.columnas.length && !tabla.filas.length && <div className="p-6 text-center text-body text-ink-secondary">Ninguna fila.</div>}
    </div>
  )
}

// Filtro tipo Excel de una columna de la sub-rama: valores con su conteo, buscar, «(vacías)» y «Seleccionar todo».
// Los valores salen de las filas que dejan pasar los demás filtros (como en Excel).
import { useMemo, useState } from 'react'
import type { FiltroColumna } from '../../engine/datos/proyecto.ts'
import { fmt } from '../../engine/format.ts'
import { Icon } from '../controls.tsx'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, useEscape } from '../Dialogo.tsx'
import { filtroDesdeMarcas } from './logica.ts'

const MAX_LISTA = 300
const ANCHO = 288

const plano = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Botón del encabezado: se marca si la columna tiene filtro. */
export function BotonFiltro({ activo, onAbrir, columna }: { activo: boolean; onAbrir: (r: DOMRect) => void; columna: string }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation()
        onAbrir(e.currentTarget.getBoundingClientRect())
      }}
      aria-label={`Filtrar ${columna}${activo ? ' (con filtro)' : ''}`}
      title={activo ? 'Con filtro' : 'Filtrar'}
      className={`pressable grid h-[20px] w-[20px] shrink-0 place-items-center rounded-control ${activo ? 'bg-ink text-on-ink' : 'text-ink-secondary hover:bg-hover'}`}
    >
      <Icon name="filter" size={12} />
    </button>
  )
}

export function MenuFiltro({
  columna,
  opciones,
  filtro,
  ancla,
  onAplicar,
  onCerrar,
}: {
  columna: string
  /** Valores distintos con su conteo; '' son las vacías. */
  opciones: { valor: string; n: number }[]
  filtro: FiltroColumna | undefined
  ancla: DOMRect
  onAplicar: (f: FiltroColumna | null) => void
  onCerrar: () => void
}) {
  useEscape(onCerrar)
  const nVacias = opciones.find((o) => o.valor === '')?.n ?? 0
  // los valores del filtro que ya no aparecen en el Excel se muestran con 0 para poder quitarlos
  const valores = useMemo(() => {
    const hay = opciones.filter((o) => o.valor !== '')
    const presentes = new Set(hay.map((o) => o.valor))
    const idos = (filtro?.valores ?? []).filter((v) => !presentes.has(v)).map((valor) => ({ valor, n: 0 }))
    return [...hay, ...idos]
  }, [opciones, filtro])
  const hayVacias = nVacias > 0 || !!filtro?.vacias
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(filtro ? filtro.valores : valores.map((o) => o.valor)))
  const [vacias, setVacias] = useState<boolean>(filtro ? filtro.vacias : true)
  const [q, setQ] = useState('')

  const visibles = useMemo(() => (q.trim() ? valores.filter((o) => plano(o.valor).includes(plano(q.trim()))) : valores), [valores, q])
  const conVacias = hayVacias && !q.trim()
  const todoMarcado = visibles.every((o) => marcados.has(o.valor)) && (!conVacias || vacias)
  const ninguno = !valores.some((o) => marcados.has(o.valor)) && !(hayVacias && vacias)

  const alternarTodo = () => {
    const s = new Set(marcados)
    for (const o of visibles) {
      if (todoMarcado) s.delete(o.valor)
      else s.add(o.valor)
    }
    setMarcados(s)
    if (conVacias) setVacias(!todoMarcado)
  }
  const alternar = (v: string) => {
    const s = new Set(marcados)
    if (s.has(v)) s.delete(v)
    else s.add(v)
    setMarcados(s)
  }
  const aceptar = () => {
    if (ninguno) return
    onAplicar(filtroDesdeMarcas(valores.map((o) => o.valor), hayVacias, marcados, hayVacias && vacias))
  }

  const left = Math.max(8, Math.min(ancla.left, window.innerWidth - ANCHO - 8))
  const top = Math.min(ancla.bottom + 4, window.innerHeight - 200)
  return (
    <>
      <div className="fixed inset-0 z-50" onClick={onCerrar} aria-hidden />
      <div
        role="dialog"
        aria-label={`Filtro de ${columna}`}
        className="panel fixed z-50 flex flex-col shadow-sheet"
        style={{ left, top, width: ANCHO, maxHeight: `calc(100svh - ${top + 8}px)` }}
      >
        <div className="border-b border-separator p-2">
          <div className="mb-1.5 truncate text-label font-semibold" title={columna}>
            {columna}
          </div>
          <label className="flex items-center gap-1.5 rounded-control bg-fill px-2 py-1">
            <Icon name="search" size={13} />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && aceptar()}
              placeholder="Buscar"
              aria-label="Buscar valores"
              className="min-w-0 flex-1 bg-transparent text-caption outline-none"
            />
          </label>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto py-1 text-caption">
          <li>
            <label className="flex cursor-pointer items-center gap-2 px-2 py-1 font-medium hover:bg-hover">
              <input type="checkbox" checked={todoMarcado} onChange={alternarTodo} className="h-3.5 w-3.5 accent-[var(--ink)]" />
              Seleccionar todo{q.trim() ? ' lo encontrado' : ''}
            </label>
          </li>
          {conVacias && (
            <li>
              <label className="flex cursor-pointer items-center gap-2 px-2 py-1 hover:bg-hover">
                <input type="checkbox" checked={vacias} onChange={() => setVacias(!vacias)} className="h-3.5 w-3.5 accent-[var(--ink)]" />
                <span className="min-w-0 flex-1 italic text-ink-secondary">(vacías)</span>
                <span className="num text-ink-secondary">{fmt(nVacias)}</span>
              </label>
            </li>
          )}
          {visibles.slice(0, MAX_LISTA).map((o) => (
            <li key={o.valor}>
              <label className="flex cursor-pointer items-center gap-2 px-2 py-1 hover:bg-hover">
                <input type="checkbox" checked={marcados.has(o.valor)} onChange={() => alternar(o.valor)} className="h-3.5 w-3.5 accent-[var(--ink)]" />
                <span className="min-w-0 flex-1 truncate" title={o.valor}>
                  {o.valor}
                </span>
                <span className="num text-ink-secondary">{o.n ? fmt(o.n) : 'ya no está'}</span>
              </label>
            </li>
          ))}
          {visibles.length > MAX_LISTA && (
            <li className="px-2 py-1 text-ink-secondary">y {fmt(visibles.length - MAX_LISTA)} valores más: escribe para buscarlos.</li>
          )}
          {!visibles.length && <li className="px-2 py-1 text-ink-secondary">Ningún valor coincide.</li>}
        </ul>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-separator p-2">
          {filtro && (
            <button onClick={() => onAplicar(null)} className={`${BOTON_SECUNDARIO} mr-auto`}>
              Quitar filtro
            </button>
          )}
          <button onClick={onCerrar} className={BOTON_SECUNDARIO}>
            Cancelar
          </button>
          <button onClick={aceptar} disabled={ninguno} className={BOTON_PRIMARIO} title={ninguno ? 'Marca al menos un valor' : undefined}>
            Aceptar
          </button>
        </div>
      </div>
    </>
  )
}

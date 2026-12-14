// Indicador de «stats de un edificio»: cuando hay un solo edificio filtrado, los KPIs y el panel lateral son solo de
// ese edificio. Se marca con un contorno sutil en su color y una etiqueta con la salida al conjunto.
import type { CSSProperties } from 'react'
import { edificioFoco, useApp } from '../state/store.ts'
import { edificioVar, nombreEdificio } from './colors.ts'
import { Icon } from './controls.tsx'

export const useFoco = () => useApp((s) => edificioFoco(s.filtros))

const lista = (xs: string[], f: (x: string) => string = (x) => x) => (xs.length > 2 ? `${f(xs[0])} y ${xs.length - 1} más` : xs.map(f).join(' y '))

/** De qué son las cifras: la selección o los filtros, en palabras («Edificio 5 · N2 · Colaboración»). */
export function useAlcance(): { titulo: string; detalle: string } | null {
  const f = useApp((s) => s.filtros)
  const q = useApp((s) => s.busqueda)
  const soloVer = useApp((s) => s.soloVerificados)
  const partes: string[] = []
  if (f.edificio.length) partes.push(lista(f.edificio, nombreEdificio))
  if (f.nivel.length) partes.push(lista(f.nivel))
  const hijo = (k: string) => k.slice(k.indexOf('|') + 1)
  if (f.categoria.length || f.tipo.length) partes.push(lista([...f.categoria, ...f.tipo.map(hijo)]))
  if (f.vicerrectoria.length || f.direccion.length) partes.push(lista([...f.vicerrectoria, ...f.direccion.map(hijo)]))
  if (f.grupo.length) partes.push(lista(f.grupo))
  if (f.grupoEsp.length || f.grupoTipo.length) partes.push(lista([...f.grupoEsp, ...f.grupoTipo.map(hijo)]))
  if (f.tipologia.length) partes.push(lista(f.tipologia))
  if (f.reservable.length) partes.push(`reservable: ${lista(f.reservable)}`)
  if (f.validacion.length) partes.push(lista(f.validacion))
  if (q.trim()) partes.push(`«${q.trim()}»`)
  if (soloVer) partes.push('solo verificados')
  if (!partes.length) return null
  return { titulo: partes[0], detalle: partes.slice(1).join(' · ') }
}

/** Contorno sutil (inset, para no mover el layout) en el color del edificio. */
export const anilloFoco = (foco: string | null): CSSProperties | undefined =>
  foco ? { boxShadow: `inset 0 0 0 1.5px ${edificioVar(foco)}, var(--shadow-panel)` } : undefined

export function EtiquetaFoco({ variante }: { variante: 'celda' | 'barra' }) {
  const foco = useFoco()
  const enfocar = useApp((s) => s.enfocar)
  // la barra del panel siempre ocupa su renglón (sin edificio: «Stats del conjunto»), para que aparecer no empuje el panel
  if (!foco && variante === 'celda') return null
  if (!foco)
    return (
      <div role="status" className="sticky top-0 z-10 flex h-[41px] items-center gap-2 border-b border-separator bg-panel px-panel-pad">
        <span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-fill" />
        <span className="text-label text-ink-secondary">Stats del conjunto</span>
      </div>
    )
  const quitar = (
    <button
      onClick={() => enfocar(null)}
      aria-label="Ver stats del conjunto"
      title="Ver stats del conjunto"
      className="pressable grid h-[24px] w-[24px] shrink-0 place-items-center rounded-pill text-ink-secondary hover:bg-hover hover:text-ink"
    >
      <Icon name="close" size={12} />
    </button>
  )
  if (variante === 'celda')
    return (
      <div className="col-span-full flex shrink-0 items-center gap-2 bg-panel px-4 py-2.5" role="status">
        <span aria-hidden className="h-[32px] w-1 rounded-pill" style={{ background: edificioVar(foco) }} />
        <div className="flex flex-col">
          <span className="eyebrow">Stats de</span>
          <span className="whitespace-nowrap text-headline">{nombreEdificio(foco)}</span>
        </div>
        {quitar}
      </div>
    )
  return (
    <div role="status" className="sticky top-0 z-10 flex h-[41px] items-center gap-2 border-b border-separator bg-panel px-panel-pad">
      <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: edificioVar(foco) }} />
      <span className="text-label">
        Stats de <b className="font-semibold">{nombreEdificio(foco)}</b>
      </span>
      <span className="ml-auto" />
      {quitar}
    </div>
  )
}

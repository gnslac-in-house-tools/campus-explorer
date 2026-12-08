// Columnas de una rama (eje Y): casillas, buscar y arrastrar para reordenar. Las columnas que la rama pide pero
// ya no están en el Excel se muestran marcadas como faltantes, para quitarlas.
import { useState } from 'react'
import { Icon } from '../controls.tsx'
import { moverColumna } from './logica.ts'

const plano = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function SelectorColumnas({
  columnas,
  disponibles,
  onCambiar,
}: {
  /** Las de la rama, en su orden. */
  columnas: string[]
  /** Las de la madre, en su orden. */
  disponibles: string[]
  onCambiar: (columnas: string[], etiqueta: string) => void
}) {
  const [q, setQ] = useState('')
  const [arrastrando, setArrastrando] = useState<number | null>(null)
  const [sobre, setSobre] = useState<number | null>(null)
  const existe = new Set(disponibles)
  const incluidas = new Set(columnas)
  const pasa = (c: string) => !q.trim() || plano(c).includes(plano(q.trim()))
  const resto = disponibles.filter((c) => !incluidas.has(c) && pasa(c))

  const soltar = (hacia: number) => {
    if (arrastrando !== null && arrastrando !== hacia) onCambiar(moverColumna(columnas, arrastrando, hacia), 'Reordenar columnas')
    setArrastrando(null)
    setSobre(null)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-separator p-2">
        <label className="flex items-center gap-1.5 rounded-control bg-fill px-2 py-1">
          <Icon name="search" size={13} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar columna"
            aria-label="Buscar columna"
            className="min-w-0 flex-1 bg-transparent text-caption outline-none"
          />
        </label>
        <div className="flex items-center gap-2 text-caption">
          <span className="flex-1 text-ink-secondary">
            {columnas.length} de {disponibles.length} columnas
          </span>
          <button
            className="pressable rounded-control px-1.5 py-0.5 font-medium hover:bg-hover disabled:opacity-40"
            disabled={disponibles.every((c) => incluidas.has(c))}
            onClick={() => onCambiar([...columnas, ...disponibles.filter((c) => !incluidas.has(c))], 'Todas las columnas')}
          >
            Todas
          </button>
          <button
            className="pressable rounded-control px-1.5 py-0.5 font-medium hover:bg-hover disabled:opacity-40"
            disabled={!columnas.length}
            onClick={() => onCambiar([], 'Ninguna columna')}
          >
            Ninguna
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-1 text-caption">
        {columnas.length > 0 && <div className="eyebrow px-2 pb-1 pt-2">En la rama · arrastra para ordenar</div>}
        <ul>
          {columnas.map((c, i) =>
            pasa(c) ? (
              <li
                key={c}
                draggable
                onDragStart={(e) => {
                  setArrastrando(i)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', c)
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  setSobre(i)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  soltar(i)
                }}
                onDragEnd={() => {
                  setArrastrando(null)
                  setSobre(null)
                }}
                className={`group flex items-center gap-1.5 px-2 py-1 hover:bg-hover ${sobre === i && arrastrando !== null && arrastrando !== i ? 'border-t-2 border-ink' : ''} ${arrastrando === i ? 'opacity-40' : ''}`}
              >
                <span aria-hidden className="cursor-grab select-none text-ink-tertiary">
                  ⋮⋮
                </span>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked
                    onChange={() => onCambiar(columnas.filter((x) => x !== c), `Quitar columna «${c}»`)}
                    className="h-3.5 w-3.5 accent-[var(--ink)]"
                  />
                  <span className={`min-w-0 flex-1 truncate ${existe.has(c) ? '' : 'text-status-over'}`} title={existe.has(c) ? c : `«${c}» ya no está en el Excel`}>
                    {c}
                    {!existe.has(c) && ' (ya no está)'}
                  </span>
                </label>
                <span className="hidden gap-0.5 group-hover:flex group-focus-within:flex">
                  <button
                    aria-label={`Subir ${c}`}
                    disabled={i === 0}
                    onClick={() => onCambiar(moverColumna(columnas, i, i - 1), 'Reordenar columnas')}
                    className="pressable rounded-control p-0.5 hover:bg-fill disabled:opacity-30"
                  >
                    <Icon name="arrowUp" size={12} />
                  </button>
                  <button
                    aria-label={`Bajar ${c}`}
                    disabled={i === columnas.length - 1}
                    onClick={() => onCambiar(moverColumna(columnas, i, i + 1), 'Reordenar columnas')}
                    className="pressable rotate-180 rounded-control p-0.5 hover:bg-fill disabled:opacity-30"
                  >
                    <Icon name="arrowUp" size={12} />
                  </button>
                </span>
              </li>
            ) : null,
          )}
        </ul>
        {resto.length > 0 && <div className="eyebrow px-2 pb-1 pt-3">Disponibles</div>}
        <ul>
          {resto.map((c) => (
            <li key={c}>
              <label className="flex cursor-pointer items-center gap-2 px-2 py-1 hover:bg-hover">
                <span aria-hidden className="invisible select-none">
                  ⋮⋮
                </span>
                <input
                  type="checkbox"
                  checked={false}
                  onChange={() => onCambiar([...columnas, c], `Agregar columna «${c}»`)}
                  className="h-3.5 w-3.5 accent-[var(--ink)]"
                />
                <span className="min-w-0 flex-1 truncate" title={c}>
                  {c}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

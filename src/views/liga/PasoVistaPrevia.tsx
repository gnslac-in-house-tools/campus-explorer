// Paso 2 del asistente: conteos de la liga y lista filtrable de lo que faltó (espacios sin fila, filas sin
// geometría, IDs duplicados en el modelo). El 3D y la planta se pintan: verde ligado, rojo sin fila, gris el resto.
import { useMemo, useState } from 'react'
import type { EspacioLiga, ResultadoId } from '../../engine/datos/ligaId.ts'
import { fmt } from '../../engine/format.ts'
import { Segmented } from '../controls.tsx'
import { CAMPO } from './TablaNormalizacion.tsx'

type Pestaña = 'sinFila' | 'sinGeometria' | 'duplicados'
const MAXIMO = 200

function Conteo({ n, texto, tono }: { n: number; texto: string; tono?: 'ok' | 'mal' | 'aviso' }) {
  const color = tono === 'ok' ? 'var(--status-within)' : tono === 'mal' ? 'var(--status-over)' : tono === 'aviso' ? 'var(--earth)' : undefined
  return (
    <div className="rounded-control bg-panel-sunken px-3 py-2">
      <div className="num text-headline" style={{ color }}>
        {fmt(n)}
      </div>
      <div className="text-caption text-ink-secondary">{texto}</div>
    </div>
  )
}

function Muestra({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />
      {texto}
    </span>
  )
}

export function PasoVistaPrevia({
  resultado,
  espacios,
  onVer,
}: {
  resultado: ResultadoId
  espacios: Map<string, EspacioLiga>
  /** Selecciona el espacio en el visor y lo encuadra. */
  onVer: (guid: string) => void
}) {
  const [pestaña, setPestaña] = useState<Pestaña>(resultado.sinFila.length ? 'sinFila' : resultado.sinGeometria.length ? 'sinGeometria' : 'duplicados')
  const [q, setQ] = useState('')
  const ligados = Object.keys(resultado.asignados).length

  const filas = useMemo(() => {
    const t = q.trim().toLowerCase()
    const pasa = (...xs: string[]) => !t || xs.some((x) => x.toLowerCase().includes(t))
    if (pestaña === 'sinFila') {
      return resultado.sinFila
        .map((g) => ({ g, e: espacios.get(g) }))
        .filter(({ e }) => pasa(e?.id ?? '', e?.anterior['Nombre'] ?? ''))
        .map(({ g, e }) => ({ key: g, a: e?.id || '(sin ID)', b: e?.anterior['Nombre'] ?? '', guid: g }))
    }
    if (pestaña === 'sinGeometria') {
      return resultado.sinGeometria.filter((x) => pasa(x.id, x.llave)).map((x) => ({ key: x.llave, a: x.id, b: `fila ${x.llave}`, guid: null }))
    }
    return resultado.duplicadosModelo.filter((id) => pasa(id)).map((id) => ({ key: id, a: id, b: 'ID en 2 o más geometrías: todas reciben los valores', guid: null }))
  }, [pestaña, q, resultado, espacios])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Conteo n={ligados} texto="espacios ligados" tono="ok" />
        <Conteo n={resultado.sinFila.length} texto="espacios sin fila" tono={resultado.sinFila.length ? 'mal' : undefined} />
        <Conteo n={resultado.sinGeometria.length} texto="filas sin geometría" tono={resultado.sinGeometria.length ? 'aviso' : undefined} />
        <Conteo n={resultado.duplicadosModelo.length} texto="IDs duplicados en el modelo" tono={resultado.duplicadosModelo.length ? 'aviso' : undefined} />
        <Conteo n={resultado.conflictos.length} texto="conflictos por decidir" tono={resultado.conflictos.length ? 'aviso' : undefined} />
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption" aria-label="Colores del visor">
        <Muestra color="var(--st-good)" texto="Ligado" />
        <Muestra color="var(--st-crit)" texto="Sin fila" />
        <Muestra color="var(--ink-tertiary)" texto="Fuera de la liga" />
      </div>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<Pestaña>
            label="Qué faltó"
            size="sm"
            value={pestaña}
            onChange={setPestaña}
            options={[
              { value: 'sinFila', label: `Sin fila (${fmt(resultado.sinFila.length)})` },
              { value: 'sinGeometria', label: `Sin geometría (${fmt(resultado.sinGeometria.length)})` },
              { value: 'duplicados', label: `Duplicados (${fmt(resultado.duplicadosModelo.length)})` },
            ]}
          />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ID o nombre" aria-label="Buscar en la lista" className={`${CAMPO} ml-auto w-44`} />
        </div>
        {filas.length ? (
          <ul className="max-h-72 overflow-y-auto rounded-control border border-separator text-caption">
            {filas.slice(0, MAXIMO).map((f) => (
              <li key={f.key} className="border-t border-separator first:border-t-0">
                {f.guid ? (
                  <button onClick={() => onVer(f.guid!)} className="flex w-full items-baseline gap-2 px-2 py-1 text-left hover:bg-hover" title="Ver en el visor">
                    <span className="num font-medium">{f.a}</span>
                    <span className="truncate text-ink-secondary">{f.b}</span>
                  </button>
                ) : (
                  <div className="flex items-baseline gap-2 px-2 py-1">
                    <span className="num font-medium">{f.a}</span>
                    <span className="truncate text-ink-secondary">{f.b}</span>
                  </div>
                )}
              </li>
            ))}
            {filas.length > MAXIMO && <li className="border-t border-separator px-2 py-1 text-ink-secondary">y {fmt(filas.length - MAXIMO)} más: usa la búsqueda.</li>}
          </ul>
        ) : (
          <p className="text-caption text-ink-secondary">{q ? 'Nada coincide con la búsqueda.' : 'Nada en esta lista.'}</p>
        )}
      </section>
    </div>
  )
}

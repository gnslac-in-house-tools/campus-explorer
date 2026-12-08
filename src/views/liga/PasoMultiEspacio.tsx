// Paso 3 (opcional) de la liga de conteo: asignar una fila a varios espacios de su nivel. Se busca la fila por su llave o
// por cualquier valor y se eligen los espacios; queda en `liga.multiEspacio` (y reemplaza a la llave granular de esa
// fila). Una fila flotante solo suma a su nivel: no se le asignan espacios.
import { useMemo, useState } from 'react'
import type { EspacioConteo, ResultadoConteo } from '../../engine/datos/ligaConteo.ts'
import type { Liga } from '../../engine/datos/proyecto.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { fmt } from '../../engine/format.ts'
import { BOTON_SECUNDARIO } from '../Dialogo.tsx'
import { CAMPO } from './TablaNormalizacion.tsx'

const MAXIMO = 30
const SEP = '|'

export function PasoMultiEspacio({
  vista,
  liga,
  resultado,
  espacios,
  multiEspacio,
  onMultiEspacio,
  onVer,
}: {
  vista: Vista
  /** La liga en edición (sus llaves arman la clave de nivel de cada espacio). */
  liga: Liga
  /** El resultado de esta sub-rama sola. */
  resultado: ResultadoConteo
  espacios: EspacioConteo[]
  multiEspacio: Record<string, string[]>
  onMultiEspacio: (m: Record<string, string[]>) => void
  onVer: (guid: string) => void
}) {
  const [q, setQ] = useState('')
  const [elegida, setElegida] = useState<string | null>(null)

  const filas = useMemo(() => vista.llaves.map((llave, i) => ({ llave, texto: vista.tabla.filas[i].join(' · ') })), [vista])
  const encontradas = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    return filas.filter((f) => f.llave.toLowerCase().includes(t) || f.texto.toLowerCase().includes(t))
  }, [filas, q])

  // espacios por clave de nivel, con las llaves de esta liga (la misma clave que usa su resultado)
  const porNivel = useMemo(() => {
    const m = new Map<string, EspacioConteo[]>()
    for (const e of espacios) {
      const vs = liga.llaves.map((l) => e.props[l.propiedad] ?? '')
      if (vs.some((v) => v === '')) continue
      const k = vs.join(SEP)
      const l = m.get(k)
      if (l) l.push(e)
      else m.set(k, [e])
    }
    for (const l of m.values()) l.sort((a, b) => a.id.localeCompare(b.id, 'es', { numeric: true }))
    return m
  }, [espacios, liga.llaves])
  const porGuid = useMemo(() => new Map(espacios.map((e) => [e.guid, e])), [espacios])

  const fila = elegida ? resultado.filas[elegida] : undefined
  const delNivel = fila?.nivel ? (porNivel.get(fila.nivel) ?? []) : []
  const manual = elegida ? multiEspacio[elegida] : undefined
  // sin asignación manual, lo que dio la llave granular
  const marcados = new Set(manual ?? fila?.espacios ?? [])

  const alternar = (guid: string) => {
    if (!elegida) return
    const s = new Set(marcados)
    if (s.has(guid)) s.delete(guid)
    else s.add(guid)
    onMultiEspacio({ ...multiEspacio, [elegida]: [...s] })
  }
  const quitar = (llave: string) => {
    const { [llave]: _quitada, ...resto } = multiEspacio
    onMultiEspacio(resto)
  }
  const asignadas = Object.entries(multiEspacio)

  return (
    <div className="space-y-4">
      <p className="text-caption text-ink-secondary">
        Opcional. Si una persona ocupa varios espacios de su nivel, búscala y marca sus espacios: cuenta una vez en el total del nivel y aparece en cada
        espacio. Si no hace falta, «Omitir».
      </p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar fila por llave o por cualquier valor" aria-label="Buscar fila" className={`${CAMPO} w-full py-1.5`} />
      {q.trim() && (
        encontradas.length ? (
          <ul className="max-h-48 overflow-y-auto rounded-control border border-separator text-caption">
            {encontradas.slice(0, MAXIMO).map((f) => (
              <li key={f.llave} className="border-t border-separator first:border-t-0">
                <button onClick={() => setElegida(f.llave)} aria-pressed={f.llave === elegida} className={`flex w-full items-baseline gap-2 px-2 py-1 text-left hover:bg-hover ${f.llave === elegida ? 'bg-fill' : ''}`}>
                  <span className="num font-medium">{f.llave}</span>
                  <span className="truncate text-ink-secondary">{f.texto}</span>
                </button>
              </li>
            ))}
            {encontradas.length > MAXIMO && <li className="border-t border-separator px-2 py-1 text-ink-secondary">y {fmt(encontradas.length - MAXIMO)} más: afina la búsqueda.</li>}
          </ul>
        ) : (
          <p className="text-caption text-ink-secondary">Ninguna fila coincide.</p>
        )
      )}

      {elegida && (
        <section className="space-y-2 rounded-control bg-panel-sunken p-3">
          <h3 className="text-label font-semibold">
            Fila <span className="num">{elegida}</span>
            {fila?.nivel && <span className="font-normal text-ink-secondary"> · nivel {fila.nivel.split(SEP).join(' · ')}</span>}
          </h3>
          {!fila?.nivel ? (
            <p className="text-caption text-status-over">La fila no tiene nivel (no se ligó): no se le pueden asignar espacios.</p>
          ) : fila.flotante ? (
            <p className="text-caption text-ink-secondary">Es flotante: solo suma a su nivel, no se ubica en espacios.</p>
          ) : (
            <>
              <ul className="max-h-56 overflow-y-auto rounded-control border border-separator bg-panel text-caption">
                {delNivel.map((e) => (
                  <li key={e.guid} className="flex items-center gap-2 border-t border-separator px-2 py-1 first:border-t-0">
                    <input type="checkbox" checked={marcados.has(e.guid)} onChange={() => alternar(e.guid)} aria-label={`Espacio ${e.id}`} />
                    <span className="num font-medium">{e.id || '(sin ID)'}</span>
                    <span className="min-w-0 flex-1 truncate text-ink-secondary">{e.props['Nombre'] ?? ''}</span>
                    <button onClick={() => onVer(e.guid)} className="pressable rounded-control px-1.5 py-0.5 hover:bg-hover">
                      Ver
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-caption text-ink-secondary">
                {manual ? `Asignada a mano a ${fmt(manual.length)} ${manual.length === 1 ? 'espacio' : 'espacios'}.` : fila.espacios.length ? 'Marcado: lo que dio la llave granular.' : 'Sin espacio por ahora.'}
              </p>
            </>
          )}
        </section>
      )}

      {asignadas.length > 0 && (
        <section className="space-y-1.5">
          <h3 className="text-label font-semibold">Asignadas a mano ({fmt(asignadas.length)})</h3>
          <ul className="max-h-48 overflow-y-auto rounded-control border border-separator text-caption">
            {asignadas.map(([llave, gs]) => (
              <li key={llave} className="flex items-center gap-2 border-t border-separator px-2 py-1 first:border-t-0">
                <button onClick={() => setElegida(llave)} className="num font-medium hover:underline">
                  {llave}
                </button>
                <span className="min-w-0 flex-1 truncate text-ink-secondary">{gs.map((g) => porGuid.get(g)?.id || '(sin ID)').join(', ') || 'ningún espacio'}</span>
                <button onClick={() => quitar(llave)} className={`${BOTON_SECUNDARIO} py-0.5`}>
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

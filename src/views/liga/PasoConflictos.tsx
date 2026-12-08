// Paso 3 del asistente: conflictos agrupados por campo (filas del mismo ID que no coinciden, o la tabla contra lo
// anterior del modelo). Se elige uno por conflicto o, para todo un campo o para todos, «el más frecuente»,
// «conservar anterior» o «usar nuevo».
import { useState } from 'react'
import { resolverTodos, type Conflicto, type Criterio } from '../../engine/datos/ligaId.ts'
import { fmt } from '../../engine/format.ts'
import { BOTON_SECUNDARIO } from '../Dialogo.tsx'
import { Icon } from '../controls.tsx'
import { agruparPorCampo, clave, sinDecidir, type DecisionARevisar } from './logica.ts'

const POR_GRUPO = 50
const CRITERIOS: { c: Criterio; texto: string; title: string }[] = [
  { c: 'masFrecuente', texto: 'El más frecuente', title: 'El valor que traen más filas' },
  {
    c: 'anterior',
    texto: 'Conservar anterior',
    title: 'Lo que ya tenía el modelo (si no había, el más frecuente). Un ID con varias geometrías recibe un solo valor para todas: el primero de sus anteriores.',
  },
  { c: 'nuevo', texto: 'Usar nuevo', title: 'El valor del Excel (el más frecuente si hay varios)' },
]

function Criterios({ conflictos, onElegir, sufijo }: { conflictos: Conflicto[]; onElegir: (e: Record<string, string>) => void; sufijo: string }) {
  const aplicar = (c: Criterio) => onElegir(Object.fromEntries(resolverTodos(conflictos, c).map((d) => [clave(d.id, d.campo), d.valor])))
  return (
    <div className="flex flex-wrap gap-1">
      {CRITERIOS.map((x) => (
        <button key={x.c} onClick={() => aplicar(x.c)} className={`${BOTON_SECUNDARIO} px-2 py-0.5 text-caption`} title={`${x.title} ${sufijo}`}>
          {x.texto}
        </button>
      ))}
    </div>
  )
}

function Grupo({
  campo,
  conflictos,
  elegidas,
  onElegir,
  revisar,
  geometrias,
}: {
  campo: string
  conflictos: Conflicto[]
  elegidas: Record<string, string>
  onElegir: (e: Record<string, string>) => void
  revisar: Map<string, DecisionARevisar>
  geometrias: Map<string, number>
}) {
  const [cuantos, setCuantos] = useState(POR_GRUPO)
  const faltan = sinDecidir(conflictos, elegidas)
  return (
    <details open={faltan > 0} className="rounded-control border border-separator">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2">
        <span className="text-label font-semibold">{campo}</span>
        <span className="text-caption text-ink-secondary">
          {fmt(conflictos.length)} {conflictos.length === 1 ? 'conflicto' : 'conflictos'}
          {faltan > 0 ? ` · faltan ${fmt(faltan)}` : ' · decididos'}
        </span>
      </summary>
      <div className="space-y-2 border-t border-separator px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 text-caption">
          <span className="text-ink-secondary">Para todos los de «{campo}»:</span>
          <Criterios conflictos={conflictos} onElegir={onElegir} sufijo={`en todos los conflictos de «${campo}»`} />
        </div>
        <ul className="space-y-1.5">
          {conflictos.slice(0, cuantos).map((x) => {
            const k = clave(x.id, x.campo)
            const elegido = elegidas[k]
            const previa = revisar.get(k)
            const nGeo = geometrias.get(x.id)
            return (
              <li key={k} className="rounded-control bg-panel-sunken px-2 py-1.5">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="num text-caption font-semibold">{x.id}</span>
                  {nGeo !== undefined && (
                    <span className="text-caption text-ink-secondary">Este ID tiene {fmt(nGeo)} geometrías: todas recibirán el mismo valor.</span>
                  )}
                  {previa && (
                    <span className="inline-flex items-center gap-1 text-caption text-status-over">
                      <Icon name="alert" size={12} /> Decisión anterior «{previa.decision.valor}», revisar
                    </span>
                  )}
                </div>
                <div role="radiogroup" aria-label={`${x.campo} de ${x.id}`} className="mt-1 flex flex-wrap gap-1">
                  {x.opciones.map((o) => {
                    const on = elegido === o.valor
                    return (
                      <button
                        key={`${o.origen}-${o.valor}`}
                        role="radio"
                        aria-checked={on}
                        onClick={() => onElegir({ [k]: o.valor })}
                        className={`pressable max-w-full rounded-pill border px-2 py-0.5 text-left text-caption ${on ? 'border-ink bg-ink text-on-ink' : 'border-separator bg-panel hover:bg-hover'}`}
                      >
                        <span className="break-words font-medium">{o.valor}</span>{' '}
                        <span className={on ? 'opacity-80' : 'text-ink-secondary'}>
                          {o.origen === 'anterior' ? '(anterior, del modelo)' : `(${fmt(o.n)} ${o.n === 1 ? 'fila' : 'filas'})`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </li>
            )
          })}
        </ul>
        {conflictos.length > cuantos && (
          <button onClick={() => setCuantos((n) => n + POR_GRUPO * 4)} className={`${BOTON_SECUNDARIO} py-0.5 text-caption`}>
            Mostrar más ({fmt(conflictos.length - cuantos)} restantes)
          </button>
        )}
      </div>
    </details>
  )
}

export function PasoConflictos({
  conflictos,
  elegidas,
  onElegir,
  revisar,
  geometrias,
}: {
  conflictos: Conflicto[]
  elegidas: Record<string, string>
  /** Agrega o cambia elecciones (llave de `clave(id, campo)` → valor). */
  onElegir: (e: Record<string, string>) => void
  /** Decisiones de la liga anterior que ya no aplican tal cual. */
  revisar: DecisionARevisar[]
  /** IDs repetidos en el modelo → cuántas geometrías tienen. */
  geometrias: Map<string, number>
}) {
  const faltan = sinDecidir(conflictos, elegidas)
  const porClave = new Map(revisar.filter((r) => r.motivo === 'sinOpcion').map((r) => [clave(r.decision.id, r.decision.campo), r]))
  const sinConflicto = revisar.filter((r) => r.motivo === 'sinConflicto')
  return (
    <div className="space-y-4">
      {sinConflicto.length > 0 && (
        <div role="status" className="rounded-control bg-earth-soft px-3 py-2 text-caption">
          <p className="flex items-center gap-1 font-medium">
            <Icon name="alert" size={12} /> Decisión anterior, revisar: {fmt(sinConflicto.length)} {sinConflicto.length === 1 ? 'ya no aplica' : 'ya no aplican'} (ese campo ya no tiene conflicto) y no se guardarán.
          </p>
          <ul className="mt-1 list-disc pl-4">
            {sinConflicto.slice(0, 8).map((r) => (
              <li key={clave(r.decision.id, r.decision.campo)}>
                <span className="num">{r.decision.id}</span> · {r.decision.campo}: «{r.decision.valor}»
              </li>
            ))}
            {sinConflicto.length > 8 && <li>y {fmt(sinConflicto.length - 8)} más</li>}
          </ul>
        </div>
      )}

      {conflictos.length === 0 ? (
        <p className="text-body text-ink-secondary">Sin conflictos: todas las filas de cada ID coinciden y no contradicen lo que ya tenía el modelo.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-label" role="status">
              <span className="num font-semibold">{fmt(conflictos.length)}</span> {conflictos.length === 1 ? 'conflicto' : 'conflictos'}
              {faltan > 0 ? (
                <>
                  {' '}
                  · faltan <span className="num font-semibold">{fmt(faltan)}</span>
                </>
              ) : (
                ' · todos decididos'
              )}
            </p>
            <div className="ml-auto flex flex-wrap items-center gap-2 text-caption">
              <span className="text-ink-secondary">Para todos:</span>
              <Criterios conflictos={conflictos} onElegir={onElegir} sufijo="en todos los conflictos" />
            </div>
          </div>
          <div className="space-y-2">
            {agruparPorCampo(conflictos).map((g) => (
              <Grupo key={g.campo} campo={g.campo} conflictos={g.conflictos} elegidas={elegidas} onElegir={onElegir} revisar={porClave} geometrias={geometrias} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

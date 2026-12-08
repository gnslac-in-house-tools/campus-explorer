// Tabla de normalización de la llave: «valor del Excel → valor del modelo». La app la propone y aquí se corrige:
// editar el destino, quitar un par o agregar uno.
import { useId, useState } from 'react'
import { BOTON_SECUNDARIO } from '../Dialogo.tsx'
import { Icon } from '../controls.tsx'

export const CAMPO = 'min-w-0 rounded-control border border-separator bg-panel px-2 py-1 text-label'

export function TablaNormalizacion({
  pares,
  onCambiar,
  sugerencias,
}: {
  pares: Record<string, string>
  onCambiar: (pares: Record<string, string>) => void
  /** Valores del modelo, para autocompletar el destino. */
  sugerencias: string[]
}) {
  const lista = useId()
  const [desde, setDesde] = useState('')
  const [hacia, setHacia] = useState('')
  const filas = Object.entries(pares).sort(([a], [b]) => a.localeCompare(b, 'es'))
  const cambiar = (k: string, v: string) => onCambiar({ ...pares, [k]: v })
  const quitar = (k: string) => {
    const { [k]: _quitado, ...resto } = pares
    onCambiar(resto)
  }
  const agregar = () => {
    const a = desde.trim()
    const b = hacia.trim()
    if (!a || !b) return
    onCambiar({ ...pares, [a]: b })
    setDesde('')
    setHacia('')
  }
  return (
    <div className="space-y-2">
      <datalist id={lista}>
        {sugerencias.slice(0, 2000).map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      {filas.length ? (
        <div className="max-h-56 overflow-y-auto rounded-control border border-separator">
          <table className="w-full border-collapse text-caption">
            <thead className="sticky top-0 bg-panel-sunken text-left text-ink-secondary">
              <tr>
                <th className="px-2 py-1 font-medium">En el Excel</th>
                <th className="px-2 py-1 font-medium">En el modelo</th>
                <th className="w-8" aria-label="Quitar" />
              </tr>
            </thead>
            <tbody>
              {filas.map(([k, v]) => (
                <tr key={k} className="border-t border-separator">
                  <td className="num px-2 py-1">{k}</td>
                  <td className="px-2 py-0.5">
                    <input
                      value={v}
                      list={lista}
                      onChange={(e) => cambiar(k, e.target.value)}
                      aria-label={`Valor del modelo para «${k}»`}
                      className={`${CAMPO} num w-full py-0.5`}
                    />
                  </td>
                  <td className="px-1">
                    <button onClick={() => quitar(k)} className="pressable rounded-control p-1 hover:bg-hover" aria-label={`Quitar «${k}»`} title="Quitar">
                      <Icon name="close" size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-caption text-ink-secondary">Sin normalización: los valores se comparan tal cual (recortados).</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <input value={desde} onChange={(e) => setDesde(e.target.value)} placeholder="Valor del Excel" aria-label="Valor del Excel" className={`${CAMPO} num w-36`} />
        <span aria-hidden className="text-ink-secondary">→</span>
        <input
          value={hacia}
          list={lista}
          onChange={(e) => setHacia(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && agregar()}
          placeholder="Valor del modelo"
          aria-label="Valor del modelo"
          className={`${CAMPO} num w-36`}
        />
        <button onClick={agregar} disabled={!desde.trim() || !hacia.trim()} className={`${BOTON_SECUNDARIO} py-1`}>
          Agregar
        </button>
      </div>
    </div>
  )
}

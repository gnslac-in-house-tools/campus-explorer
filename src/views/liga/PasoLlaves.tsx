// Paso 1 del asistente: tipo de liga, capa destino, rol de cada columna (la de rol «ID» es la llave) y la tabla de
// normalización de la llave.
import type { Capa, Rol } from '../../engine/datos/proyecto.ts'
import { CAMPO_DE_ROL } from '../../engine/datos/ligaId.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { fmt } from '../../engine/format.ts'
import { Segmented } from '../controls.tsx'
import { ROLES, type Roles } from './logica.ts'
import { CAMPO, TablaNormalizacion } from './TablaNormalizacion.tsx'

function Bloque({ titulo, children, detalle }: { titulo: string; detalle?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-label font-semibold">{titulo}</h3>
      {detalle && <p className="text-caption text-ink-secondary">{detalle}</p>}
      {children}
    </section>
  )
}

export function PasoLlaves({
  vista,
  capas,
  capa,
  onCapa,
  roles,
  onRol,
  normalizacion,
  onNormalizacion,
  idsModelo,
  coincidencias,
}: {
  vista: Vista
  /** Las capas de clase compatible con la liga por ID (características). */
  capas: Capa[]
  capa: string
  onCapa: (c: string) => void
  roles: Roles
  onRol: (columna: string, rol: Rol | null) => void
  normalizacion: Record<string, string>
  onNormalizacion: (n: Record<string, string>) => void
  idsModelo: string[]
  /** Valores distintos de la llave que coinciden con un ID del modelo (ya normalizados), de cuántos. */
  coincidencias: { coinciden: number; total: number } | null
}) {
  const rolDe = new Map(Object.entries(roles).map(([r, c]) => [c, r as Rol]))
  const muestra = (i: number) => vista.tabla.filas.find((f) => f[i] !== '')?.[i] ?? ''
  return (
    <div className="space-y-5">
      <Bloque titulo="Tipo de liga">
        <Segmented<'id' | 'propiedades'>
          label="Tipo de liga"
          value="id"
          onChange={() => undefined}
          options={[
            { value: 'id', label: 'Por ID (una fila ↔ un espacio)' },
            { value: 'propiedades', label: 'Varias propiedades', disabled: true, title: 'Disponible en la siguiente fase' },
          ]}
        />
      </Bloque>

      <Bloque titulo="Capa destino" detalle="Solo las capas de características: dan a cada espacio un valor por columna.">
        <select value={capa} onChange={(e) => onCapa(e.target.value)} className={`${CAMPO} w-full py-1.5`} aria-label="Capa destino">
          {capas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </Bloque>

      <Bloque
        titulo="Columnas y roles"
        detalle="Cada columna llega al espacio con su nombre, o con el del campo del modelo si le das un rol. La de rol «ID» es la llave: se compara con el User Text «ID» del .3dm."
      >
        <div className="max-h-72 overflow-y-auto rounded-control border border-separator">
          <table className="w-full border-collapse text-caption">
            <thead className="sticky top-0 z-10 bg-panel-sunken text-left text-ink-secondary">
              <tr>
                <th className="px-2 py-1 font-medium">Columna</th>
                <th className="px-2 py-1 font-medium">Ejemplo</th>
                <th className="px-2 py-1 font-medium">Rol</th>
                <th className="px-2 py-1 font-medium">Llega como</th>
              </tr>
            </thead>
            <tbody>
              {vista.tabla.columnas.map((c, i) => {
                const rol = rolDe.get(c) ?? null
                return (
                  <tr key={c} className={`border-t border-separator ${rol === 'id' ? 'bg-status-within-soft' : ''}`}>
                    <td className="max-w-[9rem] truncate px-2 py-1 font-medium" title={c}>
                      {c}
                    </td>
                    <td className="num max-w-[8rem] truncate px-2 py-1 text-ink-secondary" title={muestra(i)}>
                      {muestra(i) || '—'}
                    </td>
                    <td className="px-2 py-0.5">
                      <select
                        value={rol ?? ''}
                        onChange={(e) => onRol(c, (e.target.value || null) as Rol | null)}
                        aria-label={`Rol de «${c}»`}
                        className={`${CAMPO} w-full py-0.5 text-caption`}
                      >
                        <option value="">Ninguno</option>
                        {ROLES.map((r) => {
                          const otra = roles[r] !== undefined && roles[r] !== c ? roles[r] : null
                          return (
                            <option key={r} value={r}>
                              {CAMPO_DE_ROL[r]}
                              {otra ? ` (ahora en «${otra}»)` : ''}
                            </option>
                          )
                        })}
                      </select>
                    </td>
                    <td className="max-w-[9rem] truncate px-2 py-1">{rol === 'id' ? <span className="font-semibold">Llave</span> : rol ? CAMPO_DE_ROL[rol] : c}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!roles.id && <p className="text-caption text-status-over">Marca con el rol «ID» la columna que trae el ID del espacio.</p>}
      </Bloque>

      {roles.id && (
        <Bloque
          titulo={`Normalización de «${roles.id}»`}
          detalle="La app propone cómo se escribe en el modelo cada valor del Excel que no coincide tal cual. Corrige o quita lo que no esté bien."
        >
          {coincidencias && (
            <p className="text-caption" role="status">
              <span className="num font-semibold">{fmt(coincidencias.coinciden)}</span> de <span className="num">{fmt(coincidencias.total)}</span> valores distintos
              coinciden con un ID del modelo.
            </p>
          )}
          <TablaNormalizacion pares={normalizacion} onCambiar={onNormalizacion} sugerencias={idsModelo} />
        </Bloque>
      )}
    </div>
  )
}

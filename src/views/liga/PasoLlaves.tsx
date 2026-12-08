// Paso 1 del asistente: tipo de liga y capa destino. Por ID: rol de cada columna (la de rol «ID» es la llave) y la
// tabla de normalización de la llave. Por propiedades: llaves columna ↔ propiedad del modelo (cada una con su
// normalización), llave granular opcional y los roles de tipo de uso (con el valor flotante), vicerrectoría y dirección.
import { useMemo } from 'react'
import type { Capa, Liga, Llave, Rol } from '../../engine/datos/proyecto.ts'
import { CAMPO_DE_ROL, esCampoDelModelo } from '../../engine/datos/ligaId.ts'
import type { EspacioConteo } from '../../engine/datos/ligaConteo.ts'
import { valoresDePropiedad } from '../../engine/datos/capas.ts'
import { valoresDistintos, type Vista } from '../../engine/datos/recetas.ts'
import { fmt } from '../../engine/format.ts'
import { BOTON_SECUNDARIO } from '../Dialogo.tsx'
import { Icon, Segmented } from '../controls.tsx'
import { ROLES_CONTEO, ROLES_ID, asignarRol, coincidencias as contarCoincidencias, porEdificioYNivel, proponerLlave, type Roles } from './logica.ts'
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

/** Tipo de liga: por ID (características) o por varias propiedades (conteo). */
export function SelectorTipo({ tipo, onTipo }: { tipo: Liga['tipo']; onTipo: (t: Liga['tipo']) => void }) {
  return (
    <Bloque titulo="Tipo de liga">
      <Segmented<Liga['tipo']>
        label="Tipo de liga"
        value={tipo}
        onChange={onTipo}
        options={[
          { value: 'id', label: 'Por ID (una fila ↔ un espacio)' },
          { value: 'propiedades', label: 'Varias propiedades (conteo por nivel)' },
        ]}
      />
    </Bloque>
  )
}

export function PasoLlaves({
  onTipo,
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
  onTipo: (t: Liga['tipo']) => void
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
      <SelectorTipo tipo="id" onTipo={onTipo} />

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
        detalle="Cada columna llega al espacio con su nombre, o con el del campo del modelo si le das un rol. La de rol «ID» es la llave: se compara con el User Text «ID» del .3dm. Edificio, Nivel e ID nunca se escriben desde el Excel: ubican cada espacio y son la llave con que «Empleados» cuenta personas; se corrigen en el .3dm."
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
                        {ROLES_ID.map((r) => {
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
                    <td className="max-w-[9rem] truncate px-2 py-1">
                      {rol === 'id' ? (
                        <span className="font-semibold">Llave</span>
                      ) : esCampoDelModelo(rol ? CAMPO_DE_ROL[rol] : c) ? (
                        <span className="text-ink-secondary" title="Edificio, Nivel e ID vienen del .3dm: no se escriben desde el Excel">
                          No llega (viene del .3dm)
                        </span>
                      ) : rol ? (
                        CAMPO_DE_ROL[rol]
                      ) : (
                        c
                      )}
                    </td>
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

/** Un selector de columna de la vista, con «Ninguna». */
function SelectorColumna({ valor, columnas, onCambiar, etiqueta, ninguna = 'Ninguna' }: { valor: string; columnas: string[]; onCambiar: (c: string) => void; etiqueta: string; ninguna?: string }) {
  return (
    <select value={valor} onChange={(e) => onCambiar(e.target.value)} aria-label={etiqueta} className={`${CAMPO} w-full py-1 text-caption`}>
      <option value="">{ninguna}</option>
      {columnas.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
      {valor && !columnas.includes(valor) && <option value={valor}>{valor} (ya no está en la tabla)</option>}
    </select>
  )
}

/** Normalización de una llave con su conteo de coincidencias. */
function NormalizacionLlave({ vista, llave, valoresModelo, onCambiar }: { vista: Vista; llave: Llave; valoresModelo: string[]; onCambiar: (n: Record<string, string>) => void }) {
  const c = useMemo(() => contarCoincidencias(vista, llave.columna, llave.normalizacion, new Set(valoresModelo)), [vista, llave, valoresModelo])
  return (
    <div className="space-y-1.5 rounded-control bg-panel-sunken p-2">
      <p className="text-caption" role="status">
        «{llave.columna}» → {llave.propiedad}: <span className="num font-semibold">{fmt(c.coinciden)}</span> de <span className="num">{fmt(c.total)}</span>{' '}
        valores distintos coinciden con uno del modelo.
      </p>
      <TablaNormalizacion pares={llave.normalizacion} onCambiar={onCambiar} sugerencias={valoresModelo} />
    </div>
  )
}

const ETIQUETA_ROL_CONTEO: Record<string, string> = { tipoUso: 'Tipo de uso', vicerrectoria: 'Vicerrectoría', direccion: 'Dirección' }

export function PasoLlavesConteo({
  onTipo,
  vista,
  capas,
  capa,
  onCapa,
  llaves,
  onLlaves,
  granular,
  onGranular,
  roles,
  onRoles,
  valorFlotante,
  onValorFlotante,
  espacios,
  propiedades,
}: {
  onTipo: (t: Liga['tipo']) => void
  vista: Vista
  /** Las capas de conteo. */
  capas: Capa[]
  capa: string
  onCapa: (c: string) => void
  llaves: Llave[]
  onLlaves: (l: Llave[]) => void
  granular: Llave | null
  onGranular: (l: Llave | null) => void
  roles: Roles
  onRoles: (r: Roles) => void
  valorFlotante: string | null
  onValorFlotante: (v: string | null) => void
  espacios: EspacioConteo[]
  /** Propiedades del modelo que puede usar una llave. */
  propiedades: string[]
}) {
  const columnas = vista.tabla.columnas
  const valores = useMemo(() => new Map(propiedades.map((p) => [p, valoresDePropiedad(espacios, p)])), [propiedades, espacios])
  const cambiarLlave = (i: number, l: Llave) => onLlaves(llaves.map((x, j) => (j === i ? l : x)))
  // otra columna u otra propiedad: se vuelve a proponer la normalización
  const repropuesta = (i: number, columna: string, propiedad: string) => cambiarLlave(i, proponerLlave(vista, columna, espacios, propiedad))
  const flotantes = useMemo(
    () => (roles.tipoUso ? valoresDistintos(vista, roles.tipoUso).filter((v) => v.valor.trim() !== '') : []),
    [vista, roles.tipoUso],
  )
  const completas = llaves.filter((l) => l.columna && l.propiedad)
  return (
    <div className="space-y-5">
      <SelectorTipo tipo="propiedades" onTipo={onTipo} />

      <Bloque titulo="Capa destino" detalle="Solo las capas de conteo: suman filas por nivel (edificio + nivel), con su desglose por sub-rama.">
        <select value={capa} onChange={(e) => onCapa(e.target.value)} className={`${CAMPO} w-full py-1.5`} aria-label="Capa destino">
          {capas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </Bloque>

      <Bloque
        titulo="Llaves"
        detalle="Cada fila suma al grupo de espacios que comparte estos valores (el nivel). Elige la columna del Excel y la propiedad del modelo con que se compara."
      >
        <div className="space-y-3">
          {llaves.map((l, i) => (
            <div key={i} className="space-y-1.5">
              <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-1.5">
                <SelectorColumna valor={l.columna} columnas={columnas} onCambiar={(c) => repropuesta(i, c, l.propiedad)} etiqueta={`Columna de la llave ${i + 1}`} ninguna="Elige la columna" />
                <span aria-hidden className="text-ink-secondary">↔</span>
                <select
                  value={l.propiedad}
                  onChange={(e) => repropuesta(i, l.columna, e.target.value)}
                  aria-label={`Propiedad del modelo de la llave ${i + 1}`}
                  className={`${CAMPO} w-full py-1 text-caption`}
                >
                  <option value="">Elige la propiedad</option>
                  {propiedades.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <button onClick={() => onLlaves(llaves.filter((_, j) => j !== i))} className="pressable rounded-control p-1 hover:bg-hover" aria-label={`Quitar la llave ${i + 1}`} title="Quitar">
                  <Icon name="close" size={12} />
                </button>
              </div>
              {l.columna && l.propiedad && (
                <NormalizacionLlave vista={vista} llave={l} valoresModelo={valores.get(l.propiedad) ?? []} onCambiar={(n) => cambiarLlave(i, { ...l, normalizacion: n })} />
              )}
            </div>
          ))}
          <button onClick={() => onLlaves([...llaves, { columna: '', propiedad: '', normalizacion: {} }])} className={`${BOTON_SECUNDARIO} py-1`}>
            Agregar llave
          </button>
        </div>
        {!completas.length && <p className="text-caption text-status-over">Falta al menos una llave con columna y propiedad.</p>}
        {completas.length > 0 && !porEdificioYNivel(completas) && (
          <p className="text-caption text-status-over" role="alert">
            Las personas del tablero solo se ligan por Edificio y Nivel: con otras propiedades la capa cuenta, pero el tablero puede no cruzarlas con sus espacios.
          </p>
        )}
      </Bloque>

      <Bloque
        titulo="Llave granular (opcional)"
        detalle="Si además una columna trae el ID del espacio y coincide con una geometría del nivel, la fila también se ubica en ese espacio (dato granular). El total del nivel no cambia."
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
          <SelectorColumna
            valor={granular?.columna ?? ''}
            columnas={columnas}
            onCambiar={(c) => onGranular(c ? proponerLlave(vista, c, espacios, 'ID') : null)}
            etiqueta="Columna de la llave granular"
            ninguna="Sin llave granular"
          />
          <span aria-hidden className="text-ink-secondary">↔</span>
          <span className="text-caption text-ink-secondary">ID del modelo</span>
        </div>
        {granular?.columna && (
          <NormalizacionLlave vista={vista} llave={granular} valoresModelo={valores.get('ID') ?? []} onCambiar={(n) => onGranular({ ...granular, normalizacion: n })} />
        )}
      </Bloque>

      <Bloque titulo="Roles" detalle="Tipo de uso: las filas con el valor flotante solo suman a su nivel (no se ubican en un espacio). Vicerrectoría y dirección llegan a cada persona del tablero.">
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-caption">
          {ROLES_CONTEO.map((rol) => (
            <div key={rol} className="contents">
              <span className="text-ink-secondary">{ETIQUETA_ROL_CONTEO[rol]}</span>
              <SelectorColumna
                valor={roles[rol] ?? ''}
                columnas={columnas}
                etiqueta={`Columna de ${ETIQUETA_ROL_CONTEO[rol]}`}
                onCambiar={(c) => {
                  // una columna tiene un solo rol (como en la liga por ID): dársela a este rol se la quita al otro
                  let r: Roles = { ...roles }
                  if (c) r = asignarRol(roles, c, rol)
                  else delete r[rol]
                  onRoles(r)
                  if (r.tipoUso !== roles.tipoUso) onValorFlotante(null)
                }}
              />
            </div>
          ))}
          <span className="text-ink-secondary">Valor flotante</span>
          <select
            value={valorFlotante ?? ''}
            onChange={(e) => onValorFlotante(e.target.value || null)}
            disabled={!roles.tipoUso}
            aria-label="Valor flotante del tipo de uso"
            className={`${CAMPO} w-full py-1 text-caption disabled:opacity-50`}
          >
            <option value="">{roles.tipoUso ? 'Ninguno (nadie es flotante)' : 'Elige antes la columna de tipo de uso'}</option>
            {flotantes.map((v) => (
              <option key={v.valor} value={v.valor}>
                {v.valor} ({fmt(v.n)} filas)
              </option>
            ))}
            {valorFlotante && !flotantes.some((v) => v.valor === valorFlotante) && <option value={valorFlotante}>{valorFlotante} (ya no está en la columna)</option>}
          </select>
        </div>
      </Bloque>
    </div>
  )
}

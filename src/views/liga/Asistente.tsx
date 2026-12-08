// Asistente de liga por ID (como un copiloto que pide aprobación): 1) llaves y roles, 2) vista previa con el 3D y la
// planta resaltados, 3) conflictos, 4) aprobar. Todo vive en el estado del asistente hasta «Aprobar», que es un solo
// `cambiar` (deshacible). «Cancelar» o Escape cierran sin tocar el proyecto; Ctrl+Z regresa un paso.
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { nuevoId, type Rol } from '../../engine/datos/proyecto.ts'
import { ligarPorId, type ResultadoId } from '../../engine/datos/ligaId.ts'
import { normalizar, proponerNormalizacion } from '../../engine/datos/normalizar.ts'
import { valoresDistintos, vistaDe, type Vista } from '../../engine/datos/recetas.ts'
import { aplicarLigas, espaciosDeLiga } from '../../engine/datos/capas.ts'
import { fmt } from '../../engine/format.ts'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, Confirmar, useEscape } from '../Dialogo.tsx'
import { atajoHistorial, enCampoTexto } from '../atajos.ts'
import { Icon } from '../controls.tsx'
import { useEncuadre } from '../scene/Viewport3D.tsx'
import {
  aprobarEnProyecto, asignarRol, decisionesDe, ligaAprobada, ligaBorrador, proponerRoles, repasarDecisiones, sinDecidir,
  type Roles,
} from './logica.ts'
import { PasoLlaves } from './PasoLlaves.tsx'
import { PasoVistaPrevia } from './PasoVistaPrevia.tsx'
import { PasoConflictos } from './PasoConflictos.tsx'
import { CAMPO } from './TablaNormalizacion.tsx'

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

const LLAVE_AUTOR = 'campus.autor'
function autorGuardado(): string {
  try {
    return localStorage.getItem(LLAVE_AUTOR) ?? ''
  } catch {
    return '' // sin almacenamiento: se pide cada vez
  }
}
function guardarAutor(a: string) {
  try {
    localStorage.setItem(LLAVE_AUTOR, a)
  } catch {
    // sin almacenamiento: se pedirá otra vez
  }
}


const PASOS = ['Llaves', 'Vista previa', 'Conflictos', 'Aprobar'] as const

export function Asistente() {
  const a = useApp((s) => s.asistente)
  if (!a) return null
  // otra sub-rama u otra liga: estado nuevo
  return <AsistenteAbierto key={`${a.subrama}|${a.liga ?? ''}`} subrama={a.subrama} ligaId={a.liga} />
}

function AsistenteAbierto({ subrama, ligaId }: { subrama: string; ligaId: string | null }) {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const cambiar = useProyecto((s) => s.cambiar)
  const dataSinCapas = useApp((s) => s.dataSinCapas)
  const huellaModelo = useApp((s) => s.huellaModelo)
  const set = useApp((s) => s.set)

  const sub = p.subramas.find((x) => x.id === subrama)
  const previa = ligaId ? (p.ligas.find((l) => l.id === ligaId) ?? null) : null
  const capas = p.capas.filter((c) => c.clase === 'caracteristicas')
  const [idNueva] = useState(() => nuevoId('liga'))
  const ident = useMemo(() => previa ?? { id: idNueva }, [previa, idNueva])

  const { vista, error } = useMemo((): { vista: Vista | null; error: string | null } => {
    try {
      return { vista: vistaDe(p, tablas, { subrama }), error: null }
    } catch (e) {
      return { vista: null, error: mensaje(e) }
    }
  }, [p, tablas, subrama])

  // los espacios con las demás capas aprobadas (lo «anterior» de esta liga), sin la que se revisa
  const espacios = useMemo(
    () => (dataSinCapas ? espaciosDeLiga(aplicarLigas(dataSinCapas.spaces, p.ligas, p.capas, ligaId ?? undefined)) : null),
    [dataSinCapas, p.ligas, p.capas, ligaId],
  )
  const idsModelo = useMemo(() => [...new Set((espacios ?? []).map((e) => e.id.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [espacios])
  const porGuid = useMemo(() => new Map((espacios ?? []).map((e) => [e.guid, e])), [espacios])

  const proponer = (columna: string): Record<string, string> =>
    vista ? proponerNormalizacion(valoresDistintos(vista, columna).map((v) => v.valor), idsModelo) : {}

  const [paso, setPaso] = useState(1)
  const [capa, setCapa] = useState(previa?.capa ?? capas[0]?.id ?? '')
  const [inicial] = useState(() => {
    const columnas = vista?.tabla.columnas ?? []
    // los roles de la liga que se revisa, sin columnas que ya no existen
    const roles: Roles = previa
      ? Object.fromEntries(Object.entries(previa.roles).filter(([, c]) => columnas.includes(c)))
      : proponerRoles(columnas)
    const normalizacion = previa?.llaves[0] && previa.llaves[0].columna === roles.id ? previa.llaves[0].normalizacion : roles.id ? proponer(roles.id) : {}
    return { roles, normalizacion }
  })
  const [roles, setRoles] = useState<Roles>(inicial.roles)
  const [normalizacion, setNormalizacion] = useState<Record<string, string>>(inicial.normalizacion)
  const [elegidasUsuario, setElegidas] = useState<Record<string, string>>({})
  const [autor, setAutor] = useState(autorGuardado)
  const [editarAutor, setEditarAutor] = useState(() => !autorGuardado())

  const onRol = (columna: string, rol: Rol | null) => {
    const r = asignarRol(roles, columna, rol)
    if (r.id !== roles.id) setNormalizacion(r.id ? proponer(r.id) : {})
    setRoles(r)
  }

  const coincidencias = useMemo(() => {
    if (!vista || !roles.id || !espacios) return null
    const ids = new Set(idsModelo)
    const distintos = valoresDistintos(vista, roles.id).filter((v) => v.valor.trim() !== '')
    return { coinciden: distintos.filter((v) => ids.has(normalizar(v.valor, normalizacion))).length, total: distintos.length }
  }, [vista, roles.id, espacios, idsModelo, normalizacion])

  // vista previa: la liga sin decisiones, para ver todos los conflictos
  const enVistaPrevia = paso >= 2
  const previo = useMemo((): { r: ResultadoId | null; error: string | null } => {
    if (!enVistaPrevia || !vista || !espacios) return { r: null, error: null }
    try {
      const b = ligaBorrador(ident, { subrama, capa, roles, normalizacion, decisiones: [] })
      return { r: ligarPorId(vista, b, espacios), error: null }
    } catch (e) {
      return { r: null, error: mensaje(e) }
    }
  }, [enVistaPrevia, vista, espacios, subrama, capa, roles, normalizacion, ident])
  const resultado = previo.r
  const conflictos = resultado?.conflictos ?? []
  const repaso = useMemo(() => repasarDecisiones(previa?.decisiones ?? [], conflictos), [previa, conflictos])
  const elegidas = useMemo(() => ({ ...repaso.vigentes, ...elegidasUsuario }), [repaso, elegidasUsuario])
  const faltan = sinDecidir(conflictos, elegidas)
  // IDs repetidos en el modelo → cuántas geometrías tiene cada uno (para la nota de sus conflictos)
  const geometriasDuplicadas = useMemo(() => {
    const dup = new Set(resultado?.duplicadosModelo ?? [])
    const m = new Map<string, number>()
    for (const e of espacios ?? []) {
      const id = e.id.trim()
      if (dup.has(id)) m.set(id, (m.get(id) ?? 0) + 1)
    }
    return m
  }, [resultado, espacios])

  // resultado con las decisiones (para el resumen del paso 4)
  const final = useMemo(() => {
    if (paso < 4 || !vista || !espacios || !resultado) return null
    try {
      return ligarPorId(vista, ligaBorrador(ident, { subrama, capa, roles, normalizacion, decisiones: decisionesDe(conflictos, elegidas) }), espacios)
    } catch {
      return null
    }
  }, [paso, vista, espacios, resultado, subrama, capa, roles, normalizacion, conflictos, elegidas, ident])
  const cambian = useMemo(() => {
    if (!final) return 0
    let n = 0
    for (const [g, a] of Object.entries(final.asignados)) {
      const e = porGuid.get(g)
      if (Object.entries(a).some(([k, v]) => (e?.anterior[k] ?? '') !== v)) n++
    }
    return n
  }, [final, porGuid])

  // mientras está abierto, Ctrl+Z es del asistente
  useEffect(() => {
    useProyecto.getState().setAsistente(true)
    return () => {
      useProyecto.getState().setAsistente(false)
      useApp.getState().set({ resaltado: null })
    }
  }, [])

  // el 3D y la planta pintan la vista previa
  useEffect(() => {
    set({ resaltado: enVistaPrevia && resultado ? { ligados: new Set(Object.keys(resultado.asignados)), sinFila: new Set(resultado.sinFila) } : null })
  }, [enVistaPrevia, resultado, set])

  const cerrar = () => set({ asistente: null, resaltado: null })
  // algo elegido en el asistente: Cancelar / Escape preguntan antes de descartarlo
  const tocado =
    Object.keys(elegidasUsuario).length > 0 ||
    capa !== (previa?.capa ?? capas[0]?.id ?? '') ||
    JSON.stringify(roles) !== JSON.stringify(inicial.roles) ||
    JSON.stringify(normalizacion) !== JSON.stringify(inicial.normalizacion)
  const [descartando, setDescartando] = useState(false)
  const cancelar = () => (tocado ? setDescartando(true) : cerrar())
  // con la confirmación abierta, Escape es de ella
  useEscape(cancelar, !descartando)

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const atajo = atajoHistorial(e)
      if (!atajo || enCampoTexto()) return
      e.preventDefault()
      // Ctrl+Y no hace nada dentro del asistente
      if (atajo === 'deshacer') setPaso((x) => Math.max(1, x - 1))
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const nombreCapa = p.capas.find((c) => c.id === capa)?.nombre ?? capa
  const puedeSeguir =
    paso === 1 ? !!vista && !!espacios && !!roles.id && !!capa : paso === 2 ? !!resultado : paso === 3 ? !!resultado : false
  const motivoNoAprobar = !huellaModelo
    ? 'Falta leer el modelo'
    : faltan
      ? 'Decide todos los conflictos en el paso 3'
      : !autor.trim()
        ? 'Escribe tu nombre'
        : null
  const puedeAprobar = !!vista && !!espacios && !!huellaModelo && !!resultado && faltan === 0 && autor.trim() !== '' && !!sub

  const aprobar = () => {
    if (!puedeAprobar || !vista || !espacios || !huellaModelo || !resultado || !sub) return
    const nombre = autor.trim()
    guardarAutor(nombre)
    const b = ligaBorrador(ident, { subrama, capa, roles, normalizacion, decisiones: decisionesDe(conflictos, elegidas) })
    const l = ligaAprobada(b, vista, espacios, huellaModelo, nombre, new Date().toISOString())
    cambiar((x) => aprobarEnProyecto(x, l), `Aprobar liga «${sub.nombre}» → ${nombreCapa}`)
    cerrar()
  }

  const ver = (guid: string) => {
    set({ seleccion: guid })
    useEncuadre.getState().pedir({ tipo: 'espacio', key: guid })
  }

  return (
    <aside
      role="dialog"
      aria-label={`Ligar «${sub?.nombre ?? ''}»`}
      className="fixed inset-y-0 right-0 z-50 flex w-[min(40rem,100%)] flex-col border-l border-separator bg-panel shadow-sheet"
    >
      <header className="shrink-0 border-b border-separator px-panel-pad py-3">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-headline">Ligar «{sub?.nombre ?? '—'}»</h2>
          <button onClick={cancelar} className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cancelar (Escape)" title="Cancelar (Escape): no cambia nada">
            <Icon name="close" />
          </button>
        </div>
        <ol className="mt-2 flex flex-wrap gap-1 text-caption" aria-label="Pasos">
          {PASOS.map((t, i) => {
            const n = i + 1
            const actual = n === paso
            return (
              <li key={t}>
                <button
                  onClick={() => n < paso && setPaso(n)}
                  disabled={n >= paso}
                  aria-current={actual ? 'step' : undefined}
                  className={`rounded-pill px-2 py-0.5 ${actual ? 'bg-ink text-on-ink' : n < paso ? 'bg-fill hover:bg-hover' : 'text-ink-secondary'} disabled:cursor-default`}
                >
                  {n}. {t}
                </button>
              </li>
            )
          })}
          <li className="ml-auto self-center text-ink-secondary">Ctrl+Z regresa un paso</li>
        </ol>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-panel-pad py-4">
        {!sub ? (
          <p className="text-body text-status-over">La sub-rama ya no existe en el proyecto.</p>
        ) : error ? (
          <p className="text-body text-status-over">{error}</p>
        ) : !espacios ? (
          <p className="text-body text-ink-secondary">El modelo todavía no se lee: la liga necesita los ID del .3dm.</p>
        ) : !vista ? null : paso === 1 ? (
          <PasoLlaves
            vista={vista}
            capas={capas}
            capa={capa}
            onCapa={setCapa}
            roles={roles}
            onRol={onRol}
            normalizacion={normalizacion}
            onNormalizacion={setNormalizacion}
            idsModelo={idsModelo}
            coincidencias={coincidencias}
          />
        ) : previo.error ? (
          <p className="text-body text-status-over">{previo.error}</p>
        ) : !resultado ? null : paso === 2 ? (
          <PasoVistaPrevia resultado={resultado} espacios={porGuid} onVer={ver} />
        ) : paso === 3 ? (
          <PasoConflictos
            conflictos={conflictos}
            elegidas={elegidas}
            onElegir={(e) => setElegidas((x) => ({ ...x, ...e }))}
            revisar={repaso.revisar}
            geometrias={geometriasDuplicadas}
          />
        ) : (
          <div className="space-y-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-label">
              <dt className="text-ink-secondary">Sub-rama</dt>
              <dd className="font-medium">{sub.nombre}</dd>
              <dt className="text-ink-secondary">Capa</dt>
              <dd className="font-medium">{nombreCapa}</dd>
              <dt className="text-ink-secondary">Llave</dt>
              <dd className="font-medium">
                «{roles.id}» ↔ ID del modelo{Object.keys(normalizacion).length ? ` (${fmt(Object.keys(normalizacion).length)} normalizados)` : ''}
              </dd>
              <dt className="text-ink-secondary">Espacios ligados</dt>
              <dd className="num font-medium">{fmt(Object.keys(resultado.asignados).length)}</dd>
              <dt className="text-ink-secondary">Cambian respecto a lo anterior</dt>
              <dd className="num font-medium">{fmt(cambian)}</dd>
              <dt className="text-ink-secondary">Conflictos</dt>
              <dd className="num font-medium">
                {fmt(conflictos.length)}
                {conflictos.length > 0 && (faltan ? ` · faltan ${fmt(faltan)}` : ' · decididos')}
              </dd>
            </dl>
            {previa?.aprobada && (
              <p className="text-caption text-ink-secondary">
                Reemplaza la aprobación de {previa.aprobada.autor || 'alguien'} ({new Date(previa.aprobada.fecha).toLocaleString('es-MX')}).
              </p>
            )}
            <section className="space-y-1.5">
              <h3 className="text-label font-semibold">Quién aprueba</h3>
              {editarAutor ? (
                <>
                  <input
                    autoFocus
                    value={autor}
                    onChange={(e) => setAutor(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && aprobar()}
                    placeholder="Tu nombre"
                    aria-label="Tu nombre"
                    className={`${CAMPO} w-full max-w-xs py-1.5`}
                  />
                  <p className="text-caption text-ink-secondary">Queda en el archivo de proyecto con la fecha. Se recuerda en este navegador.</p>
                </>
              ) : (
                <p className="text-label">
                  {autor}{' '}
                  <button onClick={() => setEditarAutor(true)} className="pressable rounded-control px-1.5 py-0.5 text-caption font-medium hover:bg-fill">
                    Cambiar
                  </button>
                </p>
              )}
            </section>
            {!huellaModelo && (
              <p role="alert" className="text-caption text-status-over">
                Falta leer el modelo: sin él no se puede saber después si la liga quedó desactualizada.
              </p>
            )}
            <p className="text-caption text-ink-secondary">Al aprobar, el tablero usa estos valores. Se puede deshacer con Ctrl+Z al cerrar el asistente.</p>
          </div>
        )}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-separator px-panel-pad py-3">
        <button onClick={cancelar} className={BOTON_SECUNDARIO}>
          Cancelar
        </button>
        <span className="ml-auto" />
        {paso > 1 && (
          <button onClick={() => setPaso((x) => x - 1)} className={BOTON_SECUNDARIO}>
            Atrás
          </button>
        )}
        {paso < 4 ? (
          <button onClick={() => setPaso((x) => x + 1)} disabled={!puedeSeguir} className={BOTON_PRIMARIO}>
            Siguiente
          </button>
        ) : (
          <button
            onClick={aprobar}
            disabled={!puedeAprobar}
            className={BOTON_PRIMARIO}
            title={motivoNoAprobar ?? undefined}
          >
            {faltan ? `Faltan ${fmt(faltan)} ${faltan === 1 ? 'conflicto' : 'conflictos'} por decidir` : 'Aprobar'}
          </button>
        )}
      </footer>
      {descartando && (
        <Confirmar
          titulo="¿Descartar la liga?"
          texto={<p>Se pierde lo que elegiste en el asistente (roles, normalización o conflictos). El proyecto no cambia.</p>}
          confirmar="Descartar"
          onSi={cerrar}
          onNo={() => setDescartando(false)}
        />
      )}
    </aside>
  )
}

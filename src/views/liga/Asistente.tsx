// Asistente de liga (como un copiloto que pide aprobación). Por ID: 1) llaves y roles, 2) vista previa con el 3D y la
// planta resaltados, 3) conflictos, 4) aprobar. Por propiedades (conteo): ver AsistenteConteo.tsx. Todo vive en el
// estado del asistente hasta «Aprobar», que es un solo `cambiar` (deshacible). «Cancelar» o Escape cierran sin tocar el
// proyecto; Ctrl+Z regresa un paso (ver Marco.tsx).
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { nuevoId, type Rol } from '../../engine/datos/proyecto.ts'
import { ligarPorId, type ResultadoId } from '../../engine/datos/ligaId.ts'
import { proponerNormalizacion } from '../../engine/datos/normalizar.ts'
import { valoresDistintos, vistaDe, type Vista } from '../../engine/datos/recetas.ts'
import { aplicarLigas, espaciosDeLiga } from '../../engine/datos/capas.ts'
import { fmt } from '../../engine/format.ts'
import {
  aprobarEnProyecto, asignarRol, coincidencias as contarCoincidencias, decisionesDe, ligaAprobada, ligaBorrador,
  ROLES_ID, proponerRoles, repasarDecisiones, sinDecidir, tipoPropuesto, type Roles,
} from './logica.ts'
import { PasoLlaves } from './PasoLlaves.tsx'
import { PasoVistaPrevia } from './PasoVistaPrevia.tsx'
import { PasoConflictos } from './PasoConflictos.tsx'
import { AvisoSinModelo, Marco, QuienAprueba, Reemplaza, guardarAutor, mensaje, useAutor, verEspacio, type Base, type TipoLiga } from './Marco.tsx'
import { AsistenteConteo } from './AsistenteConteo.tsx'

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
  const revisada = ligaId ? (p.ligas.find((l) => l.id === ligaId) ?? null) : null
  const { vista, error } = useMemo((): { vista: Vista | null; error: string | null } => {
    try {
      return { vista: vistaDe(p, tablas, { subrama }), error: null }
    } catch (e) {
      return { vista: null, error: mensaje(e) }
    }
  }, [p, tablas, subrama])
  // la liga que se revisa conserva su tipo; una nueva, el que sugieren las columnas
  const [tipo, setTipo] = useState<TipoLiga>(() => revisada?.tipo ?? tipoPropuesto(vista?.tabla.columnas ?? []))

  // mientras está abierto, Ctrl+Z es del asistente
  useEffect(() => {
    useProyecto.getState().setAsistente(true)
    return () => {
      useProyecto.getState().setAsistente(false)
      useApp.getState().set({ resaltado: null })
    }
  }, [])

  const base: Base = { subrama, revisada, vista, error, onTipo: setTipo }
  return tipo === 'id' ? <AsistenteId {...base} /> : <AsistenteConteo {...base} />
}

function AsistenteId({ subrama, revisada, vista, error, onTipo }: Base) {
  const p = useProyecto((s) => s.h.presente)
  const cambiar = useProyecto((s) => s.cambiar)
  const dataSinCapas = useApp((s) => s.dataSinCapas)
  const huellaModelo = useApp((s) => s.huellaModelo)
  const set = useApp((s) => s.set)

  const sub = p.subramas.find((x) => x.id === subrama)
  // la liga que se revisa, si es por ID; una de conteo que se cambia a ID es otra capa: se crea una liga nueva y la de
  // conteo se queda como está
  const previa = revisada?.tipo === 'id' ? revisada : null
  const ligaId = previa?.id ?? null
  const capas = p.capas.filter((c) => c.clase === 'caracteristicas')
  const [idNueva] = useState(() => nuevoId('liga'))
  const ident = useMemo(() => previa ?? { id: idNueva }, [previa, idNueva])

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
    // los roles de la liga que se revisa, sin columnas que ya no existen (ni Edificio o Nivel de un archivo viejo)
    const roles: Roles = previa
      ? Object.fromEntries(Object.entries(previa.roles).filter(([r, c]) => columnas.includes(c) && ROLES_ID.includes(r as Rol)))
      : proponerRoles(columnas, ROLES_ID)
    const normalizacion = previa?.llaves[0] && previa.llaves[0].columna === roles.id ? previa.llaves[0].normalizacion : roles.id ? proponer(roles.id) : {}
    return { roles, normalizacion }
  })
  const [roles, setRoles] = useState<Roles>(inicial.roles)
  const [normalizacion, setNormalizacion] = useState<Record<string, string>>(inicial.normalizacion)
  const [elegidasUsuario, setElegidas] = useState<Record<string, string>>({})
  const autor = useAutor()

  const onRol = (columna: string, rol: Rol | null) => {
    const r = asignarRol(roles, columna, rol)
    if (r.id !== roles.id) setNormalizacion(r.id ? proponer(r.id) : {})
    setRoles(r)
  }

  const coincidencias = useMemo(
    () => (vista && roles.id && espacios ? contarCoincidencias(vista, roles.id, normalizacion, new Set(idsModelo)) : null),
    [vista, roles.id, espacios, idsModelo, normalizacion],
  )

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

  // el 3D y la planta pintan la vista previa
  useEffect(() => {
    set({ resaltado: enVistaPrevia && resultado ? { ligados: new Set(Object.keys(resultado.asignados)), sinFila: new Set(resultado.sinFila), tipo: 'id' } : null })
  }, [enVistaPrevia, resultado, set])

  // algo elegido en el asistente: Cancelar / Escape preguntan antes de descartarlo
  const tocado =
    Object.keys(elegidasUsuario).length > 0 ||
    capa !== (previa?.capa ?? capas[0]?.id ?? '') ||
    JSON.stringify(roles) !== JSON.stringify(inicial.roles) ||
    JSON.stringify(normalizacion) !== JSON.stringify(inicial.normalizacion)

  const nombreCapa = p.capas.find((c) => c.id === capa)?.nombre ?? capa
  const puedeSeguir =
    paso === 1 ? !!vista && !!espacios && !!roles.id && !!capa : paso === 2 ? !!resultado : paso === 3 ? !!resultado : false
  const motivoNoAprobar = !huellaModelo
    ? 'Falta leer el modelo'
    : faltan
      ? 'Decide todos los conflictos en el paso 3'
      : !autor.autor.trim()
        ? 'Escribe tu nombre'
        : null
  const puedeAprobar = !!vista && !!espacios && !!huellaModelo && !!resultado && faltan === 0 && autor.autor.trim() !== '' && !!sub

  const aprobar = () => {
    if (!puedeAprobar || !vista || !espacios || !huellaModelo || !resultado || !sub) return
    const nombre = autor.autor.trim()
    guardarAutor(nombre)
    const b = ligaBorrador(ident, { subrama, capa, roles, normalizacion, decisiones: decisionesDe(conflictos, elegidas) })
    const l = ligaAprobada(b, vista, espacios, huellaModelo, nombre, new Date().toISOString())
    cambiar((x) => aprobarEnProyecto(x, l), `Aprobar liga «${sub.nombre}» → ${nombreCapa}`)
    set({ asistente: null, resaltado: null })
  }

  return (
    <Marco
      titulo={`Ligar «${sub?.nombre ?? '—'}»`}
      pasos={PASOS}
      paso={paso}
      setPaso={setPaso}
      tocado={tocado}
      puedeSeguir={puedeSeguir}
      aprobar={{
        onClick: aprobar,
        disabled: !puedeAprobar,
        title: motivoNoAprobar ?? undefined,
        texto: faltan ? `Faltan ${fmt(faltan)} ${faltan === 1 ? 'conflicto' : 'conflictos'} por decidir` : 'Aprobar',
      }}
    >
      {!sub ? (
        <p className="text-body text-status-over">La sub-rama ya no existe en el proyecto.</p>
      ) : error ? (
        <p className="text-body text-status-over">{error}</p>
      ) : !espacios ? (
        <p className="text-body text-ink-secondary">El modelo todavía no se lee: la liga necesita los ID del .3dm.</p>
      ) : !vista ? null : paso === 1 ? (
        <PasoLlaves
          onTipo={onTipo}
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
        <PasoVistaPrevia resultado={resultado} espacios={porGuid} onVer={verEspacio} />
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
          <Reemplaza revisada={previa} />
          <QuienAprueba a={autor} onEnter={aprobar} />
          <AvisoSinModelo huellaModelo={huellaModelo} />
        </div>
      )}
    </Marco>
  )
}

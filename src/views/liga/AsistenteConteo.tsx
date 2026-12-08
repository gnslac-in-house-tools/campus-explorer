// Asistente de liga por varias propiedades (capa de conteo): 1) llaves (Edificio + Nivel por defecto), granular y
// roles, 2) vista previa de esta sub-rama y de toda la capa, con el 3D y la planta pintando los niveles con filas,
// 3) asignar filas a varios espacios (opcional), 4) aprobar. Al aprobar, el resultado guardado es el de TODA la capa
// (las demás ligas aprobadas más esta): el tablero usa siempre la aprobación más reciente.
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { useEspaciosConteo } from '../../state/derived.ts'
import { nuevoId, type Llave } from '../../engine/datos/proyecto.ts'
import { ligarPorPropiedades, type ResultadoConteo } from '../../engine/datos/ligaConteo.ts'
import { propiedadesModelo } from '../../engine/datos/capas.ts'
import { fuenteDeLiga, fuentesDeCapa, hermanasDesactualizadas, refrescarHermanas } from '../../engine/datos/personas.ts'
import { valoresDistintos } from '../../engine/datos/recetas.ts'
import { fmt } from '../../engine/format.ts'
import {
  ROLES_CONTEO, aprobarEnProyecto, columnaPorNombre, guidsConDatos, ligaConteoAprobada, ligaConteoBorrador, llavesPropuestas,
  resumenConteo, rolesConteoPropuestos, type Roles,
} from './logica.ts'
import { PasoLlavesConteo } from './PasoLlaves.tsx'
import { PasoVistaPreviaConteo } from './PasoVistaPrevia.tsx'
import { PasoMultiEspacio } from './PasoMultiEspacio.tsx'
import { Confirmar } from '../Dialogo.tsx'
import { AvisoSinModelo, Marco, QuienAprueba, Reemplaza, guardarAutor, mensaje, useAutor, verEspacio, type Base } from './Marco.tsx'

const PASOS = ['Llaves', 'Vista previa', 'Varios espacios', 'Aprobar'] as const

export function AsistenteConteo({ subrama, revisada, vista, error, onTipo }: Base) {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const cambiar = useProyecto((s) => s.cambiar)
  const huellaModelo = useApp((s) => s.huellaModelo)
  const set = useApp((s) => s.set)
  // Edificio y Nivel efectivos (los de prepare): los mismos con que el tablero cruza las personas con los espacios
  const espacios = useEspaciosConteo()

  const sub = p.subramas.find((x) => x.id === subrama)
  // la liga que se revisa, si es por propiedades; una por ID que se cambia a conteo es otra capa: se crea una liga nueva
  // y la de ID se queda como está
  const previa = revisada?.tipo === 'propiedades' ? revisada : null
  const capas = p.capas.filter((c) => c.clase === 'conteo')
  const [idNueva] = useState(() => nuevoId('liga'))
  const ident = useMemo(() => previa ?? { id: idNueva }, [previa, idNueva])

  const propiedades = useMemo(() => (espacios ? propiedadesModelo(espacios) : []), [espacios])

  const [paso, setPaso] = useState(1)
  const [inicial] = useState(() => {
    const columnas = vista?.tabla.columnas ?? []
    const existe = (c: string | undefined) => !!c && columnas.includes(c)
    if (previa) {
      const roles: Roles = {}
      for (const r of ROLES_CONTEO) if (existe(previa.roles[r])) roles[r] = previa.roles[r]
      return {
        capa: previa.capa,
        // una columna que ya no existe se deja vacía: se ve y se elige otra
        llaves: previa.llaves.map((l): Llave => (existe(l.columna) ? l : { ...l, columna: '' })),
        granular: previa.llaveGranular && existe(previa.llaveGranular.columna) ? previa.llaveGranular : null,
        roles,
        valorFlotante: roles.tipoUso ? previa.valorFlotante : null,
        multiEspacio: previa.multiEspacio,
      }
    }
    const roles = rolesConteoPropuestos(columnas)
    // el valor «Flotante» del tipo de uso, si está
    const flotante = vista && roles.tipoUso ? columnaPorNombre(valoresDistintos(vista, roles.tipoUso).map((v) => v.valor), 'Flotante') ?? null : null
    return {
      capa: capas[0]?.id ?? '',
      llaves: vista && espacios ? llavesPropuestas(vista, espacios) : [],
      granular: null as Llave | null,
      roles,
      valorFlotante: flotante,
      multiEspacio: {} as Record<string, string[]>,
    }
  })
  const [capa, setCapa] = useState(inicial.capa)
  const [llaves, setLlaves] = useState<Llave[]>(inicial.llaves)
  const [granular, setGranular] = useState<Llave | null>(inicial.granular)
  const [roles, setRoles] = useState<Roles>(inicial.roles)
  const [valorFlotante, setValorFlotante] = useState<string | null>(inicial.valorFlotante)
  const [multiEspacio, setMultiEspacio] = useState<Record<string, string[]>>(inicial.multiEspacio)
  const autor = useAutor()

  const borrador = useMemo(
    () => ligaConteoBorrador(ident, { subrama, capa, llaves, granular, roles, valorFlotante, multiEspacio }),
    [ident, subrama, capa, llaves, granular, roles, valorFlotante, multiEspacio],
  )

  // vista previa: esta sub-rama sola (pasos 2 a 4) y la capa completa, las demás ligas aprobadas + esta (solo en la vista
  // previa y en el resumen de aprobar: en el paso 3 cada casilla recalcula solo esta sub-rama)
  const enVistaPrevia = paso >= 2
  const conCapa = paso === 2 || paso === 4
  const previo = useMemo((): { capa: ResultadoConteo | null; sola: ResultadoConteo; fuentes: number; omitidas: string[] } | { error: string } | null => {
    if (!enVistaPrevia || !vista || !espacios) return null
    try {
      const sola = ligarPorPropiedades([fuenteDeLiga(p, borrador, vista)], espacios)
      if (!conCapa) return { capa: null, sola, fuentes: 0, omitidas: [] }
      const { fuentes, omitidas } = fuentesDeCapa(p, tablas, borrador, vista)
      return { capa: ligarPorPropiedades(fuentes, espacios), sola, fuentes: fuentes.length, omitidas }
    } catch (e) {
      return { error: mensaje(e) }
    }
  }, [enVistaPrevia, conCapa, vista, espacios, p, tablas, borrador])
  const ok = previo && !('error' in previo) ? previo : null
  // las otras sub-ramas aprobadas de la capa que cambiaron desde su aprobación: al aprobar se cuentan con su tabla de hoy
  const hermanas = useMemo(
    () => (conCapa && huellaModelo ? hermanasDesactualizadas(p, tablas, borrador, huellaModelo) : []),
    [conCapa, huellaModelo, p, tablas, borrador],
  )
  const nombresHermanas = hermanas.map((h) => h.nombre)

  // el 3D y la planta pintan los niveles con filas de esta sub-rama
  useEffect(() => {
    set({ resaltado: ok && espacios ? { ligados: guidsConDatos(ok.sola, espacios), sinFila: new Set(), tipo: 'conteo' } : null })
  }, [ok, espacios, set])

  const tocado = JSON.stringify({ capa, llaves, granular, roles, valorFlotante, multiEspacio }) !== JSON.stringify(inicial)
  const nombreCapa = p.capas.find((c) => c.id === capa)?.nombre ?? capa
  const nombres = useMemo(() => new Map(p.subramas.map((s) => [s.id, s.nombre])), [p.subramas])
  const resumenCapa = useMemo(() => (ok?.capa && paso === 4 ? resumenConteo(ok.capa) : null), [ok, paso])
  const resumenSola = useMemo(() => (ok && paso === 4 ? resumenConteo(ok.sola) : null), [ok, paso])

  const puedeSeguir = paso === 1 ? !!vista && !!espacios && !!capa && borrador.llaves.length > 0 : !!ok
  const motivoNoAprobar = !huellaModelo ? 'Falta leer el modelo' : !autor.autor.trim() ? 'Escribe tu nombre' : null
  const puedeAprobar = !!vista && !!espacios && !!huellaModelo && !!ok && autor.autor.trim() !== '' && !!sub

  // Antes de aprobar se confirma lo que la capa cuenta sin que nadie lo haya revisado aquí: sub-ramas aprobadas cuya
  // tabla no se puede leer (sus personas salen del tablero) y las que cambiaron desde su aprobación (entran con su
  // tabla de hoy).
  const [porConfirmar, setPorConfirmar] = useState<{ omitidas: string[]; hermanas: string[] } | null>(null)
  const aprobar = (confirmado = false) => {
    if (!puedeAprobar || !vista || !espacios || !huellaModelo || !sub) return
    const { fuentes, omitidas } = fuentesDeCapa(p, tablas, borrador, vista)
    const cambiadas = hermanasDesactualizadas(p, tablas, borrador, huellaModelo)
    if ((omitidas.length || cambiadas.length) && !confirmado) {
      setPorConfirmar({ omitidas, hermanas: cambiadas.map((h) => h.nombre) })
      return
    }
    const nombre = autor.autor.trim()
    guardarAutor(nombre)
    const l = ligaConteoAprobada(borrador, fuentes, vista, espacios, huellaModelo, nombre, new Date().toISOString())
    // las hermanas confirmadas guardan el mismo conteo de la capa que esta liga
    const resultado = l.aprobada!.resultado as ResultadoConteo
    cambiar((x) => refrescarHermanas(aprobarEnProyecto(x, l), cambiadas, resultado), `Aprobar liga «${sub.nombre}» → ${nombreCapa}`)
    set({ asistente: null, resaltado: null })
  }
  const lista = (ns: string[]) => ns.map((n) => `«${n}»`).join(', ')

  const nManual = Object.keys(borrador.multiEspacio).length
  return (
    <Marco
      titulo={`Ligar «${sub?.nombre ?? '—'}»`}
      pasos={PASOS}
      paso={paso}
      setPaso={setPaso}
      tocado={tocado}
      puedeSeguir={puedeSeguir}
      textoSiguiente={paso === 3 && !nManual ? 'Omitir' : 'Siguiente'}
      aprobar={{ onClick: () => aprobar(), disabled: !puedeAprobar, title: motivoNoAprobar ?? undefined, texto: 'Aprobar' }}
      dialogo={!!porConfirmar}
    >
      {porConfirmar && (
        <Confirmar
          titulo={porConfirmar.hermanas.length ? '¿Volver a contar las demás sub-ramas con sus datos de hoy?' : '¿Aprobar sin todas las sub-ramas?'}
          texto={
            <div className="space-y-2">
              {porConfirmar.hermanas.length > 0 && (
                <p>
                  {lista(porConfirmar.hermanas)} {porConfirmar.hermanas.length === 1 ? 'cambió' : 'cambiaron'} desde su aprobación (su Excel o el modelo). Al
                  aprobar, la capa se vuelve a contar con sus datos actuales: esos cambios entran al tablero sin otra revisión y{' '}
                  {porConfirmar.hermanas.length === 1 ? 'su liga deja' : 'sus ligas dejan'} de verse desactualizadas.
                </p>
              )}
              {porConfirmar.omitidas.length > 0 && (
                <p>
                  No se pudo leer la tabla de {lista(porConfirmar.omitidas)}. Al aprobar, la capa se vuelve a contar sin sus filas: esas personas salen del
                  tablero hasta que se revise esa sub-rama.
                </p>
              )}
              <p>Se puede deshacer con Ctrl+Z.</p>
            </div>
          }
          confirmar="Aprobar de todos modos"
          onSi={() => {
            setPorConfirmar(null)
            aprobar(true)
          }}
          onNo={() => setPorConfirmar(null)}
        />
      )}
      {!sub ? (
        <p className="text-body text-status-over">La sub-rama ya no existe en el proyecto.</p>
      ) : error ? (
        <p className="text-body text-status-over">{error}</p>
      ) : !espacios ? (
        <p className="text-body text-ink-secondary">El modelo todavía no se lee: la liga necesita el edificio y el nivel de cada espacio del .3dm.</p>
      ) : !vista ? null : paso === 1 ? (
        <PasoLlavesConteo
          onTipo={onTipo}
          vista={vista}
          capas={capas}
          capa={capa}
          onCapa={setCapa}
          llaves={llaves}
          onLlaves={setLlaves}
          granular={granular}
          onGranular={setGranular}
          roles={roles}
          onRoles={setRoles}
          valorFlotante={valorFlotante}
          onValorFlotante={setValorFlotante}
          espacios={espacios}
          propiedades={propiedades}
        />
      ) : previo && 'error' in previo ? (
        <p className="text-body text-status-over">{previo.error}</p>
      ) : !ok ? null : paso === 2 ? (
        !ok.capa ? null : <PasoVistaPreviaConteo
          capa={ok.capa}
          sola={ok.sola}
          nombreCapa={nombreCapa}
          fuentes={ok.fuentes}
          omitidas={ok.omitidas}
          desactualizadas={nombresHermanas}
          vista={vista}
          liga={borrador}
          nombres={nombres}
        />
      ) : paso === 3 ? (
        <PasoMultiEspacio
          vista={vista}
          liga={borrador}
          resultado={ok.sola}
          espacios={espacios}
          multiEspacio={multiEspacio}
          onMultiEspacio={setMultiEspacio}
          onVer={verEspacio}
        />
      ) : (
        <div className="space-y-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-label">
            <dt className="text-ink-secondary">Sub-rama</dt>
            <dd className="font-medium">{sub.nombre}</dd>
            <dt className="text-ink-secondary">Capa</dt>
            <dd className="font-medium">{nombreCapa}</dd>
            <dt className="text-ink-secondary">Llaves</dt>
            <dd className="font-medium">
              {borrador.llaves.map((l) => `«${l.columna}» ↔ ${l.propiedad}${Object.keys(l.normalizacion).length ? ` (${fmt(Object.keys(l.normalizacion).length)} normalizados)` : ''}`).join(' · ')}
            </dd>
            <dt className="text-ink-secondary">Granular</dt>
            <dd className="font-medium">{borrador.llaveGranular ? `«${borrador.llaveGranular.columna}» ↔ ID` : 'Sin llave granular'}</dd>
            <dt className="text-ink-secondary">Flotante</dt>
            <dd className="font-medium">{borrador.valorFlotante ? `«${borrador.roles.tipoUso}» = ${borrador.valorFlotante}` : 'Nadie'}</dd>
            <dt className="text-ink-secondary">Asignadas a varios espacios</dt>
            <dd className="num font-medium">{fmt(nManual)}</dd>
            {resumenSola && (
              <>
                <dt className="text-ink-secondary">Filas ligadas de esta sub-rama</dt>
                <dd className="num font-medium">
                  {fmt(resumenSola.ligadas)} de {fmt(resumenSola.filas)}
                </dd>
              </>
            )}
            {resumenCapa && (
              <>
                <dt className="text-ink-secondary">Personas en la capa con esta aprobación</dt>
                <dd className="num font-medium">
                  {fmt(resumenCapa.ligadas)} ({fmt(ok.fuentes)} {ok.fuentes === 1 ? 'sub-rama' : 'sub-ramas'})
                </dd>
              </>
            )}
          </dl>
          {ok.omitidas.length > 0 && (
            <p role="alert" className="text-caption text-status-over">
              No entran al total: {lista(ok.omitidas)} (no se pudo leer su tabla).
            </p>
          )}
          {nombresHermanas.length > 0 && (
            <p role="alert" className="text-caption text-status-over">
              Se vuelven a contar con su tabla actual: {lista(nombresHermanas)} ({nombresHermanas.length === 1 ? 'cambió' : 'cambiaron'} desde su aprobación). Se
              pide confirmación al aprobar.
            </p>
          )}
          <Reemplaza revisada={previa} />
          <QuienAprueba a={autor} onEnter={() => aprobar()} />
          <AvisoSinModelo huellaModelo={huellaModelo} />
        </div>
      )}
    </Marco>
  )
}

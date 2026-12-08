// Árbol de la ventana de datos: madre → ramas → sub-ramas → liga, con el estado de cada liga (sin liga, pendiente,
// aprobada, desactualizada). Crear, renombrar y borrar (con confirmación) pasan por `cambiar`: todo se deshace.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useProyecto } from '../../state/proyecto.ts'
import { useApp, type NodoDatos } from '../../state/store.ts'
import { nombreArchivoMadre, nuevoId, type Liga, type Proyecto } from '../../engine/datos/proyecto.ts'
import { vistaDe } from '../../engine/datos/recetas.ts'
import type { Tabla } from '../../engine/datos/tabla.ts'
import { Icon } from '../controls.tsx'
import { Confirmar } from '../Dialogo.tsx'
import { esDeCapaDesajustada, useDesajusteConteo } from '../liga/AvisoLigas.tsx'
import { capaDeConteo, desajusteConteo } from '../../engine/datos/personas.ts'
import { borrarNodo, dependientes, estadoLiga, huellaDe, nombreNuevo, type EstadoLiga } from './logica.ts'
import { SubramasDesdeExcel } from './SubramasDesdeExcel.tsx'

const TEXTO_LIGA: Record<EstadoLiga, string> = {
  sin: 'Sin liga',
  pendiente: 'Liga pendiente',
  aprobada: 'Liga aprobada',
  desactualizada: 'Liga desactualizada',
}

/** Ícono de estado de liga (con su texto para lectores de pantalla y en el title). */
export function IconoLiga({ estado }: { estado: EstadoLiga }) {
  const color =
    estado === 'aprobada' ? 'text-status-within' : estado === 'desactualizada' ? 'text-status-over' : estado === 'pendiente' ? 'text-earth' : 'text-ink-tertiary'
  return (
    <span className={`inline-grid h-[16px] w-[16px] shrink-0 place-items-center ${color}`} title={TEXTO_LIGA[estado]}>
      <svg aria-hidden width={14} height={14} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
        {estado === 'sin' && <circle cx="8" cy="8" r="5.5" strokeDasharray="2 2" />}
        {estado === 'pendiente' && (
          <>
            <circle cx="8" cy="8" r="5.5" />
            <path d="M8 5v3.2l2 1.3" />
          </>
        )}
        {estado === 'aprobada' && (
          <>
            <circle cx="8" cy="8" r="5.5" />
            <path d="m5.6 8.2 1.6 1.6 3.2-3.4" />
          </>
        )}
        {estado === 'desactualizada' && <path d="M8 2.5 14 13H2L8 2.5Zm0 4v3m0 1.8h.01" />}
      </svg>
      <span className="sr-only">{TEXTO_LIGA[estado]}</span>
    </span>
  )
}

const ACCION = 'pressable whitespace-nowrap rounded-control px-1.5 py-0.5 text-caption font-medium hover:bg-fill disabled:opacity-40 disabled:hover:bg-transparent'

function Fila({
  nivel,
  activo,
  onElegir,
  icono,
  titulo,
  detalle,
  acciones,
  renombrar,
}: {
  nivel: number
  activo: boolean
  onElegir?: () => void
  icono: ReactNode
  titulo: ReactNode
  detalle?: ReactNode
  acciones?: ReactNode
  /** Mientras se renombra: el campo de texto en lugar del título. */
  renombrar?: ReactNode
}) {
  return (
    <div
      role="treeitem"
      aria-selected={activo}
      aria-level={nivel + 1}
      className={`group rounded-control ${activo ? 'bg-fill' : 'hover:bg-hover'}`}
      style={{ paddingLeft: 8 + nivel * 16 }}
    >
      <div className="flex min-h-[30px] items-center gap-1.5 pr-1">
        {icono}
        {renombrar ?? (
          <button onClick={onElegir} disabled={!onElegir} className="min-w-0 flex-1 truncate py-1 text-left text-label disabled:cursor-default" title={typeof titulo === 'string' ? titulo : undefined}>
            {titulo}
          </button>
        )}
      </div>
      {detalle && <div className="pb-1 pr-2 text-caption">{detalle}</div>}
      {acciones && (
        <div className={`flex-wrap gap-0.5 pb-1 ${activo ? 'flex' : 'hidden group-focus-within:flex group-hover:flex'}`}>{acciones}</div>
      )}
    </div>
  )
}

function CampoNombre({ inicial, onListo }: { inicial: string; onListo: (nombre: string | null) => void }) {
  const [v, setV] = useState(inicial)
  // Enter y luego el blur al desmontar: solo cuenta el primero
  const listo = useRef(false)
  const fin = (nombre: string | null) => {
    if (listo.current) return
    listo.current = true
    onListo(nombre)
  }
  return (
    <input
      autoFocus
      value={v}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => fin(v.trim() || null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') fin(v.trim() || null)
        if (e.key === 'Escape') {
          e.stopPropagation()
          fin(null)
        }
      }}
      aria-label="Nombre"
      className="my-0.5 min-w-0 flex-1 rounded-control border border-ink bg-panel px-1.5 py-0.5 text-label outline-none"
    />
  )
}

/**
 * Estado de liga por sub-rama (y por liga). La vista solo se arma si hay algo aprobado que comparar. Las ligas de la
 * capa de conteo cuyo conteo vigente ya no cuadra (ver desajusteConteo) están desactualizadas.
 */
function useEstados(p: Proyecto, tablas: Record<string, Tabla>, huellaModelo: string | null) {
  const desajuste = useDesajusteConteo()
  return useMemo(() => {
    const porLiga = new Map<string, EstadoLiga>()
    for (const l of p.ligas) {
      let vista = null
      if (l.aprobada) {
        try {
          vista = vistaDe(p, tablas, { subrama: l.subrama })
        } catch {
          vista = null
        }
      }
      porLiga.set(l.id, estadoLiga(l, vista, huellaModelo, esDeCapaDesajustada(p, l, desajuste)))
    }
    return porLiga
  }, [p, tablas, huellaModelo, desajuste])
}

const ORDEN_ESTADO: EstadoLiga[] = ['desactualizada', 'pendiente', 'aprobada']

export function Arbol({ nodo, onElegir }: { nodo: NodoDatos | null; onElegir: (n: NodoDatos | null) => void }) {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const errores = useProyecto((s) => s.erroresTablas)
  const cambiar = useProyecto((s) => s.cambiar)
  const huellaModelo = useApp((s) => s.huellaModelo)
  const hayExcel = useApp((s) => (s.clasificados?.excels.length ?? 0) > 0)
  const hayModelo = useApp((s) => !!s.dataSinCapas)
  const set = useApp((s) => s.set)
  const [renombrando, setRenombrando] = useState<string | null>(null)
  const [borrando, setBorrando] = useState<NodoDatos | null>(null)
  /** Rama a la que se le copian sub-ramas desde los filtros de un Excel. */
  const [desdeExcel, setDesdeExcel] = useState<string | null>(null)
  const estados = useEstados(p, tablas, huellaModelo)

  const es = (tipo: NodoDatos['tipo'], id: string) => nodo?.tipo === tipo && nodo.id === id
  const ligasDe = (subrama: string): Liga[] => p.ligas.filter((l) => l.subrama === subrama)
  const estadoSub = (subrama: string): EstadoLiga => {
    const ls = ligasDe(subrama).map((l) => estados.get(l.id) ?? 'pendiente')
    return ORDEN_ESTADO.find((e) => ls.includes(e)) ?? 'sin'
  }

  const nuevaRama = (madre: string) => {
    const id = nuevoId('rama')
    cambiar((x) => ({ ...x, ramas: [...x.ramas, { id, madre, nombre: nombreNuevo(x.ramas.map((r) => r.nombre), 'Rama nueva'), columnas: [] }] }), 'Nueva rama')
    onElegir({ tipo: 'rama', id })
    setRenombrando(id)
  }
  const nuevaSubrama = (rama: string) => {
    const id = nuevoId('subrama')
    cambiar(
      (x) => ({
        ...x,
        subramas: [...x.subramas, { id, rama, nombre: nombreNuevo(x.subramas.filter((s) => s.rama === rama).map((s) => s.nombre), 'Sub-rama nueva'), filtros: {}, filasOcultas: [] }],
      }),
      'Nueva sub-rama',
    )
    onElegir({ tipo: 'subrama', id })
    setRenombrando(id)
  }
  const renombrar = (tipo: 'rama' | 'subrama', id: string, nombre: string | null) => {
    setRenombrando(null)
    if (!nombre) return
    if (tipo === 'rama') {
      const r = p.ramas.find((x) => x.id === id)
      if (r && r.nombre !== nombre) cambiar((x) => ({ ...x, ramas: x.ramas.map((y) => (y.id === id ? { ...y, nombre } : y)) }), `Renombrar «${r.nombre}»`)
    } else {
      const s = p.subramas.find((x) => x.id === id)
      if (s && s.nombre !== nombre) cambiar((x) => ({ ...x, subramas: x.subramas.map((y) => (y.id === id ? { ...y, nombre } : y)) }), `Renombrar «${s.nombre}»`)
    }
  }
  const aceptarExcel = (madre: string, t: Tabla) => {
    const h = huellaDe(t)
    cambiar((x) => ({ ...x, madres: x.madres.map((m) => (m.id === madre ? { ...m, huella: h } : m)) }), 'Aceptar cambios del Excel')
  }

  const nombreDe = (n: NodoDatos): string => {
    if (n.tipo === 'madre') {
      const m = p.madres.find((x) => x.id === n.id)
      return m ? `${nombreArchivoMadre(m.archivo)} · ${m.hoja}` : ''
    }
    if (n.tipo === 'rama') return p.ramas.find((x) => x.id === n.id)?.nombre ?? ''
    return p.subramas.find((x) => x.id === n.id)?.nombre ?? ''
  }
  const textoBorrar = (n: NodoDatos) => {
    const d = dependientes(p, n)
    const partes = [
      d.ramas ? `${d.ramas} ${d.ramas === 1 ? 'rama' : 'ramas'}` : '',
      d.subramas ? `${d.subramas} ${d.subramas === 1 ? 'sub-rama' : 'sub-ramas'}` : '',
      d.ligas ? `${d.ligas} ${d.ligas === 1 ? 'liga' : 'ligas'}` : '',
    ].filter(Boolean)
    // una liga aprobada a la capa de conteo que se va: sus personas salen del tablero y la capa queda por recontar
    const despues = borrarNodo(p, n)
    const quedan = new Set(despues.ligas.map((l) => l.id))
    const conteo = capaDeConteo(p)
    const sacaPersonas = p.ligas.some((l) => !quedan.has(l.id) && l.aprobada && l.capa === conteo)
    const recontar = sacaPersonas && desajusteConteo(despues, null) !== null
    const capaConteo = p.capas.find((c) => c.id === conteo)?.nombre ?? ''
    return (
      <>
        {partes.length > 0 && <p>Se borra también lo que cuelga de ahí: {partes.join(', ')}.</p>}
        {sacaPersonas && (
          <p className="mt-1">
            Sus personas salen del tablero (capa «{capaConteo}»)
            {recontar ? ' y las demás ligas de esa capa quedan desactualizadas hasta que vuelvas a aprobar una' : ''}.
          </p>
        )}
        <p className="mt-1 text-ink-secondary">{n.tipo === 'madre' ? 'El Excel no se toca. ' : ''}Puedes deshacerlo con Ctrl+Z.</p>
      </>
    )
  }
  const borrar = (n: NodoDatos) => {
    const etiqueta = `Borrar «${nombreDe(n)}»`
    // al borrar, se elige el padre
    const padre: NodoDatos | null =
      n.tipo === 'subrama'
        ? { tipo: 'rama', id: p.subramas.find((s) => s.id === n.id)?.rama ?? '' }
        : n.tipo === 'rama'
          ? { tipo: 'madre', id: p.ramas.find((r) => r.id === n.id)?.madre ?? '' }
          : null
    cambiar((x) => borrarNodo(x, n), etiqueta)
    setBorrando(null)
    onElegir(padre)
  }

  return (
    <nav aria-label="Tablas" className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-separator px-3 py-2">
        <span className="eyebrow">Tablas</span>
        <button onClick={() => set({ nuevaMadre: true })} disabled={!hayExcel} className={ACCION} title={hayExcel ? 'Una hoja de un Excel de la carpeta' : 'La carpeta no tiene archivos .xlsx'}>
          + Madre
        </button>
      </div>
      <div role="tree" aria-label="Madres, ramas y sub-ramas" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
        {!p.madres.length && <p className="px-2 py-3 text-caption text-ink-secondary">Todavía no hay tabla madre.</p>}
        {p.madres.map((m) => {
          const t = tablas[m.id]
          const cambio = t && huellaDe(t) !== m.huella
          return (
            <div key={m.id}>
              <Fila
                nivel={0}
                activo={es('madre', m.id)}
                onElegir={() => onElegir({ tipo: 'madre', id: m.id })}
                icono={<Icon name="layers" size={14} />}
                titulo={`${nombreArchivoMadre(m.archivo)} · ${m.hoja}`}
                detalle={
                  errores[m.id] ? (
                    <span className="text-status-over">No se pudo leer: {errores[m.id]}</span>
                  ) : cambio ? (
                    <span className="flex flex-wrap items-center gap-1 text-status-over">
                      <Icon name="alert" size={12} /> El Excel cambió
                      <button onClick={() => aceptarExcel(m.id, t)} className={`${ACCION} text-ink`} title="Registrar la versión actual del Excel como la de esta madre">
                        Aceptar cambios
                      </button>
                    </span>
                  ) : null
                }
                acciones={
                  <>
                    <button onClick={() => nuevaRama(m.id)} className={ACCION}>
                      + Rama
                    </button>
                    <button onClick={() => setBorrando({ tipo: 'madre', id: m.id })} className={ACCION}>
                      Borrar
                    </button>
                  </>
                }
              />
              {p.ramas
                .filter((r) => r.madre === m.id)
                .map((r) => (
                  <div key={r.id}>
                    <Fila
                      nivel={1}
                      activo={es('rama', r.id)}
                      onElegir={() => onElegir({ tipo: 'rama', id: r.id })}
                      icono={<Icon name="arrowsDown" size={14} />}
                      titulo={r.nombre}
                      renombrar={renombrando === r.id ? <CampoNombre inicial={r.nombre} onListo={(n) => renombrar('rama', r.id, n)} /> : undefined}
                      detalle={<span className="text-ink-secondary">{r.columnas.length} columnas</span>}
                      acciones={
                        <>
                          <button onClick={() => nuevaSubrama(r.id)} className={ACCION}>
                            + Sub-rama
                          </button>
                          <button
                            onClick={() => setDesdeExcel(r.id)}
                            disabled={!hayExcel}
                            className={ACCION}
                            title="Crear sub-ramas con los mismos filtros que tienen puestos las hojas de un Excel de la carpeta"
                          >
                            Desde Excel…
                          </button>
                          <button onClick={() => setRenombrando(r.id)} className={ACCION}>
                            Renombrar
                          </button>
                          <button onClick={() => setBorrando({ tipo: 'rama', id: r.id })} className={ACCION}>
                            Borrar
                          </button>
                        </>
                      }
                    />
                    {p.subramas
                      .filter((s) => s.rama === r.id)
                      .map((s) => (
                        <div key={s.id}>
                          <Fila
                            nivel={2}
                            activo={es('subrama', s.id)}
                            onElegir={() => onElegir({ tipo: 'subrama', id: s.id })}
                            icono={<IconoLiga estado={estadoSub(s.id)} />}
                            titulo={s.nombre}
                            renombrar={renombrando === s.id ? <CampoNombre inicial={s.nombre} onListo={(n) => renombrar('subrama', s.id, n)} /> : undefined}
                            acciones={
                              <>
                                <button
                                  onClick={() => set({ asistente: { subrama: s.id, liga: null } })}
                                  disabled={!hayModelo}
                                  className={ACCION}
                                  title={
                                    hayModelo
                                      ? 'Una liga nueva de esta sub-rama a los espacios del modelo (por ID o por varias propiedades). Las que ya tiene se abren con «Revisar».'
                                      : 'Primero se tiene que leer el modelo'
                                  }
                                >
                                  Ligar…
                                </button>
                                <button onClick={() => setRenombrando(s.id)} className={ACCION}>
                                  Renombrar
                                </button>
                                <button onClick={() => setBorrando({ tipo: 'subrama', id: s.id })} className={ACCION}>
                                  Borrar
                                </button>
                              </>
                            }
                          />
                          {ligasDe(s.id).map((l) => {
                            const e = estados.get(l.id) ?? 'pendiente'
                            const capa = p.capas.find((c) => c.id === l.capa)?.nombre ?? l.capa
                            return (
                              <Fila
                                key={l.id}
                                nivel={3}
                                activo={false}
                                icono={<IconoLiga estado={e} />}
                                titulo={`${l.tipo === 'id' ? 'Liga por ID' : 'Liga por propiedades'} → ${capa}`}
                                detalle={<span className={e === 'desactualizada' ? 'text-status-over' : 'text-ink-secondary'}>{TEXTO_LIGA[e]}</span>}
                                acciones={
                                  <button onClick={() => set({ asistente: { subrama: s.id, liga: l.id } })} disabled={!hayModelo} className={ACCION}>
                                    Revisar
                                  </button>
                                }
                              />
                            )
                          })}
                        </div>
                      ))}
                  </div>
                ))}
            </div>
          )
        })}
      </div>
      {desdeExcel && (
        <SubramasDesdeExcel
          rama={desdeExcel}
          onCerrar={() => setDesdeExcel(null)}
          onCreadas={(ids) => {
            setDesdeExcel(null)
            if (ids[0]) onElegir({ tipo: 'subrama', id: ids[0] })
          }}
        />
      )}
      {borrando && (
        <Confirmar
          titulo={`¿Borrar «${nombreDe(borrando)}»?`}
          texto={textoBorrar(borrando)}
          confirmar="Borrar"
          onSi={() => borrar(borrando)}
          onNo={() => setBorrando(null)}
        />
      )}
    </nav>
  )
}

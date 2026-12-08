// Ventana de datos (emergente, grande, con fondo oscuro sobre el visor): el árbol de madres, ramas y sub-ramas a la izquierda y, a la
// derecha, la tabla del nodo elegido. Madre: solo lectura. Rama: columnas. Sub-rama: filtros y filas ocultas.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useApp, type NodoDatos } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { nombreArchivoMadre, type FiltroColumna, type Proyecto, type Subrama } from '../../engine/datos/proyecto.ts'
import { aplicarSubrama, valoresDistintos, vaciasPorColumna, vistaDe, type Vista } from '../../engine/datos/recetas.ts'
import type { Tabla } from '../../engine/datos/tabla.ts'
import { fmt } from '../../engine/format.ts'
import { Icon } from '../controls.tsx'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO } from '../Dialogo.tsx'
import { AvisoCambioExterno, IndicadorGuardado } from '../Fuentes.tsx'
import { Arbol } from './Arbol.tsx'
import { AvisoLigas } from '../liga/AvisoLigas.tsx'
import { TablaDatos } from './TablaDatos.tsx'
import { SelectorColumnas } from './SelectorColumnas.tsx'
import { BotonFiltro, MenuFiltro } from './MenuFiltro.tsx'

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** La vista de un nodo, o el error de por qué no se puede armar (Excel sin leer, nodo borrado…). */
function useVistaNodo(p: Proyecto, tablas: Record<string, Tabla>, nodo: { madre?: string; rama?: string; subrama?: string }) {
  const { madre, rama, subrama } = nodo
  return useMemo((): { vista: Vista | null; error: string | null } => {
    try {
      return { vista: vistaDe(p, tablas, { madre, rama, subrama }), error: null }
    } catch (e) {
      return { vista: null, error: mensaje(e) }
    }
  }, [p, tablas, madre, rama, subrama])
}

/** El nodo elegido si todavía existe; si no, la primera madre (o nada). */
function nodoValido(p: Proyecto, n: NodoDatos | null): NodoDatos | null {
  if (n) {
    const lista = n.tipo === 'madre' ? p.madres : n.tipo === 'rama' ? p.ramas : p.subramas
    if (lista.some((x) => x.id === n.id)) return n
  }
  return p.madres[0] ? { tipo: 'madre', id: p.madres[0].id } : null
}

function Aviso({ children, tono = 'aviso' }: { children: ReactNode; tono?: 'aviso' | 'error' }) {
  return (
    <div role={tono === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-control px-3 py-2 text-caption ${tono === 'error' ? 'bg-earth-soft text-status-over' : 'bg-earth-soft'}`}>
      <Icon name="alert" size={14} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function Faltantes({ columnas }: { columnas: string[] }) {
  if (!columnas.length) return null
  return (
    <Aviso>
      {columnas.length === 1 ? 'Esta columna ya no existe en el Excel: ' : 'Estas columnas ya no existen en el Excel: '}
      {columnas.map((c) => `«${c}»`).join(', ')}. No truena nada: se ignoran hasta que las quites o vuelvan a aparecer.
    </Aviso>
  )
}

function Encabezado({ titulo, detalle, children }: { titulo: string; detalle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-separator px-4 py-3">
      <div className="min-w-0">
        <h3 className="truncate text-headline">{titulo}</h3>
        {detalle && <div className="text-caption text-ink-secondary">{detalle}</div>}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

function ContenidoMadre({ id }: { id: string }) {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const m = p.madres.find((x) => x.id === id)!
  const { vista, error } = useVistaNodo(p, tablas, { madre: id })
  return (
    <div className="flex h-full flex-col">
      <Encabezado
        titulo={`${nombreArchivoMadre(m.archivo)} · ${m.hoja}`}
        detalle={
          <>
            Madre (solo lectura) · encabezados en la fila {m.filaEncabezados} · {m.llaveFila ? `llave de fila «${m.llaveFila}»` : 'sin llave: número de fila'}
            {vista && ` · ${fmt(vista.tabla.filas.length)} filas · ${fmt(vista.tabla.columnas.length)} columnas`}
          </>
        }
      />
      <div className="space-y-2 px-4 empty:hidden [&:not(:empty)]:py-2">
        {error && <Aviso tono="error">{error}</Aviso>}
        {vista && vista.faltantes.length > 0 && (
          <Aviso>La columna llave «{m.llaveFila}» ya no está en el Excel: las filas se identifican por su número mientras tanto.</Aviso>
        )}
      </div>
      <div className="min-h-0 flex-1">{vista && <TablaDatos vista={vista} />}</div>
    </div>
  )
}

function ContenidoRama({ id }: { id: string }) {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const cambiar = useProyecto((s) => s.cambiar)
  const r = p.ramas.find((x) => x.id === id)!
  const columnasMadre = tablas[r.madre]?.columnas ?? []
  const { vista, error } = useVistaNodo(p, tablas, { rama: id })
  return (
    <div className="flex h-full flex-col">
      <Encabezado
        titulo={r.nombre}
        detalle={
          <>
            Rama: elige qué columnas lleva (eje Y). Las filas se eligen en sus sub-ramas.
            {vista && ` · ${fmt(vista.tabla.filas.length)} filas · ${fmt(vista.tabla.columnas.length)} columnas`}
          </>
        }
      />
      <div className="space-y-2 px-4 empty:hidden [&:not(:empty)]:py-2">
        {error && <Aviso tono="error">{error}</Aviso>}
        {vista && <Faltantes columnas={vista.faltantes} />}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-72 shrink-0 border-r border-separator">
          <SelectorColumnas
            columnas={r.columnas}
            disponibles={columnasMadre}
            onCambiar={(columnas, etiqueta) => cambiar((x) => ({ ...x, ramas: x.ramas.map((y) => (y.id === id ? { ...y, columnas } : y)) }), `${etiqueta} en «${r.nombre}»`)}
          />
        </div>
        <div className="min-w-0 flex-1">{vista && <TablaDatos vista={vista} vacio="La rama no tiene columnas todavía: márcalas a la izquierda." />}</div>
      </div>
    </div>
  )
}

function ContenidoSubrama({ id }: { id: string }) {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const cambiar = useProyecto((s) => s.cambiar)
  const s = p.subramas.find((x) => x.id === id)!
  const rama = p.ramas.find((x) => x.id === s.rama)
  const base = useVistaNodo(p, tablas, { rama: s.rama })
  const { vista, error } = useVistaNodo(p, tablas, { subrama: id })
  const vacias = useMemo(() => (vista ? vaciasPorColumna(vista) : undefined), [vista])
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set())
  const [menu, setMenu] = useState<{ columna: string; ancla: DOMRect } | null>(null)
  // otra vista (filtro, ocultar, deshacer): la selección por índice ya no vale
  useEffect(() => setMarcadas(new Set()), [vista])

  const cambiarSub = (fn: (s: Subrama) => Subrama, etiqueta: string) =>
    cambiar((x) => ({ ...x, subramas: x.subramas.map((y) => (y.id === id ? fn(y) : y)) }), `${etiqueta} en «${s.nombre}»`)

  // los valores del menú: las filas que dejan pasar los demás filtros (como en Excel)
  const opciones = useMemo(() => {
    if (!menu || !base.vista) return []
    const { [menu.columna]: _esta, ...otros } = s.filtros
    return valoresDistintos(aplicarSubrama(base.vista, { ...s, filtros: otros }), menu.columna)
  }, [menu, base.vista, s])

  const filtros = Object.entries(s.filtros).filter(([, f]) => f.valores.length > 0 || f.vacias)
  const total = base.vista?.tabla.filas.length ?? 0
  const ocultar = () => {
    if (!vista || !marcadas.size) return
    const llaves = [...new Set([...marcadas].map((i) => vista.llaves[i]))]
    cambiarSub((x) => ({ ...x, filasOcultas: [...new Set([...x.filasOcultas, ...llaves])] }), `Ocultar ${llaves.length === 1 ? '1 fila' : `${llaves.length} filas`}`)
  }
  const aplicarFiltro = (columna: string, f: FiltroColumna | null) => {
    setMenu(null)
    cambiarSub((x) => {
      const { [columna]: _quitado, ...resto } = x.filtros
      return { ...x, filtros: f ? { ...resto, [columna]: f } : resto }
    }, f ? `Filtrar «${columna}»` : `Quitar filtro de «${columna}»`)
  }

  return (
    <div className="flex h-full flex-col">
      <Encabezado
        titulo={s.nombre}
        detalle={<>Sub-rama de «{rama?.nombre}»: elige qué filas (eje X) con los filtros de cada encabezado. Las columnas se eligen en la rama.</>}
      >
        {vista && (
          <span className="num text-label font-semibold" role="status">
            {fmt(vista.tabla.filas.length)} de {fmt(total)} filas
          </span>
        )}
      </Encabezado>
      <div className="flex flex-wrap items-center gap-2 border-b border-separator px-4 py-2 text-caption">
        {filtros.length ? (
          <>
            <span className="text-ink-secondary">Filtros:</span>
            {filtros.map(([c, f]) => (
              <button
                key={c}
                onClick={(e) => setMenu({ columna: c, ancla: e.currentTarget.getBoundingClientRect() })}
                className="pressable inline-flex max-w-[16rem] items-center gap-1 rounded-pill border border-separator bg-panel px-2 py-0.5 hover:bg-hover"
                title={[...f.valores, ...(f.vacias ? ['(vacías)'] : [])].join(', ')}
              >
                <span className="truncate font-medium">{c}</span>
                <span className="text-ink-secondary">({f.valores.length + (f.vacias ? 1 : 0)})</span>
              </button>
            ))}
            <button onClick={() => cambiarSub((x) => ({ ...x, filtros: {} }), 'Quitar filtros')} className={`${BOTON_SECUNDARIO} py-0.5`}>
              Quitar filtros
            </button>
          </>
        ) : (
          <span className="text-ink-secondary">Sin filtros: usa el botón de cada encabezado.</span>
        )}
        <span className="ml-auto flex items-center gap-2">
          {s.filasOcultas.length > 0 && (
            <button onClick={() => cambiarSub((x) => ({ ...x, filasOcultas: [] }), 'Mostrar filas ocultas')} className={`${BOTON_SECUNDARIO} py-0.5`}>
              Mostrar ocultas ({fmt(s.filasOcultas.length)})
            </button>
          )}
          {marcadas.size > 0 && <span className="text-ink-secondary">{fmt(marcadas.size)} seleccionadas</span>}
          <button onClick={ocultar} disabled={!marcadas.size} className={`${BOTON_PRIMARIO} py-0.5`} title="Selecciona filas con su casilla (Shift + clic para un rango)">
            Ocultar filas
          </button>
        </span>
      </div>
      <div className="space-y-2 px-4 empty:hidden [&:not(:empty)]:py-2">
        {(error || base.error) && <Aviso tono="error">{error ?? base.error}</Aviso>}
        {vista && <Faltantes columnas={vista.faltantes} />}
      </div>
      <div className="min-h-0 flex-1">
        {vista && (
          <TablaDatos
            vista={vista}
            vacias={vacias}
            seleccion={{ marcadas, onCambiar: setMarcadas }}
            encabezado={(c) => (
              <BotonFiltro columna={c} activo={!!s.filtros[c] && (s.filtros[c].valores.length > 0 || s.filtros[c].vacias)} onAbrir={(ancla) => setMenu({ columna: c, ancla })} />
            )}
            vacio="La rama de esta sub-rama no tiene columnas: elígelas en la rama."
          />
        )}
      </div>
      {menu && (
        <MenuFiltro
          key={menu.columna}
          columna={menu.columna}
          opciones={opciones}
          filtro={s.filtros[menu.columna]}
          ancla={menu.ancla}
          onAplicar={(f) => aplicarFiltro(menu.columna, f)}
          onCerrar={() => setMenu(null)}
        />
      )}
    </div>
  )
}

export function VentanaDatos() {
  const abierta = useApp((s) => s.datos)
  const nodo = useApp((s) => s.nodoDatos)
  const set = useApp((s) => s.set)
  const hayExcel = useApp((s) => (s.clasificados?.excels.length ?? 0) > 0)
  const carpeta = useProyecto((s) => s.carpeta)
  const p = useProyecto((s) => s.h.presente)
  const pasado = useProyecto((s) => s.h.pasado)
  const futuro = useProyecto((s) => s.h.futuro)
  const deshacer = useProyecto((s) => s.deshacer)
  const rehacer = useProyecto((s) => s.rehacer)
  // con el asistente de liga abierto se ve el visor (su vista previa pinta el 3D y la planta)
  const asistente = useApp((s) => !!s.asistente)
  if (!abierta || !carpeta || asistente) return null
  const n = nodoValido(p, nodo)
  const elegir = (x: NodoDatos | null) => set({ nodoDatos: x })
  const atras = pasado[pasado.length - 1]?.etiqueta
  const adelante = futuro[0]?.etiqueta

  return (
    <div className="fixed inset-0 z-40 bg-black/60 p-2 sm:p-6" onClick={(e) => e.target === e.currentTarget && set({ datos: false })}>
      <div role="dialog" aria-modal aria-label="Datos" className="sheet-in mx-auto flex h-full max-w-[100rem] flex-col overflow-hidden rounded-panel bg-canvas shadow-sheet">
        <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-separator bg-panel px-gutter py-2">
          <h2 className="text-headline">Datos</h2>
          <span className="truncate text-caption text-ink-secondary">{carpeta.nombre}</span>
          <IndicadorGuardado />
          <div className="ml-auto flex items-center gap-1">
            <button onClick={deshacer} disabled={!atras} className={`${BOTON_SECUNDARIO} bg-transparent`} title={atras ? `Deshacer: ${atras} (Ctrl+Z)` : 'Nada que deshacer'}>
              <span className="inline-flex items-center gap-1">
                <Icon name="reset" size={14} /> Deshacer
              </span>
            </button>
            <button onClick={rehacer} disabled={!adelante} className={`${BOTON_SECUNDARIO} bg-transparent`} title={adelante ? `Rehacer: ${adelante} (Ctrl+Y)` : 'Nada que rehacer'}>
              Rehacer
            </button>
            <button onClick={() => set({ datos: false })} className="pressable ml-2 rounded-control p-1.5 hover:bg-hover" aria-label="Cerrar datos (Escape)" title="Cerrar (Escape)">
              <Icon name="close" />
            </button>
          </div>
        </header>
        {/* la franja de la barra superior queda tapada por esta ventana: aquí también */}
        <AvisoCambioExterno />
        <AvisoLigas />
        <div className="flex min-h-0 flex-1">
          <aside className="w-72 shrink-0 border-r border-separator bg-panel">
            <Arbol nodo={n} onElegir={elegir} />
          </aside>
          <main className="min-w-0 flex-1 bg-panel">
            {!n ? (
              <div className="grid h-full place-items-center p-8">
                <div className="max-w-md text-center">
                  <h3 className="text-headline">Todavía no hay tabla madre</h3>
                  <p className="mt-2 text-body text-ink-secondary">
                    La madre es una hoja de un Excel de la carpeta. Sobre ella armas ramas (qué columnas) y sub-ramas (qué filas).
                  </p>
                  <button onClick={() => set({ nuevaMadre: true })} disabled={!hayExcel} className={`${BOTON_PRIMARIO} mt-4`}>
                    Elegir tabla madre…
                  </button>
                  {!hayExcel && <p className="mt-2 text-caption text-status-over">La carpeta no tiene archivos .xlsx.</p>}
                </div>
              </div>
            ) : n.tipo === 'madre' ? (
              <ContenidoMadre key={n.id} id={n.id} />
            ) : n.tipo === 'rama' ? (
              <ContenidoRama key={n.id} id={n.id} />
            ) : (
              <ContenidoSubrama key={n.id} id={n.id} />
            )}
          </main>
        </div>
      </div>
    </div>
  )
}

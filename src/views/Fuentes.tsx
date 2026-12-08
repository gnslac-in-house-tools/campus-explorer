// Panel «Carpeta»: qué carpeta está abierta, qué archivos se usan de ella, el estado del guardado del archivo de
// proyecto y «Cambiar carpeta». También el indicador de guardado y el aviso de cambio externo de la barra superior.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../state/store.ts'
import { useProyecto } from '../state/proyecto.ts'
import { ARCHIVO_PROYECTO, clasificar, type Carpeta } from '../io/carpeta.ts'
import { abrirCarpeta, carpetaDeArchivos, hayAccesoCarpeta } from '../io/carpetaNavegador.ts'
import { ARCHIVO_USER_TEXT, exportarUserText } from '../io/exportarUserText.ts'
import { fmt } from '../engine/format.ts'
import { nombreArchivoMadre } from '../engine/datos/proyecto.ts'
import { ENTRADAS } from '../io/entradas.ts'
import { Icon } from './controls.tsx'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, Dialogo } from './Dialogo.tsx'

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Abrir carpeta (con escritura, Chrome y Edge) o, donde no se puede, elegirla de solo lectura. */
/** `ruta`: lo escrito en la bienvenida; se copia antes de abrir el diálogo para pegarlo con Ctrl+V. */
export function BotonesCarpeta({ texto, primario = true, ruta }: { texto?: string; primario?: boolean; ruta?: string }) {
  const usar = useApp((s) => s.usarCarpeta)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // webkitdirectory no está en los tipos de React
    ref.current?.setAttribute('webkitdirectory', '')
  }, [])
  const clase = primario ? BOTON_PRIMARIO : BOTON_SECUNDARIO
  const conCarpeta = async (dar: () => Promise<Carpeta>) => {
    try {
      await usar(await dar())
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // canceló el diálogo
      useApp.getState().set({ errorCarpeta: mensaje(e) })
    }
  }
  if (hayAccesoCarpeta) {
    return (
      <button
        onClick={() =>
          void conCarpeta(async () => {
            if (ruta?.trim()) await navigator.clipboard?.writeText(ruta.trim().replace(/^"+|"+$/g, '')).catch(() => undefined)
            return abrirCarpeta()
          })
        }
        className={clase}
      >
        {texto ?? 'Abrir carpeta'}
      </button>
    )
  }
  return (
    <>
      <button onClick={() => ref.current?.click()} className={clase}>
        {texto ? `${texto} (solo lectura)` : 'Elegir carpeta (solo lectura)'}
      </button>
      <input
        ref={ref}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files
          if (files?.length) void conCarpeta(async () => carpetaDeArchivos(files))
          e.target.value = ''
        }}
      />
    </>
  )
}

const ESTADOS = {
  ok: { texto: 'Guardado', icono: 'check' },
  guardando: { texto: 'Guardando…', icono: 'upload' },
  'solo-lectura': { texto: 'Solo lectura', icono: 'alert' },
  error: { texto: 'Error al guardar', icono: 'alert' },
  'cambio-externo': { texto: 'Sin guardar: cambio externo', icono: 'alert' },
} as const

/** Estado del guardado del archivo de proyecto, para la barra superior. */
/** compacto: solo el ícono (en la barra superior), con el estado en el title y para lectores de pantalla. */
export function IndicadorGuardado({ compacto = false }: { compacto?: boolean }) {
  const carpeta = useProyecto((s) => s.carpeta)
  const guardado = useProyecto((s) => s.guardado)
  const error = useProyecto((s) => s.errorGuardado)
  if (!carpeta) return null
  const e = ESTADOS[guardado]
  const malo = guardado === 'error' || guardado === 'cambio-externo'
  const title =
    guardado === 'error'
      ? (error ?? undefined)
      : guardado === 'solo-lectura'
        ? (error ?? 'La carpeta es de solo lectura: los cambios se quedan en esta pestaña y no se guardan')
        : `Archivo de proyecto: ${ARCHIVO_PROYECTO}`
  return (
    // compacto: un ícono de ancho fijo, así «Guardado» ↔ «Guardando…» no mueve la barra
    <span
      role="status"
      title={compacto ? `${e.texto}${title ? ` · ${title}` : ''}` : title}
      className={`inline-flex items-center gap-1 whitespace-nowrap text-caption ${compacto ? 'w-[14px] justify-center' : 'px-1'} ${malo ? 'text-status-over' : guardado === 'solo-lectura' ? 'text-earth' : 'text-ink-tertiary'}`}
    >
      <Icon name={e.icono} size={13} />
      <span className={compacto ? 'sr-only' : ''}>{e.texto}</span>
    </span>
  )
}

/** Otra persona guardó el proyecto mientras estaba abierto: no se sobrescribe; se elige qué hacer. */
export function AvisoCambioExterno() {
  const guardado = useProyecto((s) => s.guardado)
  const copia = useProyecto((s) => s.ultimaCopia)
  const recargar = useProyecto((s) => s.recargarExterno)
  const comoCopia = useProyecto((s) => s.guardarComoCopia)
  if (guardado === 'cambio-externo') {
    return (
      <div role="alert" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 bg-earth-soft px-gutter py-2 text-label">
        <Icon name="alert" />
        <span className="min-w-0 flex-1">
          Otra persona guardó el archivo de proyecto mientras lo tenías abierto. Tus cambios no se guardaron para no pisar los suyos.
        </span>
        <button onClick={() => void recargar()} className={BOTON_SECUNDARIO}>
          Recargar su versión
        </button>
        <button onClick={() => void comoCopia()} className={BOTON_PRIMARIO}>
          Guardar la mía como copia
        </button>
      </div>
    )
  }
  if (!copia) return null
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-3 bg-panel-sunken px-gutter py-2 text-label">
      <Icon name="check" />
      <span className="min-w-0 flex-1">Tu versión quedó en la carpeta como «{copia}». Ya tienes abierta la versión del equipo.</span>
      <button onClick={() => useProyecto.setState({ ultimaCopia: null })} className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cerrar aviso">
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}

function descargar(bytes: ArrayBuffer, nombre: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Fila({ titulo, estado, children }: { titulo: string; estado: 'ok' | 'no' | 'error' | 'cargando'; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <span
        className={`mt-[2px] grid h-[22px] w-[22px] shrink-0 place-items-center rounded-pill ${
          estado === 'ok' ? 'bg-status-within-soft text-status-within' : estado === 'error' ? 'bg-earth-soft text-status-over' : 'bg-fill text-ink-secondary'
        }`}
        aria-hidden
      >
        <Icon name={estado === 'ok' ? 'check' : estado === 'error' ? 'alert' : estado === 'cargando' ? 'upload' : 'close'} size={13} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-label font-semibold">{titulo}</div>
        <div className="break-words text-caption text-ink-secondary">{children}</div>
      </div>
    </li>
  )
}

export function PanelCarpeta() {
  const abierta = useApp((s) => s.panelCarpeta)
  const set = useApp((s) => s.set)
  const partes = useApp((s) => s.partes)
  const data = useApp((s) => s.data)
  const carga = useApp((s) => s.carga)
  const cl = useApp((s) => s.clasificados)
  const errorCarpeta = useApp((s) => s.errorCarpeta)
  const carpeta = useProyecto((s) => s.carpeta)
  const proyecto = useProyecto((s) => s.h.presente)
  const erroresTablas = useProyecto((s) => s.erroresTablas)
  const errorGuardado = useProyecto((s) => s.errorGuardado)
  const guardado = useProyecto((s) => s.guardado)
  const revision = useProyecto((s) => s.revisionArchivo)
  const entradas = useApp((s) => s.entradas)
  const rutas = useApp((s) => s.rutas)
  const [exportado, setExportado] = useState<string | null>(null)
  if (!abierta || !carpeta) return null

  const exportar = async () => {
    if (!partes.modelo) return
    const n = fmt(partes.modelo.spaces.length)
    try {
      const bytes = exportarUserText(partes.modelo.spaces)
      let porque = ''
      if (carpeta.escribible) {
        try {
          await carpeta.escribir(ARCHIVO_USER_TEXT, bytes)
          setExportado(`Se guardó «${ARCHIVO_USER_TEXT}» en la carpeta (${n} objetos).`)
          // ya está en la carpeta: se puede elegir como madre
          set({ clasificados: clasificar((await carpeta.listar()).map((a) => a.nombre)) })
          return
        } catch (e) {
          // la carpeta no deja escribir este archivo: se descarga, y se dice por qué
          porque = ` No se pudo escribir en la carpeta (${mensaje(e)}), así que se descargó.`
        }
      }
      descargar(bytes, ARCHIVO_USER_TEXT)
      setExportado(`Se descargó «${ARCHIVO_USER_TEXT}» (${n} objetos).${porque}`)
    } catch (e) {
      setExportado(`No se pudo exportar el User Text: ${mensaje(e)}`)
    }
  }

  const usados = new Set(proyecto.madres.map((m) => m.archivo))
  const otrosExcel = (cl?.excels ?? []).filter((x) => !usados.has(x))

  return (
    <Dialogo
      titulo="Carpeta"
      onCerrar={() => set({ panelCarpeta: false })}
      ancho="40rem"
      z="z-40"
      pie={
        <>
          {partes.modelo && (
            <button onClick={() => void exportar()} className={BOTON_SECUNDARIO} title="Una fila por objeto del .3dm con todo su User Text">
              Exportar User Text a Excel
            </button>
          )}
          <button onClick={() => set({ panelCarpeta: false, panelEntradas: true })} className={BOTON_SECUNDARIO}>
            Archivos de entrada…
          </button>
          <BotonesCarpeta texto="Cambiar carpeta" />
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <div className="text-headline">{carpeta.nombre || 'Carpeta sin nombre'}</div>
          <p className="text-caption text-ink-secondary">
            {carpeta.escribible
              ? 'Con escritura: los cambios a las tablas y los parámetros se guardan en el archivo de proyecto de esta carpeta.'
              : 'Solo lectura: puedes revisar todo, pero los cambios se quedan en esta pestaña y no se guardan. Para guardar, abre la carpeta en Chrome o Edge.'}{' '}
            Los archivos no salen de esta computadora.
          </p>
        </div>
        {errorCarpeta && <p className="rounded-control bg-earth-soft px-3 py-2 text-caption text-status-over">{errorCarpeta}</p>}
        <ul className="divide-y divide-separator">
          <Fila
            titulo="Modelo (.3dm)"
            estado={carga?.estado === 'ok' ? 'ok' : carga?.estado === 'error' ? 'error' : carga?.estado === 'cargando' ? 'cargando' : 'no'}
          >
            {carga?.estado === 'ok' && partes.modelo
              ? `${partes.modelo.nombre}: ${fmt(partes.modelo.spaces.length)} espacios con ID`
              : (carga?.mensaje ?? 'Sin modelo')}
          </Fila>
          {ENTRADAS.filter((d) => d.rol !== 'modelo').map((d) => {
            const e = entradas[d.rol]
            return (
              <Fila key={d.rol} titulo={d.titulo} estado={e.estado === 'ok' ? 'ok' : e.estado === 'error' ? 'error' : 'no'}>
                {e.estado === 'ok'
                  ? `${e.archivo.nombre} · casillero`
                  : e.estado === 'error'
                    ? e.mensaje
                    : rutas[d.rol]
                      ? 'Sin conectar: ábrelo en «Archivos de entrada…»'
                      : 'Sin ruta (opcional)'}
              </Fila>
            )
          })}
          <Fila titulo="Bases de edificios (.dwg / .dxf)" estado={partes.bases ? 'ok' : 'no'}>
            {partes.bases ? `${partes.bases.nombre}: ${fmt(data?.outlines.length ?? 0)} contornos` : 'Ninguna en la carpeta (opcional)'}
          </Fila>
          <Fila titulo="plantas.json" estado={partes.plantas ? 'ok' : 'no'}>
            {partes.plantas ? `${fmt(partes.plantas.planos?.length ?? 0)} plantas` : 'No está (opcional): el visor dibuja solo las huellas'}
          </Fila>
          <Fila titulo="contexto.json" estado={partes.contexto ? 'ok' : 'no'}>
            {partes.contexto ? 'Plano de conjunto' : 'No está (opcional)'}
          </Fila>
          {proyecto.madres.map((m) => (
            <Fila key={m.id} titulo={`Tabla madre: ${nombreArchivoMadre(m.archivo)}`} estado={erroresTablas[m.id] ? 'error' : 'ok'}>
              Hoja «{m.hoja}», encabezados en la fila {m.filaEncabezados}
              {m.llaveFila ? `, llave «${m.llaveFila}»` : ', sin columna llave'}
              {erroresTablas[m.id] && <span className="block text-status-over">{erroresTablas[m.id]}</span>}
            </Fila>
          ))}
          {otrosExcel.length > 0 && (
            <Fila titulo="Otros Excel en la carpeta" estado="no">
              {otrosExcel.join(', ')}
            </Fila>
          )}
          <Fila titulo={ARCHIVO_PROYECTO} estado={guardado === 'error' || guardado === 'cambio-externo' ? 'error' : 'ok'}>
            {revision > 0 ? `Revisión ${revision}` : 'Se crea con el primer cambio'} · <IndicadorGuardado />
            {guardado === 'error' && errorGuardado && <span className="block text-status-over">{errorGuardado}</span>}
          </Fila>
        </ul>
        {data && data.avisos.length > 0 && (
          <div className="rounded-control bg-panel-sunken px-3 py-2 text-caption">
            <b className="font-semibold">Avisos del modelo</b>
            <ul className="mt-1 list-disc pl-4 text-ink-secondary">
              {data.avisos.slice(0, 6).map((a) => (
                <li key={a}>{a}</li>
              ))}
              {data.avisos.length > 6 && <li>y {fmt(data.avisos.length - 6)} más</li>}
            </ul>
          </div>
        )}
        {exportado && <p className="text-caption text-ink-secondary">{exportado}</p>}
      </div>
    </Dialogo>
  )
}

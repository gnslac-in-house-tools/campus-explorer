// Fuentes de datos: las tres entradas (modelo .3dm, bases .dwg/.dxf, colaboradores .xlsx), su estado y cómo
// reemplazarlas. También acepta arrastrar archivos sobre toda la app.
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../state/store.ts'
import { ACEPTA, ENTRADA, type Fuente } from '../io/load.ts'
import { SHAREPOINT } from '../io/embebido.ts'
import { hayAlmacen } from '../state/guardado.ts'
import { usePrepared } from '../state/derived.ts'
import { fmt } from '../engine/format.ts'
import { Icon } from './controls.tsx'

const INFO: Record<Fuente, { t: string; d: string }> = {
  modelo: { t: 'Modelo 3D (.3dm)', d: 'Un objeto por espacio, con su User Text (ID, Nombre, Categoría, asientos, Vicerrectoría…). El área sale de su cara inferior.' },
  bases: { t: 'Bases de edificios (.dwg / .dxf)', d: 'Polilíneas cerradas en las coordenadas del modelo. Cada una crece hasta el tope más alto de los espacios que contiene.' },
  colaboradores: { t: 'Colaboradores (.xlsx)', d: 'Base anonimizada, pestaña «Colaboradores», ya cruzada a espacios por GUID. Solo lectura.' },
}

export function Fuentes() {
  const abierta = useApp((s) => s.fuentes)
  const set = useApp((s) => s.set)
  const cargas = useApp((s) => s.cargas)
  const data = useApp((s) => s.data)
  const pr = usePrepared()
  if (!abierta) return null
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/30 p-4" onClick={() => set({ fuentes: false })}>
      <div role="dialog" aria-modal aria-labelledby="h-fuentes" className="panel max-h-[92svh] w-[min(40rem,100%)] overflow-y-auto shadow-sheet" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-separator px-panel-pad py-3">
          <h2 id="h-fuentes" className="text-headline">
            Fuentes de datos
          </h2>
          <button onClick={() => set({ fuentes: false })} className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </header>
        <div className="space-y-3 px-panel-pad py-4">
          {(['modelo', 'bases', 'colaboradores'] as const).map((f) => (
            <Entrada key={f} f={f} estado={cargas[f]?.estado} nombre={cargas[f]?.nombre} mensaje={cargas[f]?.mensaje} />
          ))}
          <Guardado />
          {data && pr && (
            <div className="rounded-control bg-panel-sunken px-3 py-2 text-caption">
              <b className="font-semibold">Resumen:</b> {fmt(data.spaces.length)} espacios · {fmt(data.outlines.length)} bases ({pr.buildings.filter((b) => b.outline && b.espacios).length} con
              espacios) · {fmt(data.people.length)} personas en la base ({fmt(pr.ligas.guid)} ligadas por GUID, {fmt(pr.ligas.id)} por ID)
              {data.avisos.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-ink-secondary">
                  {data.avisos.slice(0, 6).map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** De dónde salen los datos al abrir y qué se guarda al recargar. */
function Guardado() {
  const propios = useApp((s) => s.propios)
  const restablecer = useApp((s) => s.restablecerArchivos)
  const origen = SHAREPOINT ? (
    <>los datos publicados dentro de este archivo HTML</>
  ) : (
    <>
      <code>_entrada/{ENTRADA.modelo}</code>, <code>_entrada/{ENTRADA.bases}</code> y <code>_entrada/{ENTRADA.colaboradores}</code>
    </>
  )
  return (
    <div className="space-y-2 text-caption text-ink-secondary">
      <p>
        Al abrir, la app carga {origen}. También puedes arrastrar archivos sobre la ventana.
      </p>
      {hayAlmacen ? (
        <p>
          Lo que cargues aquí, los filtros, la vista y los parámetros de la calculadora se guardan <b className="font-semibold text-ink">en este navegador</b> y siguen
          igual al recargar. Nadie más los ve.
        </p>
      ) : (
        <p className="rounded-control bg-panel-sunken px-3 py-2 text-ink">
          <b className="font-semibold">La vista previa de SharePoint no deja guardar nada.</b> Abre el HTML en un iframe aislado, sin almacenamiento ni descargas: al
          recargar vuelve a los datos publicados y a los valores por defecto. Para que un archivo quede para todos, hay que publicar una versión nueva del HTML.
        </p>
      )}
      {propios.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Usando archivos propios en: <b className="font-semibold text-ink">{propios.map((f) => INFO[f].t.split(' (')[0]).join(', ')}</b>.
          </span>
          <button onClick={() => void restablecer()} className="pressable rounded-control bg-fill px-3 py-1 text-label font-medium text-ink hover:bg-hover">
            Volver a los de origen
          </button>
        </div>
      )}
    </div>
  )
}

function Entrada({ f, estado, nombre, mensaje }: { f: Fuente; estado?: string; nombre?: string; mensaje?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const cargar = useApp((s) => s.cargarArchivo)
  return (
    <div className="flex flex-wrap items-start gap-3 rounded-control border border-separator p-3 sm:flex-nowrap">
      <span
        className={`mt-[2px] grid h-[24px] w-[24px] shrink-0 place-items-center rounded-pill ${estado === 'ok' ? 'bg-status-within-soft text-status-within' : estado === 'error' ? 'bg-earth-soft text-status-over' : 'bg-fill text-ink-secondary'}`}
        aria-hidden
      >
        <Icon name={estado === 'ok' ? 'check' : estado === 'error' ? 'alert' : 'upload'} size={14} />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <div className="text-label font-semibold">{INFO[f].t}</div>
        <div className="text-caption text-ink-secondary">{INFO[f].d}</div>
        <div className="mt-1 text-caption">
          {estado === 'cargando' && <span className="text-ink-secondary">Leyendo {nombre}…</span>}
          {estado === 'ok' && <span>{nombre}</span>}
          {estado === 'error' && (
            <span className="text-status-over">
              {nombre}: {mensaje}
            </span>
          )}
          {!estado && <span className="text-ink-secondary">Sin cargar</span>}
        </div>
      </div>
      <button onClick={() => ref.current?.click()} className="pressable shrink-0 rounded-control bg-fill px-3 py-1.5 text-label font-medium hover:bg-hover">
        Reemplazar…
      </button>
      <input
        ref={ref}
        type="file"
        accept={ACEPTA[f]}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void cargar(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}

/** Soltar archivos sobre la app: cada uno va a su entrada según la extensión (el .3dm primero). */
export function SoltarArchivos() {
  const [encima, setEncima] = useState(false)
  const cargar = useApp((s) => s.cargarArchivo)
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      setEncima(true)
    }
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setEncima(false)
    }
    const drop = async (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return
      e.preventDefault()
      setEncima(false)
      const files = [...e.dataTransfer.files].sort((a, b) => Number(!/\.3dm$/i.test(a.name)) - Number(!/\.3dm$/i.test(b.name)))
      for (const f of files) await cargar(f)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [cargar])
  if (!encima) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/25">
      <div className="panel px-6 py-4 text-headline shadow-sheet">Suelta el .3dm, el .dwg/.dxf o el .xlsx</div>
    </div>
  )
}

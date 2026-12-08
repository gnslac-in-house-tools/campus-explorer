// El marco del asistente de liga, igual para la liga por ID y la de conteo: encabezado con los pasos, cuerpo, pie con
// Cancelar / Atrás / Siguiente / Aprobar, «¿Descartar?» si ya se eligió algo, Escape y Ctrl+Z (regresa un paso). Y
// «Quién aprueba» (el autor se recuerda en este navegador).
import { useEffect, useState, type ReactNode } from 'react'
import { useApp } from '../../state/store.ts'
import type { Liga } from '../../engine/datos/proyecto.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { useEncuadre } from '../scene/Viewport3D.tsx'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, Confirmar, useEscape } from '../Dialogo.tsx'
import { atajoHistorial, enCampoTexto } from '../atajos.ts'
import { Icon } from '../controls.tsx'
import { CAMPO } from './TablaNormalizacion.tsx'

export const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

export type TipoLiga = Liga['tipo']

/** Lo común a los dos tipos de liga: la sub-rama, su vista, la liga que se revisa y el cambio de tipo. */
export interface Base {
  subrama: string
  /** La liga que se revisa (de cualquier tipo); null = nueva. */
  revisada: Liga | null
  vista: Vista | null
  error: string | null
  onTipo: (t: TipoLiga) => void
}

/** Selecciona un espacio y lo encuadra en el visor. */
export function verEspacio(guid: string) {
  useApp.getState().set({ seleccion: guid })
  useEncuadre.getState().pedir({ tipo: 'espacio', key: guid })
}

const LLAVE_AUTOR = 'campus.autor'
function autorGuardado(): string {
  try {
    return localStorage.getItem(LLAVE_AUTOR) ?? ''
  } catch {
    return '' // sin almacenamiento: se pide cada vez
  }
}
export function guardarAutor(a: string) {
  try {
    localStorage.setItem(LLAVE_AUTOR, a)
  } catch {
    // sin almacenamiento: se pedirá otra vez
  }
}

/** El nombre de quien aprueba (el último que se usó en este navegador) y si se está editando. */
export function useAutor() {
  const [autor, setAutor] = useState(autorGuardado)
  const [editar, setEditar] = useState(() => !autorGuardado())
  return { autor, setAutor, editar, setEditar }
}

export function QuienAprueba({ a, onEnter }: { a: ReturnType<typeof useAutor>; onEnter: () => void }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-label font-semibold">Quién aprueba</h3>
      {a.editar ? (
        <>
          <input
            autoFocus
            value={a.autor}
            onChange={(e) => a.setAutor(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onEnter()}
            placeholder="Tu nombre"
            aria-label="Tu nombre"
            className={`${CAMPO} w-full max-w-xs py-1.5`}
          />
          <p className="text-caption text-ink-secondary">Queda en el archivo de proyecto con la fecha. Se recuerda en este navegador.</p>
        </>
      ) : (
        <p className="text-label">
          {a.autor}{' '}
          <button onClick={() => a.setEditar(true)} className="pressable rounded-control px-1.5 py-0.5 text-caption font-medium hover:bg-hover">
            Cambiar
          </button>
        </p>
      )}
    </section>
  )
}

export function Marco({
  titulo,
  pasos,
  paso,
  setPaso,
  tocado,
  puedeSeguir,
  textoSiguiente = 'Siguiente',
  aprobar,
  dialogo = false,
  children,
}: {
  titulo: string
  pasos: readonly string[]
  paso: number
  setPaso: (fn: (x: number) => number) => void
  /** Ya se eligió algo: Cancelar / Escape preguntan antes de descartarlo. */
  tocado: boolean
  puedeSeguir: boolean
  textoSiguiente?: string
  aprobar: { onClick: () => void; disabled: boolean; title?: string; texto: string }
  /** Hay un diálogo propio del paso abierto: Escape es de él. */
  dialogo?: boolean
  children: ReactNode
}) {
  const set = useApp((s) => s.set)
  const cerrar = () => set({ asistente: null, resaltado: null })
  const [descartando, setDescartando] = useState(false)
  const cancelar = () => (tocado ? setDescartando(true) : cerrar())
  // con la confirmación abierta, Escape es de ella
  useEscape(cancelar, !descartando && !dialogo)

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
  }, [setPaso])

  const ultimo = pasos.length
  return (
    <aside
      role="dialog"
      aria-label={titulo}
      className="fixed inset-y-0 right-0 z-50 flex w-[min(40rem,100%)] flex-col border-l border-separator bg-panel shadow-sheet"
    >
      <header className="shrink-0 border-b border-separator px-panel-pad py-3">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-headline">{titulo}</h2>
          <button onClick={cancelar} className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cancelar (Escape)" title="Cancelar (Escape): no cambia nada">
            <Icon name="close" />
          </button>
        </div>
        <ol className="mt-2 flex flex-wrap gap-1 text-caption" aria-label="Pasos">
          {pasos.map((t, i) => {
            const n = i + 1
            const actual = n === paso
            return (
              <li key={t}>
                <button
                  onClick={() => n < paso && setPaso(() => n)}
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

      <div className="min-h-0 flex-1 overflow-y-auto px-panel-pad py-4">{children}</div>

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
        {paso < ultimo ? (
          <button onClick={() => setPaso((x) => x + 1)} disabled={!puedeSeguir} className={BOTON_PRIMARIO}>
            {textoSiguiente}
          </button>
        ) : (
          <button onClick={aprobar.onClick} disabled={aprobar.disabled} className={BOTON_PRIMARIO} title={aprobar.title}>
            {aprobar.texto}
          </button>
        )}
      </footer>
      {descartando && (
        <Confirmar
          titulo="¿Descartar la liga?"
          texto={<p>Se pierde lo que elegiste en el asistente. El proyecto no cambia.</p>}
          confirmar="Descartar"
          onSi={cerrar}
          onNo={() => setDescartando(false)}
        />
      )}
    </aside>
  )
}

/** «Reemplaza la aprobación de …» al revisar una liga aprobada. */
export function Reemplaza({ revisada }: { revisada: Liga | null }) {
  if (!revisada?.aprobada) return null
  return (
    <p className="text-caption text-ink-secondary">
      Reemplaza la aprobación de {revisada.aprobada.autor || 'alguien'} ({new Date(revisada.aprobada.fecha).toLocaleString('es-MX')}).
    </p>
  )
}

/** El aviso de que falta el modelo y la nota de que aprobar se puede deshacer. */
export function AvisoSinModelo({ huellaModelo }: { huellaModelo: string | null }) {
  return (
    <>
      {!huellaModelo && (
        <p role="alert" className="text-caption text-status-over">
          Falta leer el modelo: sin él no se puede saber después si la liga quedó desactualizada.
        </p>
      )}
      <p className="text-caption text-ink-secondary">Al aprobar, el tablero usa estos valores. Se puede deshacer con Ctrl+Z al cerrar el asistente.</p>
    </>
  )
}

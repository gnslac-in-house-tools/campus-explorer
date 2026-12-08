// Diálogos de la página (nunca window.confirm/alert: bloquean la página y la automatización) y Escape por capas:
// el diálogo o menú abierto más reciente se cierra primero, antes que la ventana de datos o la calculadora.
import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './controls.tsx'

/** Escape cierra esto antes que lo de abajo: escucha en captura y detiene el evento. */
export function useEscape(fn: () => void, activo = true) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!activo) return
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      e.stopPropagation()
      ref.current()
    }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [activo])
}

export function Dialogo({
  titulo,
  onCerrar,
  children,
  pie,
  ancho = '32rem',
  z = 'z-50',
}: {
  titulo: string
  onCerrar?: () => void
  children: ReactNode
  pie?: ReactNode
  ancho?: string
  z?: string
}) {
  useEscape(() => onCerrar?.(), !!onCerrar)
  return (
    <div className={`fixed inset-0 ${z} grid place-items-center bg-black/60 p-4`} onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal
        aria-label={titulo}
        className="panel flex max-h-[92svh] flex-col overflow-hidden shadow-sheet"
        style={{ width: `min(${ancho}, 100%)` }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-separator px-panel-pad py-3">
          <h2 className="text-headline">{titulo}</h2>
          {onCerrar && (
            <button onClick={onCerrar} className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cerrar">
              <Icon name="close" />
            </button>
          )}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-panel-pad py-4">{children}</div>
        {pie && <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-separator px-panel-pad py-3">{pie}</footer>}
      </div>
    </div>
  )
}

export const BOTON = 'pressable rounded-control px-3 py-1.5 text-label font-medium disabled:opacity-40'
export const BOTON_PRIMARIO = `${BOTON} bg-ink text-on-ink`
export const BOTON_SECUNDARIO = `${BOTON} bg-fill hover:bg-hover`

/** Confirmación en la página, con el botón de confirmar en rojo si es para borrar. */
export function Confirmar({
  titulo,
  texto,
  confirmar,
  onSi,
  onNo,
}: {
  titulo: string
  texto: ReactNode
  confirmar: string
  onSi: () => void
  onNo: () => void
}) {
  return (
    <Dialogo
      titulo={titulo}
      onCerrar={onNo}
      ancho="26rem"
      z="z-[60]"
      pie={
        <>
          <button onClick={onNo} className={BOTON_SECUNDARIO}>
            Cancelar
          </button>
          <button autoFocus onClick={onSi} className={`${BOTON} bg-status-over text-on-ink`}>
            {confirmar}
          </button>
        </>
      }
    >
      <div className="text-body">{texto}</div>
    </Dialogo>
  )
}

// Atajos de teclado compartidos: deshacer / rehacer (Ctrl o Cmd) y cuándo se dejan al texto que se está escribiendo.

/** Campos donde Ctrl+Z es del texto, no del proyecto ni del asistente (las casillas no cuentan). */
export const CAMPO_TEXTO = 'input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select, [contenteditable]'

/** ¿El foco está en un campo de texto? */
export function enCampoTexto(): boolean {
  const el = document.activeElement
  return el instanceof HTMLElement && (el.matches(CAMPO_TEXTO) || el.isContentEditable)
}

/** Ctrl+Z (Cmd+Z en Mac) = deshacer; Ctrl+Y o Ctrl+Shift+Z = rehacer; lo demás, null. */
export function atajoHistorial(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): 'deshacer' | 'rehacer' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null
  const k = e.key.toLowerCase()
  if (k === 'z' && !e.shiftKey) return 'deshacer'
  if (k === 'y' || (k === 'z' && e.shiftKey)) return 'rehacer'
  return null
}

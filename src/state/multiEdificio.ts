// Selección de varios edificios con Shift (o Ctrl/⌘) + clic, en el 3D o en la planta de conjunto. Mientras la tecla
// está abajo, los edificios picados quedan «pendientes» (marcados, sin aislar todavía, para poder seguir picando
// otros); al soltarla se aíslan todos juntos y la vista los encuadra.
import { create } from 'zustand'
import { useApp } from './store.ts'

interface Multi {
  /** Shift, Ctrl o ⌘ abajo */
  tecla: boolean
  pendientes: string[]
  alternar: (edificio: string) => void
  aplicar: () => void
}

export const useMulti = create<Multi>((set, get) => ({
  tecla: false,
  pendientes: [],
  alternar(e) {
    const p = get().pendientes
    set({ tecla: true, pendientes: p.includes(e) ? p.filter((x) => x !== e) : [...p, e] })
  },
  aplicar() {
    const { pendientes } = get()
    set({ tecla: false, pendientes: [] })
    if (!pendientes.length) return
    // los picados se suman a los ya aislados (o se quitan si ya estaban)
    let ed = [...useApp.getState().filtros.edificio]
    for (const e of pendientes) ed = ed.includes(e) ? ed.filter((x) => x !== e) : [...ed, e]
    useApp.getState().aislar(ed)
  },
}))

const esTecla = (k: string) => k === 'Shift' || k === 'Control' || k === 'Meta'
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (esTecla(e.key) && !useMulti.getState().tecla) useMulti.setState({ tecla: true })
  })
  window.addEventListener('keyup', (e) => esTecla(e.key) && useMulti.getState().aplicar())
  window.addEventListener('blur', () => useMulti.getState().aplicar())
  // por si la tecla se soltó sin que llegara su keyup (otra ventana, un diálogo): el siguiente movimiento sin ella aplica
  window.addEventListener('pointermove', (e) => {
    const m = useMulti.getState()
    if (m.tecla && !e.shiftKey && !e.ctrlKey && !e.metaKey) m.aplicar()
  })
}

// Tema claro / oscuro (como gfit: data-theme en <html>; sin elección, el del sistema).
import { create } from 'zustand'
import { limpiarColores } from './colors.ts'

type Tema = 'light' | 'dark'
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
const actual = (): Tema => {
  const t = document.documentElement.dataset.theme
  if (t === 'light' || t === 'dark') return t
  return media?.matches ? 'dark' : 'light'
}

export const useTema = create<{ tema: Tema; alternar: () => void }>((set, get) => ({
  tema: actual(),
  alternar() {
    const t: Tema = get().tema === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = t
    try {
      localStorage.setItem('campus.theme', t)
    } catch {
      /* sin almacenamiento */
    }
    limpiarColores()
    set({ tema: t })
  },
}))

media?.addEventListener('change', () => {
  limpiarColores()
  useTema.setState({ tema: actual() })
})

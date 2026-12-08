// Pedido de encuadre para la planta 2D desde fuera de ella (el botón de encuadre de la barra del visor): un contador
// que la planta vigila. Aparte de Plan2D.tsx para que la barra no lo cargue.
import { create } from 'zustand'

export const useEncuadrePlanta = create<{ n: number; pedir: () => void }>((set) => ({
  n: 0,
  pedir: () => set((s) => ({ n: s.n + 1 })),
}))

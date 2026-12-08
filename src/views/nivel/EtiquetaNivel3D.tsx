// Etiqueta del 3D con la capa «Empleados» (color por «Personas»): el total de personas de cada nivel, flotando sobre su
// losa (centro de sus huellas, arriba del nivel). Va dentro del Canvas; no recibe el puntero.
import { useEffect, useMemo, useState } from 'react'
import { Html } from '@react-three/drei'
import { trisCentroid } from '../../engine/geometry.ts'
import { fmt } from '../../engine/format.ts'
import { resumenNiveles } from '../../engine/empleados.ts'
import type { Person, Space } from '../../engine/types.ts'
import { nombreEdificio } from '../colors.ts'
import { zDe } from '../scene/geometry3d.ts'

export function EtiquetaNivel3D({
  spaces,
  people,
  grupos,
  dibujado,
  sep,
}: {
  spaces: Space[]
  people: Person[]
  grupos?: Set<string>
  /** ¿El espacio se dibuja (no está oculto ni en otro edificio aislado)? */
  dibujado: (s: Space) => boolean
  sep: number
}) {
  const listo = useDespuesDelMontaje()
  const etiquetas = useMemo(() => {
    const resumen = resumenNiveles(spaces, people, grupos)
    // centro (ponderado por área) y tope de los espacios dibujados de cada nivel
    const pos = new Map<string, { x: number; y: number; a: number; z: number }>()
    for (const s of spaces) {
      if (!s.tris.length || !dibujado(s)) continue
      const [cx, cy] = trisCentroid(s.tris)
      const w = Math.max(s.area, 0.01)
      const e = pos.get(s.nivelClave) ?? { x: 0, y: 0, a: 0, z: -Infinity }
      e.x += cx * w
      e.y += cy * w
      e.a += w
      e.z = Math.max(e.z, zDe(s, sep) + s.h)
      pos.set(s.nivelClave, e)
    }
    return [...pos.entries()].flatMap(([clave, p]) => {
      const r = resumen.get(clave)
      return r && r.total > 0 ? [{ r, x: p.x / p.a, y: p.y / p.a, z: p.z + 0.5 }] : []
    })
  }, [spaces, people, grupos, dibujado, sep])

  if (!listo) return null
  return (
    <>
      {etiquetas.map(({ r, x, y, z }) => (
        <Html key={r.clave} position={[x, y, z]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div
            className="glass num whitespace-nowrap rounded-pill px-2 py-0.5 text-caption font-semibold"
            aria-label={`${nombreEdificio(r.edificio)} · ${r.nivel}: ${fmt(r.total)} personas en el nivel`}
          >
            {fmt(r.total)} <span className="font-normal text-ink-secondary">pers.</span>
          </div>
        </Html>
      ))}
    </>
  )
}

/**
 * false durante el primer cuadro. Cada <Html> de drei es su propia raíz de React (createRoot al montar, unmount al
 * desmontar o al cambiar su contenedor). React Three Fiber monta la escena de un Canvas nuevo de forma síncrona dentro
 * del commit de react-dom: si las etiquetas ya están ahí, StrictMode (y el cambio de contenedor cuando se conectan los
 * eventos) desmonta esas raíces en pleno commit, y React avisa «Attempted to synchronously unmount a root while React
 * was already rendering» una vez por etiqueta, con riesgo de perder alguna. Montarlas un cuadro después las saca de
 * ese commit (y los eventos ya están conectados, así que su contenedor ya no cambia).
 */
function useDespuesDelMontaje(): boolean {
  const [listo, setListo] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setListo(true))
    return () => cancelAnimationFrame(id)
  }, [])
  return listo
}

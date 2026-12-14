// Pestaña «Recorridos» en el 3D: la misma lectura que la planta, en el piso. La red coloreada por minutos (isócrona o
// cobertura), las bases (la elegida más grande, clic para elegir otra), la ruta del servicio elegido y los servicios
// visibles como esferas del color de su banda.
import { useMemo } from 'react'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import { useEscenaRecorridos, useSelRecorrido } from '../../state/recorridos.ts'
import { bandaT } from '../../engine/accesibilidad.ts'
import { cssColor } from '../colors.ts'
import { BANDA, GRIS, NUEVO } from '../recorridos/estilo.tsx'
import { useTema } from '../theme.ts'

export function Recorridos3D({ z }: { z: number }) {
  const esc = useEscenaRecorridos()
  const sel = useSelRecorrido()
  const tema = useTema((s) => s.tema)
  const zr = z + 0.4
  const res = esc?.a.res
  // tramos de ~3 m con el color de su banda (o la red en gris sin isócrona)
  const red = useMemo(() => {
    if (!res) return null
    const { nodos, ady } = res.red
    const v = res.params.velocidad
    const tm = esc?.tm
    const lim = esc?.lim ?? 5
    const pos: [number, number, number][] = []
    const col: [number, number, number][] = []
    void tema
    const colores = BANDA.map((c) => new THREE.Color(cssColor(c)))
    const gris = new THREE.Color(cssColor(tm ? GRIS : 'var(--ink-tertiary)'))
    ady.forEach((vs, i) => {
      for (const { b: j, d: L } of vs) {
        if (j < i) continue
        const a = nodos[i]
        const b = nodos[j]
        const n = tm ? Math.max(1, Math.ceil(L / 3)) : 1
        for (let k = 0; k < n; k++) {
          const t0 = k / n
          const t1 = (k + 1) / n
          let c = gris
          if (tm) {
            const m = (t0 + t1) / 2
            const t = Math.min(tm[i] + (m * L) / v, tm[j] + ((1 - m) * L) / v)
            if (!Number.isFinite(t)) continue
            const bd = bandaT(t)
            c = bd > lim ? gris : colores[bd]
          }
          pos.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, zr], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, zr])
          col.push([c.r, c.g, c.b], [c.r, c.g, c.b])
        }
      }
    })
    return pos.length ? { pos, col } : null
  }, [res, esc?.tm, esc?.lim, zr, tema])
  if (!esc || !res || !red) return null
  const ink = cssColor('var(--ink)')
  const u = esc.u
  return (
    <group>
      <Line points={red.pos} vertexColors={red.col} segments lineWidth={esc.tm ? 3.5 : 1.5} depthTest={false} renderOrder={3} raycast={() => null} />
      {esc.rutas.map((r, i) => {
        const pts: [number, number, number][] = []
        for (let k = 0; k + 1 < r.length; k += 2) pts.push([r[k], r[k + 1], zr + 0.2])
        return <Line key={i} points={pts} color={ink} lineWidth={4} depthTest={false} renderOrder={4} />
      })}
      {res.bases.map((b) => {
        const on = esc.elegidas.has(b.id)
        const un = esc.a.unidades.find((x) => x.ids.includes(b.id))
        const f = esc.relleno.get(b.id)
        return (
          <mesh
            key={b.id}
            position={[b.x, b.y, zr + 1]}
            renderOrder={5}
            onClick={(e) => {
              e.stopPropagation()
              if (un && sel.vista !== 'opp') sel.set({ unidad: un.k, sel: null })
            }}
          >
            <sphereGeometry args={[on ? 3.2 : 2.2, 20, 12]} />
            <meshBasicMaterial color={esc.anillos.has(b.id) ? cssColor(NUEVO) : f ? cssColor(BANDA[f]) : un ? ink : cssColor('var(--ink-tertiary)')} depthTest={false} />
          </mesh>
        )
      })}
      {esc.iconos
        .filter((ic) => !ic.atenuado)
        .map((ic, i) => (
          <mesh key={ic.id} position={[ic.x + 4 * Math.cos(i), ic.y + 4 * Math.sin(i), zr + 3]} renderOrder={5} raycast={() => null}>
            <sphereGeometry args={[ic.id === sel.sel ? 2.6 : 1.8, 16, 10]} />
            <meshBasicMaterial color={cssColor(ic.nuevo ? NUEVO : ic.t == null ? 'var(--ink-secondary)' : BANDA[bandaT(ic.t)])} depthTest={false} />
          </mesh>
        ))}
      {u &&
        sel.vista !== 'opp' &&
        u.ids.map((id) => {
          const b = res.bases.find((x) => x.id === id)
          return b ? (
            <Html key={id} position={[b.x, b.y, zr + 7]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
              <div className="glass whitespace-nowrap rounded-control px-1.5 py-0.5 text-caption font-semibold shadow-glass">{b.nombre}</div>
            </Html>
          ) : null
        })}
    </group>
  )
}

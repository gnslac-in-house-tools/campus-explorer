// Pestaña «Recorridos» en el 3D: la red peatonal en el piso, las bases y los destinos como puntos (cada destino en el
// color de su propósito) y, con una base elegida, sus rutas más cortas con los minutos en el destino.
import { useMemo } from 'react'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import { finalesDeRutas, rutasAMostrar, useRecorridos, useSelRecorrido } from '../../state/recorridos.ts'
import { cssColor } from '../colors.ts'
import { colorTipo, minutos } from '../recorridos/estilo.ts'
import { useTema } from '../theme.ts'

export function Recorridos3D({ z }: { z: number }) {
  const res = useRecorridos()
  const sel = useSelRecorrido()
  const tema = useTema((s) => s.tema)
  const zr = z + 0.4
  const red = useMemo(() => {
    if (!res) return null
    const pos: number[] = []
    res.red.ady.forEach((vs, a) => {
      for (const { b } of vs) if (a < b) pos.push(res.red.nodos[a][0], res.red.nodos[a][1], zr, res.red.nodos[b][0], res.red.nodos[b][1], zr)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    return g
  }, [res, zr])
  if (!res || !red) return null
  const rutas = rutasAMostrar(res, sel)
  const enRuta = new Set(rutas.map((r) => r.destino))
  const ink = cssColor('var(--ink)')
  void tema
  return (
    <group>
      <lineSegments geometry={red} raycast={() => null} renderOrder={3}>
        <lineBasicMaterial color={cssColor('var(--ink-secondary)')} transparent opacity={sel.base ? 0.35 : 0.75} depthTest={false} />
      </lineSegments>
      {rutas.map((r) => {
        const pts: [number, number, number][] = []
        for (let i = 0; i + 1 < r.camino.length; i += 2) pts.push([r.camino[i], r.camino[i + 1], zr + 0.2])
        return <Line key={r.destino} points={pts} color={cssColor(colorTipo(r.tipo))} lineWidth={sel.destino ? 5 : 3.5} depthTest={false} renderOrder={4} />
      })}
      {res.bases.map((b) => {
        const on = b.id === sel.base
        const origen = b.poblaciones.length > 0
        return (
          <mesh
            key={b.id}
            position={[b.x, b.y, zr + 1]}
            renderOrder={5}
            onClick={(e) => {
              e.stopPropagation()
              if (origen) sel.set({ base: on ? null : b.id, destino: null })
            }}
          >
            <sphereGeometry args={[on ? 3.2 : 2.2, 20, 12]} />
            <meshBasicMaterial color={origen ? ink : cssColor('var(--ink-tertiary)')} depthTest={false} transparent opacity={sel.base && !on ? 0.6 : 1} />
          </mesh>
        )
      })}
      {res.destinos
        .filter((d) => !d.edificio)
        .map((d) => (
          <mesh key={d.id} position={[d.x, d.y, zr + 1]} renderOrder={5} raycast={() => null}>
            <sphereGeometry args={[enRuta.has(d.id) ? 2.8 : 2, 20, 12]} />
            <meshBasicMaterial color={cssColor(colorTipo(d.tipo))} depthTest={false} transparent opacity={d.apagado ? 0.25 : 1} />
          </mesh>
        ))}
      {sel.base &&
        (() => {
          const b = res.bases.find((x) => x.id === sel.base)
          return b ? <Etiqueta x={b.x} y={b.y} z={zr + 6} texto={b.nombre} fuerte /> : null
        })()}
      {finalesDeRutas(res, rutas).map((g) => (
        <Html key={`${g.x},${g.y}`} position={[g.x, g.y, zr + 5]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
          <div className="glass whitespace-nowrap rounded-control px-1.5 py-0.5 text-caption shadow-glass">
            {g.items.map((it) => (
              <div key={it.destino} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-pill" style={{ background: colorTipo(it.tipo) }} />
                {it.nombre} <span className="num font-semibold">{minutos(it.total)} min</span>
              </div>
            ))}
          </div>
        </Html>
      ))}
    </group>
  )
}

function Etiqueta({ x, y, z, texto, fuerte }: { x: number; y: number; z: number; texto: string; fuerte?: boolean }) {
  return (
    <Html position={[x, y, z]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
      <div
        className={`glass whitespace-nowrap rounded-control px-1.5 py-0.5 text-caption shadow-glass ${fuerte ? 'font-semibold' : ''}`}
      >
        {texto}
      </div>
    </Html>
  )
}

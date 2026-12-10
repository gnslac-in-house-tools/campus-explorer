// Pestaña «Recorridos» en la planta de conjunto: la red peatonal, las bases y los destinos y, con una base elegida, sus
// rutas más cortas con los minutos en el destino. Coordenadas del SVG de la planta: x igual, y invertida.
import { finalesDeRutas, rutasAMostrar, useRecorridos, useSelRecorrido } from '../../state/recorridos.ts'
import { colorTipo, minutos } from '../recorridos/estilo.ts'

const linea = (a: ArrayLike<number>) => {
  let d = ''
  for (let i = 0; i + 1 < a.length; i += 2) d += `${i ? 'L' : 'M'}${a[i].toFixed(2)},${(-a[i + 1]).toFixed(2)}`
  return d
}

export function Recorridos2D({ u, fuente }: { u: number; fuente: number }) {
  const res = useRecorridos()
  const sel = useSelRecorrido()
  if (!res) return null
  const rutas = rutasAMostrar(res, sel)
  let red = ''
  res.red.ady.forEach((vs, a) => {
    for (const { b } of vs) if (a < b) red += linea([...res.red.nodos[a], ...res.red.nodos[b]])
  })
  const texto = { paintOrder: 'stroke' as const, stroke: 'var(--panel)', strokeWidth: fuente / 3.5, strokeLinejoin: 'round' as const }
  return (
    <g>
      <path d={red} fill="none" stroke="var(--ink-secondary)" strokeWidth={u * 2} strokeLinecap="round" opacity={sel.base ? 0.5 : 0.9} pointerEvents="none" />
      {rutas.map((r) => (
        <path key={r.destino} d={linea(r.camino)} fill="none" stroke={colorTipo(r.tipo)} strokeWidth={u * (sel.destino ? 5 : 3.5)} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
      ))}
      {res.destinos
        .filter((d) => !d.edificio)
        .map((d) => (
          <circle key={d.id} cx={d.x} cy={-d.y} r={u * 4} fill={colorTipo(d.tipo)} opacity={d.apagado ? 0.25 : 1} stroke="var(--panel)" strokeWidth={u} pointerEvents="none">
            <title>{d.nombre}</title>
          </circle>
        ))}
      {res.bases.map((b) => {
        const on = b.id === sel.base
        const origen = b.poblaciones.length > 0
        return (
          <circle
            key={b.id}
            cx={b.x}
            cy={-b.y}
            r={u * (on ? 6 : 4.5)}
            fill={origen ? 'var(--ink)' : 'var(--ink-tertiary)'}
            stroke="var(--panel)"
            strokeWidth={u}
            style={{ cursor: origen ? 'pointer' : undefined }}
            onClick={(e) => {
              e.stopPropagation()
              if (origen) sel.set({ base: on ? null : b.id, destino: null })
            }}
          >
            <title>{b.nombre}</title>
          </circle>
        )
      })}
      {finalesDeRutas(res, rutas).map((g) => (
        <text key={`${g.x},${g.y}`} x={g.x + u * 8} y={-g.y} fontSize={fuente * 1.05} fill="var(--ink)" pointerEvents="none" style={texto}>
          {g.items.map((it, k) => (
            <tspan key={it.destino} x={g.x + u * 8} dy={k ? fuente * 1.25 : 0}>
              <tspan fill={colorTipo(it.tipo)}>● </tspan>
              {it.nombre} <tspan fontWeight={600}>{minutos(it.total)} min</tspan>
            </tspan>
          ))}
        </text>
      ))}
    </g>
  )
}

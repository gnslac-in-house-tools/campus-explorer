// Pestaña «Recorridos» en la planta de conjunto, como lámina de movilidad: la red peatonal coloreada por minutos desde
// la unidad elegida (isócrona), los servicios como iconos del color de su banda agrupados junto a su edificio, y la
// ruta del servicio elegido. En «Oportunidades», la cobertura de una categoría con los servicios propuestos en azul.
// Coordenadas del SVG de la planta: x igual, y invertida; `u` = unidades de modelo por pixel.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useEscenaRecorridos, useSelRecorrido, type IconoMapa } from '../../state/recorridos.ts'
import { bandaT } from '../../engine/accesibilidad.ts'
import { BANDA, GLIFOS, GRIS, NUEVO, NUEVO_BORDE, TINTA } from '../recorridos/estilo.tsx'

const linea = (a: ArrayLike<number>) => {
  let d = ''
  for (let i = 0; i + 1 < a.length; i += 2) d += `${i ? 'L' : 'M'}${a[i].toFixed(2)},${(-a[i + 1]).toFixed(2)}`
  return d
}

/** Etiqueta corta de un edificio en el mapa. */
export const corta = (n: string) => n.replace(/^Edificio\s+/i, 'E').replace(/^Estacionamiento/i, 'Estac.')

/**
 * Pixeles de pantalla por cada `u` de la planta. `u` es 1/1000 del ancho del encuadre, pero el encuadre se ajusta al alto
 * cuando el visor es más ancho que el campus: los iconos y las líneas se miden aquí en pixeles reales. No cambia con el
 * zoom (el encuadre y la escala se compensan), solo al cambiar el tamaño del visor.
 */
function usePxPorU() {
  const ref = useRef<SVGGElement>(null)
  const [px, setPx] = useState(1)
  useLayoutEffect(() => {
    const svg = ref.current?.ownerSVGElement
    if (!svg) return
    const medir = () => {
      const m = svg.getScreenCTM()
      const w = svg.viewBox.baseVal?.width
      if (m && w) setPx((m.a * w) / 1000)
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(svg)
    return () => ro.disconnect()
  }, [])
  return { ref, px }
}

export function Recorridos2D({ u, fuente: fuente0 }: { u: number; fuente: number }) {
  const { ref, px } = usePxPorU()
  const esc = useEscenaRecorridos()
  const sel = useSelRecorrido()
  const res = esc?.a.res
  // la red partida en tramos de ~3 m, cada uno con el color de la banda de su punto medio
  const red = useMemo(() => {
    if (!res) return null
    const { nodos, ady } = res.red
    const v = res.params.velocidad
    const tm = esc?.tm
    const lim = esc?.lim ?? 5
    const pa = ['', '', '', '', '', '']
    let gris = ''
    let plano = ''
    ady.forEach((vs, i) => {
      for (const { b: j, d: L } of vs) {
        if (j < i) continue
        const a = nodos[i]
        const b = nodos[j]
        if (!tm) {
          plano += `M${a[0].toFixed(2)},${(-a[1]).toFixed(2)}L${b[0].toFixed(2)},${(-b[1]).toFixed(2)}`
          continue
        }
        const n = Math.max(1, Math.ceil(L / 3))
        for (let k = 0; k < n; k++) {
          const t0 = k / n
          const t1 = (k + 1) / n
          const m = (t0 + t1) / 2
          const t = Math.min(tm[i] + (m * L) / v, tm[j] + ((1 - m) * L) / v)
          if (!Number.isFinite(t)) continue
          const seg = `M${(a[0] + (b[0] - a[0]) * t0).toFixed(2)},${(-(a[1] + (b[1] - a[1]) * t0)).toFixed(2)}L${(a[0] + (b[0] - a[0]) * t1).toFixed(2)},${(-(a[1] + (b[1] - a[1]) * t1)).toFixed(2)}`
          const bd = bandaT(t)
          if (bd > lim) gris += seg
          else pa[bd] += seg
        }
      }
    })
    return { pa, gris, plano }
  }, [res, esc?.tm, esc?.lim])
  if (!esc || !res || !red) return <g ref={ref} />
  // un pixel de pantalla en unidades del modelo; las etiquetas a 11 px como en la lámina
  const k = u / Math.max(px, 0.05)
  const fuente = Math.max(fuente0, 11 * k)
  const conIcono = new Set(esc.iconos.filter((i) => !i.nuevo).map((i) => i.en))
  const porPunto = new Map<string, IconoMapa[]>()
  for (const ic of esc.iconos) porPunto.set(ic.en, [...(porPunto.get(ic.en) ?? []), ic])
  const texto = { paintOrder: 'stroke' as const, stroke: 'var(--panel)', strokeWidth: fuente / 3.5, strokeLinejoin: 'round' as const, pointerEvents: 'none' as const }
  const clicIcono = sel.vista === 'exp' || sel.vista === 'hal' || sel.vista === 'met'
  const elegirBase = (id: string) => {
    if (sel.vista === 'opp') return
    const un = esc.a.unidades.find((x) => x.ids.includes(id))
    if (un) sel.set({ unidad: un.k, sel: null })
  }
  return (
    <g ref={ref}>
      {red.plano && <path d={red.plano} fill="none" stroke="var(--ink-tertiary)" strokeWidth={k * 1.6} strokeLinecap="round" pointerEvents="none" />}
      {red.gris && <path d={red.gris} fill="none" stroke={GRIS} strokeWidth={k * 3} strokeLinecap="round" pointerEvents="none" />}
      {[5, 4, 3, 2, 1].map((b) => red.pa[b] && <path key={b} d={red.pa[b]} fill="none" stroke={BANDA[b]} strokeWidth={k * 5} strokeLinecap="round" pointerEvents="none" />)}
      {esc.rutas.map((r, i) => (
        <g key={i} pointerEvents="none">
          <path d={linea(r)} fill="none" stroke="var(--panel)" strokeWidth={k * 7} strokeLinecap="round" strokeLinejoin="round" />
          <path d={linea(r)} fill="none" stroke="var(--ink)" strokeWidth={k * 3} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
      {res.destinos
        .filter((d) => !d.edificio && !conIcono.has(d.id))
        .map((d) => {
          const r = 3.2 * k
          return (
            <g key={d.id} pointerEvents="none">
              <rect x={d.x - r} y={-d.y - r} width={2 * r} height={2 * r} fill="var(--ink-secondary)" opacity={d.apagado ? 0.3 : 1} transform={`rotate(45 ${d.x} ${-d.y})`} />
              <text x={d.x + 7 * k} y={-d.y - 6 * k} fontSize={fuente * 0.92} fill="var(--ink-secondary)" style={texto}>
                {corta(d.nombre)}
              </text>
            </g>
          )
        })}
      {res.bases.map((b) => {
        const on = esc.elegidas.has(b.id)
        const origen = esc.a.unidades.some((x) => x.ids.includes(b.id))
        const r = (on ? 8 : 5) * k
        const f = esc.relleno.get(b.id)
        return (
          <g key={b.id}>
            {esc.anillos.has(b.id) && <circle cx={b.x} cy={-b.y} r={r + 4 * k} fill="none" stroke={NUEVO} strokeWidth={2.5 * k} pointerEvents="none" />}
            <circle
              cx={b.x}
              cy={-b.y}
              r={r}
              fill={on ? 'var(--ink)' : f ? BANDA[f] : origen ? 'var(--panel)' : 'var(--fill)'}
              stroke={on ? 'var(--panel)' : origen ? 'var(--ink)' : 'var(--ink-tertiary)'}
              strokeWidth={(on ? 2.5 : 1.3) * k}
              style={{ cursor: origen && sel.vista !== 'opp' ? 'pointer' : undefined }}
              onClick={(e) => {
                e.stopPropagation()
                elegirBase(b.id)
              }}
            >
              <title>{`${b.nombre}${b.attrs.POBLACION ? ` · ${b.attrs.POBLACION}` : ''}${b.attrs.NIVEL_TRABAJO_REP ? ` · nivel de trabajo ${b.attrs.NIVEL_TRABAJO_REP}` : ''}`}</title>
            </circle>
            {on && <circle cx={b.x} cy={-b.y} r={r + 2 * k} fill="none" stroke="var(--ink)" strokeWidth={1.5 * k} pointerEvents="none" />}
            <text x={b.x - (on ? 12 : 8) * k} y={-b.y + 3.5 * k} textAnchor="end" fontSize={fuente} fontWeight={on ? 700 : 600} fill={origen ? 'var(--ink)' : 'var(--ink-secondary)'} style={texto}>
              {corta(b.nombre)}
            </text>
          </g>
        )
      })}
      {[...porPunto.entries()].map(([en, lista]) => {
        const esBase = res.bases.some((b) => b.id === en)
        return lista.map((ic, i) => {
          let cx = ic.x
          let cy = -ic.y
          const radial = esBase || lista.length > 1
          if (radial) {
            const ang = -Math.PI / 2 + 0.75 + i * 0.78
            cx = ic.x + 19 * k * Math.cos(ang)
            cy = -ic.y + 19 * k * Math.sin(ang)
          }
          const b = ic.t == null ? 0 : bandaT(ic.t)
          const elegido = sel.sel === ic.id && clicIcono
          const fondo = ic.nuevo ? NUEVO : ic.atenuado ? 'var(--panel)' : b ? BANDA[b] : 'var(--panel-sunken)'
          const tinta = ic.nuevo ? '#fff' : ic.atenuado ? 'var(--ink-secondary)' : b ? TINTA[b] : 'var(--ink-secondary)'
          const r = (ic.nuevo || elegido ? 11 : 9) * k
          return (
            <g
              key={ic.id}
              opacity={ic.atenuado ? 0.38 : 1}
              style={{ cursor: clicIcono ? 'pointer' : undefined }}
              onClick={(e) => {
                e.stopPropagation()
                if (clicIcono) sel.set({ sel: elegido ? null : ic.id })
              }}
            >
              <title>{`${ic.nombre}\n${ic.detalle}`}</title>
              {radial && <line x1={ic.x} y1={-ic.y} x2={cx} y2={cy} stroke="var(--ink)" strokeWidth={0.8 * k} opacity={0.55} />}
              {elegido && <circle cx={cx} cy={cy} r={r + 3 * k} fill="var(--ink)" />}
              <circle cx={cx} cy={cy} r={r} fill={fondo} stroke={ic.nuevo ? NUEVO_BORDE : 'var(--ink)'} strokeWidth={(ic.nuevo ? 2 : 1.2) * k} />
              <path d={GLIFOS[ic.glifo]} transform={`translate(${cx - 7 * k} ${cy - 7 * k}) scale(${(14 * k) / 24})`} fill="none" stroke={tinta} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              {ic.nuevo && (
                <>
                  <circle cx={cx + 8 * k} cy={cy - 8 * k} r={5 * k} fill="var(--ink)" />
                  <path d={`M${cx + 8 * k} ${cy - 10.5 * k}v${5 * k}M${cx + 5.5 * k} ${cy - 8 * k}h${5 * k}`} stroke="var(--panel)" strokeWidth={1.4 * k} />
                </>
              )}
            </g>
          )
        })
      })}
    </g>
  )
}

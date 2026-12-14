// Visor de plantas 2D, homogéneo (reemplaza las plantas de los dibujantes, que no comparten coordenadas).
// Sin edificio en foco se ve la planta de conjunto: todos los edificios desde arriba, con su nombre; clic en uno lo
// enfoca (filtra un solo edificio); Shift + clic junta varios. Con foco, solo esos edificios, nivel por nivel, encuadrando
// su huella completa; un clic fuera de ella vuelve al conjunto. El cambio entre ambos es un zoom.
// Donde hay planta arquitectónica (DWG limpio y alineado, ver scripts/plantas/), sus muros y puertas van encima.
// Zoom a mano: rueda del mouse (o pellizco del trackpad) hacia el puntero, arrastrar para mover, y los botones + / − /
// encuadrar (también las teclas + y −, y 0 para encuadrar). Al cambiar de edificio o volver al conjunto se encuadra solo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { edificioFoco, useApp } from '../../state/store.ts'
import { useLeyendaFiltro, useVista, useVrFoco } from '../../state/derived.ts'
import { ordenEdificios } from '../../engine/params.ts'
import { colorResaltado, edificioVar, esquema, nombreEdificio } from '../colors.ts'
import { Icon, Segmented } from '../controls.tsx'
import { fmt } from '../../engine/format.ts'
import { nivelesVisibles, personasVisibles } from '../../engine/metrics.ts'
import { pointInPolygon, polygonArea, trisCentroid } from '../../engine/geometry.ts'
import type { Building, Space } from '../../engine/types.ts'
import { CAPAS_PLANTA, type CapaPlanta } from '../../io/plantas.ts'
import { CAPAS_CONTEXTO, type CapaContexto } from '../../io/contexto.ts'
import { useMulti } from '../../state/multiEdificio.ts'
import { nivelDePersona, nivelOrden } from '../../engine/prepare.ts'
import { resumenNiveles } from '../../engine/empleados.ts'
import { BandaNivel, ChipSinUbicar } from '../nivel/BandaNivel.tsx'
import { useEncuadrePlanta } from './encuadrePlanta.ts'
import { Recorridos2D } from './Recorridos2D.tsx'

interface Caja {
  x: number
  y: number
  w: number
  h: number
}

function cajaDe(arrs: ArrayLike<number>[], margen = 0.05): Caja | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const a of arrs)
    for (let i = 0; i + 1 < a.length; i += 2) {
      if (a[i] < x0) x0 = a[i]
      if (a[i] > x1) x1 = a[i]
      if (a[i + 1] < y0) y0 = a[i + 1]
      if (a[i + 1] > y1) y1 = a[i + 1]
    }
  if (!isFinite(x0)) return null
  const m = Math.max(x1 - x0, y1 - y0) * margen + 2
  return { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m }
}

/**
 * La caja de la vista se mueve suave hacia su destino (zoom in / zoom out). `ir` anima hacia otra caja (botones);
 * `poner` la cambia al instante (rueda y arrastre). Un destino nuevo (otro edificio, el conjunto) manda de nuevo.
 */
function useCajaAnimada(destino: Caja) {
  const [c, setC] = useState(destino)
  const [objetivo, setObjetivo] = useState(destino)
  const actual = useRef(destino)
  const raf = useRef(0)
  useEffect(() => setObjetivo(destino), [destino])
  useEffect(() => {
    const desde = actual.current
    const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const inicio = performance.now()
    const paso = () => {
      const k = reducir ? 1 : Math.min(1, (performance.now() - inicio) / 520)
      const e = 1 - Math.pow(1 - k, 3)
      const n = {
        x: desde.x + (objetivo.x - desde.x) * e,
        y: desde.y + (objetivo.y - desde.y) * e,
        w: desde.w + (objetivo.w - desde.w) * e,
        h: desde.h + (objetivo.h - desde.h) * e,
      }
      actual.current = n
      setC(n)
      if (k < 1) raf.current = requestAnimationFrame(paso)
    }
    paso()
    return () => cancelAnimationFrame(raf.current)
  }, [objetivo])
  const ir = useCallback((n: Caja) => setObjetivo({ ...n }), [])
  const poner = useCallback((n: Caja) => {
    cancelAnimationFrame(raf.current)
    actual.current = n
    setC(n)
  }, [])
  return { caja: c, actual, ir, poner }
}

/** La caja escalada por `f` alrededor del punto (x, y) del modelo: ese punto se queda bajo el puntero. */
const escalar = (c: Caja, f: number, x = c.x + c.w / 2, y = c.y + c.h / 2): Caja => ({ x: x - (x - c.x) * f, y: y - (y - c.y) * f, w: c.w * f, h: c.h * f })

// SVG con Y hacia abajo: se invierte Y
const P = (a: ArrayLike<number>) => {
  let d = ''
  for (let i = 0; i + 1 < a.length; i += 2) d += `${i ? 'L' : 'M'}${a[i].toFixed(2)},${(-a[i + 1]).toFixed(2)}`
  return d + 'Z'
}
const triPath = (t: ArrayLike<number>) => {
  let d = ''
  for (let i = 0; i + 5 < t.length; i += 6)
    d += `M${t[i].toFixed(2)},${(-t[i + 1]).toFixed(2)}L${t[i + 2].toFixed(2)},${(-t[i + 3]).toFixed(2)}L${t[i + 4].toFixed(2)},${(-t[i + 5]).toFixed(2)}Z`
  return d
}
const edgePath = (e: ArrayLike<number>) => {
  let d = ''
  for (let i = 0; i + 3 < e.length; i += 4) d += `M${e[i].toFixed(2)},${(-e[i + 1]).toFixed(2)}L${e[i + 2].toFixed(2)},${(-e[i + 3]).toFixed(2)}`
  return d
}
function enTris(x: number, y: number, t: ArrayLike<number>) {
  for (let i = 0; i + 5 < t.length; i += 6) {
    const [ax, ay, bx, by, cx, cy] = [t[i], t[i + 1], t[i + 2], t[i + 3], t[i + 4], t[i + 5]]
    const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by)
    const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy)
    const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay)
    const neg = d1 < 0 || d2 < 0 || d3 < 0
    const pos = d1 > 0 || d2 > 0 || d3 > 0
    if (!(neg && pos)) return true
  }
  return false
}
const nombresDe = (b: Building) => b.nombre.split(' · ').filter(Boolean)

type Hover = { x: number; y: number } & ({ tipo: 'espacio'; s: Space } | { tipo: 'edificio'; e: string })

/** Segmentos [x0, y0, x1, y1, …] → «M…L…» (y hacia arriba, como el resto del plano). */
function segPath(v: Float32Array): string {
  const r = (n: number) => Math.round(n * 100) / 100
  let d = ''
  for (let i = 0; i < v.length; i += 4) d += `M${r(v[i])} ${r(-v[i + 1])}L${r(v[i + 2])} ${r(-v[i + 3])}`
  return d
}

/** La planta arquitectónica sobre las huellas: muros y columnas firmes; cancelería, puertas y escaleras más finas. */
function CapasPlanta({ d, u }: { d: Record<CapaPlanta, string>; u: number }) {
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round" aria-hidden>
      <path d={d.escaleras} stroke="var(--ink-secondary)" strokeWidth={u * 0.6} />
      <path d={d.puertas} stroke="var(--ink-secondary)" strokeWidth={u * 0.6} />
      <path d={d.cancel} stroke="var(--ink-secondary)" strokeWidth={u * 0.9} />
      <path d={d.columnas} stroke="var(--ink)" strokeWidth={u * 1.1} />
      <path d={d.muros} stroke="var(--ink)" strokeWidth={u * 1.1} />
    </g>
  )
}

/** El plano de conjunto simplificado, muy tenue, bajo todo lo demás: da contexto sin competir con las huellas. */
function CapasContexto({ d, u }: { d: Record<CapaContexto, string>; u: number }) {
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d.verde} stroke="var(--surface-green)" strokeWidth={u * 0.8} opacity={0.7} />
      <path d={d.banquetas} stroke="var(--road)" strokeWidth={u * 0.6} />
      <path d={d.vialidad} stroke="var(--road)" strokeWidth={u * 0.8} />
      <path d={d.edificios} stroke="var(--context-stroke)" strokeWidth={u * 0.9} />
      <path d={d.limite} stroke="var(--ink-tertiary)" strokeWidth={u * 1} strokeDasharray={`${u * 8} ${u * 3}`} />
    </g>
  )
}

export function Plan2D() {
  const { pr, vis, visibles, grupos } = useVista()
  // con un color elegido en la leyenda, lo que queda fuera va en gris (sin su color) para que lo elegido resalte
  const porLeyenda = !!useLeyendaFiltro()
  const data = useApp((s) => s.data)
  const filtros = useApp((s) => s.filtros)
  const planta = useApp((s) => s.planta)
  const colorBy = useApp((s) => s.colorBy)
  const params = useApp((s) => s.params)
  const tab = useApp((s) => s.tab)
  const seleccion = useApp((s) => s.seleccion)
  const set = useApp((s) => s.set)
  const enfocar = useApp((s) => s.enfocar)
  const pendientes = useMulti((s) => s.pendientes)
  const [hover, setHover] = useState<Hover | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const foco = edificioFoco(filtros)
  // edificios aislados: uno (foco) o varios (Shift + clic en el 3D o en el conjunto)
  const focos = filtros.edificio
  const enfocado = focos.length > 0
  const edificios = useMemo(() => [...new Set(pr.spaces.map((s) => s.edificio))].sort(ordenEdificios), [pr])
  const vrFoco = useVrFoco()
  const esq = useMemo(() => esquema(colorBy, pr.spaces, pr.people, params, vrFoco), [colorBy, pr, params, vrFoco])
  // vista previa del asistente de liga: verde ligado, rojo sin fila, gris el resto
  const resaltado = useApp((s) => s.resaltado)
  const colorDe = (s: Space): string => (resaltado ? colorResaltado(resaltado, s.guid) : esq.color(s))
  const porColor = colorBy === 'edificio'
  // el plano de conjunto (vialidades, banquetas, edificios vecinos…), en trazos ya armados
  const trazosContexto = useMemo(
    () => (data?.contexto ? (Object.fromEntries(CAPAS_CONTEXTO.map((c) => [c, segPath(data.contexto![c])])) as Record<CapaContexto, string>) : null),
    [data],
  )
  // edificios con espacios (para dibujar y para elegir) y contornos de contexto (predio, bases vacías)
  const conEspacios = pr.buildings.filter((b) => b.outline && b.espacios)
  const contexto = pr.buildings.filter((b) => b.outline && !b.espacios)

  // etiqueta de cada edificio: centroide de sus huellas, ponderado por área
  const etiquetas = useMemo(() => {
    const m = new Map<string, { x: number; y: number; a: number }>()
    for (const s of pr.spaces) {
      if (!s.tris.length || !s.area) continue
      const [cx, cy] = trisCentroid(s.tris)
      const e = m.get(s.edificio) ?? { x: 0, y: 0, a: 0 }
      e.x += cx * s.area
      e.y += cy * s.area
      e.a += s.area
      m.set(s.edificio, e)
    }
    return new Map([...m.entries()].map(([k, v]) => [k, { x: v.x / v.a, y: v.y / v.a }]))
  }, [pr])

  // resumen por edificio de la vista (para el tooltip del conjunto)
  const resumen = useMemo(() => {
    const m = new Map<string, { espacios: number; area: number; puestos: number; personas: number }>()
    for (const s of vis) {
      const e = m.get(s.edificio) ?? { espacios: 0, area: 0, puestos: 0, personas: 0 }
      e.espacios++
      if (s.cuentaArea) e.area += s.area
      e.puestos += s.puestos
      m.set(s.edificio, e)
    }
    // personas: las de los niveles con espacios visibles (la misma regla que los KPIs)
    const niveles = nivelesVisibles(vis)
    for (const x of personasVisibles(vis, pr.people, grupos, niveles)) m.get(niveles.get(nivelDePersona(x))!.edificio)!.personas++
    return m
  }, [vis, pr, grupos])

  // niveles de los edificios aislados; por defecto el que tiene más espacios
  const niveles = useMemo(() => {
    const m = new Map<string, { ord: number; et: string; n: number }>()
    for (const s of pr.spaces)
      if (focos.includes(s.edificio)) {
        const e = m.get(s.nivel) ?? { ord: s.nivelOrden, et: s.nivelEtiqueta, n: 0 }
        e.n++
        m.set(s.nivel, e)
      }
    // y los que solo tienen planta arquitectónica (el modelo no tiene espacios en ese nivel)
    for (const p of pr.plantas)
      if (focos.includes(p.edificio) && !m.has(p.nivel)) {
        const [ord, et] = nivelOrden(p.edificio, p.nivel)
        m.set(p.nivel, { ord, et, n: 0 })
      }
    return [...m.entries()].sort((a, b) => a[1].ord - b[1].ord)
  }, [pr, data, focos])
  // un solo nivel en el filtro manda; si no, el último que se eligió en la planta
  const nivelFiltro = filtros.nivel.length === 1 ? filtros.nivel[0] : null
  const nivel =
    nivelFiltro && niveles.some(([n]) => n === nivelFiltro)
      ? nivelFiltro
      : planta.nivel && niveles.some(([n]) => n === planta.nivel)
      ? planta.nivel
      : ([...niveles].sort((a, b) => b[1].n - a[1].n || a[1].ord - b[1].ord)[0]?.[0] ?? null)

  const baseFoco = conEspacios.filter((b) => nombresDe(b).some((n) => focos.includes(n)))
  // la planta arquitectónica del nivel (muros, puertas…) de cada edificio aislado, ya alineada con el modelo
  const trazosPlanta = useMemo(() => {
    const ps = nivel ? pr.plantas.filter((p) => focos.includes(p.edificio) && p.nivel === nivel) : []
    return ps.length ? (Object.fromEntries(CAPAS_PLANTA.map((c) => [c, ps.map((p) => segPath(p.capas[c])).join('')])) as Record<CapaPlanta, string>) : null
  }, [data, focos, nivel])
  const delNivel = pr.spaces.filter((s) => focos.includes(s.edificio) && s.nivel === nivel && s.tris.length)
  // conjunto: todas las huellas, de abajo hacia arriba (el nivel más alto queda encima, como una vista de techos)
  const todas = useMemo(() => pr.spaces.filter((s) => s.tris.length).sort((a, b) => a.z0 + a.h - (b.z0 + b.h)), [pr])

  // la huella de cada edificio aislado: sus espacios (todos los niveles), sus plantas arquitectónicas y su base si es
  // solo suya (hay bases compartidas entre edificios vecinos que agrandarían el encuadre de más)
  const huellas = useMemo(
    () =>
      focos.map((e) => [
        ...pr.spaces.filter((s) => s.edificio === e).map((s) => s.tris),
        ...pr.plantas.filter((p) => p.edificio === e).flatMap((p) => CAPAS_PLANTA.map((c) => p.capas[c])),
        ...pr.buildings.filter((b) => b.outline && nombresDe(b).includes(e) && nombresDe(b).every((n) => focos.includes(n))).map((b) => b.outline!.pts),
      ]),
    [pr, data, focos],
  )
  const cajasFoco = useMemo(() => huellas.map((h) => cajaDe(h, 0)).filter((c): c is Caja => !!c), [huellas])

  const destino = useMemo<Caja>(() => {
    const fallback = { x: -100, y: -100, w: 200, h: 200 }
    // aislado: la huella completa de los edificios (todos sus niveles y su base), aunque estén lejos entre sí
    if (focos.length) return cajaDe(huellas.flat(), 0.06) ?? fallback
    return cajaDe([...pr.spaces.map((s) => s.tris), ...conEspacios.map((b) => b.outline!.pts)], 0.03) ?? fallback
    // conEspacios depende solo de pr
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pr, focos, huellas])
  const { caja, actual, ir, poner } = useCajaAnimada(destino)
  const u = caja.w / 1000 // unidad de trazo: constante en pantalla durante el zoom

  // zoom a mano: de 1/400 del encuadre (de cerca, un espacio) a 4 veces el encuadre (de lejos)
  const limitar = useCallback(
    (c: Caja, f: number) => {
      const w = Math.min(destino.w * 4, Math.max(destino.w / 400, c.w * f))
      return w / c.w
    },
    [destino],
  )
  const zoomBoton = (f: number) => ir(escalar(actual.current, limitar(actual.current, f)))
  const encuadrar = () => ir(destino)
  // el botón de encuadre de la barra del visor también encuadra la planta
  const pedidos = useEncuadrePlanta((s) => s.n)
  const ultimoPedido = useRef(pedidos)
  useEffect(() => {
    if (pedidos === ultimoPedido.current) return
    ultimoPedido.current = pedidos
    ir(destino)
  }, [pedidos, ir, destino])
  const arrastre = useRef<{ id: number; x: number; y: number; movido: boolean } | null>(null)
  const recienArrastrado = useRef(false)
  // la rueda va con un listener nativo (no pasivo) para que no desplace la página
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const rueda = (e: WheelEvent) => {
      e.preventDefault()
      const m = svg.getScreenCTM()
      if (!m) return
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1)
      const c = actual.current
      poner(escalar(c, limitar(c, Math.exp(delta * 0.0015)), p.x, -p.y))
    }
    svg.addEventListener('wheel', rueda, { passive: false })
    return () => svg.removeEventListener('wheel', rueda)
  }, [actual, poner, limitar])

  /** Punto del modelo bajo el puntero. */
  const aModelo = (cx: number, cy: number) => {
    const svg = svgRef.current
    const m = svg?.getScreenCTM()
    if (!svg || !m) return null
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse())
    return { x: p.x, y: -p.y }
  }
  /** Edificio bajo un punto del conjunto: el espacio más alto que lo contiene, o la base más chica y su edificio más cercano. */
  const edificioEn = (x: number, y: number): string | null => {
    for (let i = todas.length - 1; i >= 0; i--) if (enTris(x, y, todas[i].tris)) return todas[i].edificio
    const b = [...conEspacios].filter((b) => pointInPolygon(x, y, b.outline!.pts)).sort((p, q) => Math.abs(polygonArea(p.outline!.pts)) - Math.abs(polygonArea(q.outline!.pts)))[0]
    if (!b) return null
    const ns = nombresDe(b)
    let mejor: string | null = null
    let d = Infinity
    for (const n of ns) {
      const c = etiquetas.get(n)
      if (!c) continue
      const dd = (c.x - x) ** 2 + (c.y - y) ** 2
      if (dd < d) (d = dd), (mejor = n)
    }
    return mejor
  }

  /** ¿El punto cae dentro de la huella (su caja, con pasillos y patios) de algún edificio aislado? */
  const enAislados = (x: number, y: number) => cajasFoco.some((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)

  const i = foco ? edificios.indexOf(foco) : -1
  const mover = (paso: number) => {
    if (!edificios.length) return
    const n = i < 0 ? (paso > 0 ? 0 : edificios.length - 1) : (i + paso + edificios.length) % edificios.length
    enfocar(edificios[n])
  }

  const fuente = caja.w / 75
  const nivelEtiqueta = niveles.find(([n]) => n === nivel)?.[1].et

  // capa «Empleados» (color por «Personas»): banda con el total del nivel de cada edificio aislado, conteo pintado en los
  // espacios con personas ubicadas y chip con las del nivel que no tienen espacio
  const conPersonas = colorBy === 'personas' && !resaltado
  const resumenPersonas = useMemo(() => (conPersonas ? resumenNiveles(pr.spaces, pr.people, grupos) : null), [conPersonas, pr, grupos])
  const bandas = resumenPersonas && nivel ? focos.flatMap((e) => resumenPersonas.get(`${e}|${nivel}`) ?? []) : []
  const sinUbicar = bandas.reduce((t, r) => t + r.total - r.granular, 0)

  return (
    <div
      className="flex h-full flex-col bg-panel-sunken outline-none"
      tabIndex={0}
      aria-label="Visor de plantas. Rueda o + y −: acercar y alejar; arrastrar: mover; 0: encuadrar. Flechas izquierda y derecha: edificio anterior o siguiente; Retroceso: planta de conjunto."
      onKeyDown={(e) => {
        if (e.key === '+' || e.key === '=') zoomBoton(1 / 1.5)
        else if (e.key === '-' || e.key === '_') zoomBoton(1.5)
        else if (e.key === '0') encuadrar()
        else if (e.key === 'ArrowRight') mover(1)
        else if (e.key === 'ArrowLeft') mover(-1)
        else if (e.key === 'Backspace' && enfocado) enfocar(null)
        else return
        e.preventDefault()
      }}
    >
      <div className="flex flex-col gap-2 px-3 pb-1 pt-2.5">
        {enfocado ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {niveles.length > 0 && (
              <Segmented
                label="Nivel"
                size="sm"
                wrap
                value={nivel ?? ''}
                onChange={(n) => set({ planta: { edificio: foco ?? planta.edificio, nivel: n }, filtros: { ...filtros, nivel: [n] } })}
                options={niveles.map(([n, { et }]) => ({ value: n, label: et === n ? n : `${n} · ${et}` }))}
              />
            )}
            <span className="num text-caption text-ink-secondary">
              {focos.length > 1 && `${focos.map(nombreEdificio).join(' + ')} · `}
              {delNivel.length} espacios · {fmt(delNivel.reduce((t, s) => t + (s.cuentaArea ? s.area : 0), 0))} m² · {fmt(delNivel.reduce((t, s) => t + s.puestos, 0))} puestos
            </span>
          </div>
        ) : null}
        {bandas.map((r) => (
          <BandaNivel key={r.clave} r={r} />
        ))}
      </div>

      <div className="relative min-h-0 flex-1" onPointerLeave={() => setHover(null)}>
        <svg
          ref={svgRef}
          role="img"
          aria-label={enfocado ? `Planta de ${focos.map(nombreEdificio).join(' y ')}, ${nivelEtiqueta ?? ''}` : 'Planta de conjunto del campus'}
          className={`h-full w-full ${enfocado ? '' : 'cursor-pointer'}`}
          viewBox={`${caja.x} ${-(caja.y + caja.h)} ${caja.w} ${caja.h}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => {
            if (e.button !== 0 || e.pointerType === 'touch') return
            arrastre.current = { id: e.pointerId, x: e.clientX, y: e.clientY, movido: false }
          }}
          onPointerUp={(e) => {
            const a = arrastre.current
            arrastre.current = null
            recienArrastrado.current = !!a?.movido
            if (a?.movido && e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
          }}
          onClick={(e) => {
            // el clic que termina un arrastre no elige nada
            if (recienArrastrado.current) {
              recienArrastrado.current = false
              return
            }
            const p = aModelo(e.clientX, e.clientY)
            const multi = e.shiftKey || e.ctrlKey || e.metaKey
            if (enfocado && p && !multi) {
              // dentro de la huella: solo se suelta el espacio elegido; afuera: vuelve al conjunto
              if (enAislados(p.x, p.y)) set({ seleccion: null })
              else enfocar(null)
              return
            }
            const ed = p && edificioEn(p.x, p.y)
            if (ed) multi ? useMulti.getState().alternar(ed) : enfocar(ed)
          }}
          onPointerMove={(e) => {
            const a = arrastre.current
            if (a && a.id === e.pointerId) {
              if (!a.movido && Math.hypot(e.clientX - a.x, e.clientY - a.y) > 4) {
                a.movido = true
                e.currentTarget.setPointerCapture(e.pointerId)
                setHover(null)
              }
              if (a.movido) {
                const m = e.currentTarget.getScreenCTM()
                if (m) {
                  const c = actual.current
                  poner({ ...c, x: c.x - (e.clientX - a.x) / m.a, y: c.y + (e.clientY - a.y) / m.d })
                }
                a.x = e.clientX
                a.y = e.clientY
                return
              }
            }
            if (enfocado) return
            const p = aModelo(e.clientX, e.clientY)
            const ed = p && edificioEn(p.x, p.y)
            const r = e.currentTarget.getBoundingClientRect()
            setHover(ed ? { tipo: 'edificio', e: ed, x: e.clientX - r.left, y: e.clientY - r.top } : null)
          }}
        >
          {trazosContexto && <CapasContexto d={trazosContexto} u={u} />}
          {!enfocado ? (
            <>
              {contexto.map((b, k) => (
                <path key={`c${k}`} d={P(b.outline!.pts)} fill="none" stroke="var(--ink-tertiary)" strokeWidth={u * 1.2} strokeDasharray={`${u * 6} ${u * 4}`} />
              ))}
              {conEspacios.map((b, k) => {
                const c = edificioVar(nombresDe(b)[0] ?? '')
                const activo = (hover?.tipo === 'edificio' && nombresDe(b).includes(hover.e)) || nombresDe(b).some((n) => pendientes.includes(n))
                return (
                  <path
                    key={`b${k}`}
                    d={P(b.outline!.pts)}
                    fill={porColor ? c : 'var(--panel)'}
                    fillOpacity={porColor ? 0.16 : 1}
                    stroke={porColor ? c : activo ? 'var(--ink)' : 'var(--ink-secondary)'}
                    strokeWidth={u * (activo ? 3 : 1.6)}
                  />
                )
              })}
              {/* en Recorridos la planta es el plano de sitio neutro: el color solo significa minutos */}
              {todas.map((s) =>
                tab === 'recorridos' ? (
                  <path key={s.guid} d={triPath(s.tris)} fill="var(--fill)" stroke="var(--fill)" strokeWidth={u * 0.3} opacity={0.55} />
                ) : (
                  <path
                    key={s.guid}
                    d={triPath(s.tris)}
                    fill={visibles.has(s.i) || !porLeyenda ? colorDe(s) : 'var(--fill)'}
                    stroke={visibles.has(s.i) || !porLeyenda ? colorDe(s) : 'var(--fill)'}
                    strokeWidth={u * 0.3}
                    opacity={visibles.has(s.i) ? (hover?.tipo === 'edificio' && hover.e !== s.edificio ? 0.55 : 0.95) : porLeyenda ? 0.5 : 0.16}
                  />
                ),
              )}
              {tab !== 'recorridos' && [...etiquetas.entries()].map(([e, c]) => (
                <text
                  key={`l${e}`}
                  x={c.x}
                  y={-c.y}
                  fontSize={fuente * 1.1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="var(--ink)"
                  pointerEvents="none"
                  style={{ paintOrder: 'stroke', stroke: 'var(--panel)', strokeWidth: fuente / 3.5, strokeLinejoin: 'round', fontWeight: 600 }}
                >
                  {nombreEdificio(e)}
                </text>
              ))}
              {tab === 'recorridos' && <Recorridos2D u={u} fuente={fuente} />}
            </>
          ) : (
            <>
              {baseFoco.map((b, k) => (
                <path
                  key={`b${k}`}
                  d={P(b.outline!.pts)}
                  fill="var(--panel)"
                  stroke={porColor ? edificioVar(nombresDe(b).find((n) => focos.includes(n)) ?? '') : 'var(--ink-secondary)'}
                  strokeWidth={u * (porColor ? 2.4 : 1.6)}
                />
              ))}
              {delNivel.map((s) => {
                const on = visibles.has(s.i)
                return (
                  <g
                    key={s.guid}
                    onClick={(e) => {
                      e.stopPropagation()
                      set({ seleccion: s.guid })
                    }}
                    onPointerMove={(e) => {
                      const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
                      setHover({ tipo: 'espacio', s, x: e.clientX - r.left, y: e.clientY - r.top })
                    }}
                    className="cursor-pointer"
                  >
                    <path d={triPath(s.tris)} fill={on || !porLeyenda ? colorDe(s) : 'var(--fill)'} opacity={on ? 0.92 : porLeyenda ? 0.5 : 0.18} stroke={on || !porLeyenda ? colorDe(s) : 'var(--fill)'} strokeWidth={u * 0.3} />
                    <path d={edgePath(s.edges)} fill="none" stroke="var(--panel)" strokeWidth={u} />
                  </g>
                )
              })}
              {trazosPlanta && <CapasPlanta d={trazosPlanta} u={u} />}
              {delNivel
                .filter((s) => s.guid === seleccion)
                .map((s) => (
                  <path key="sel" d={edgePath(s.edges)} fill="none" stroke="var(--ink)" strokeWidth={u * 3} pointerEvents="none" />
                ))}
              {delNivel
                .filter((s) => s.area > 18 || (conPersonas && s.nCuarto > 0))
                .map((s) => {
                  const [cx, cy] = trisCentroid(s.tris)
                  // con «Personas», el conteo de personas ubicadas en el espacio en vez de su ID
                  const cuenta = conPersonas && s.nCuarto > 0
                  return (
                    <text
                      key={`t${s.guid}`}
                      x={cx}
                      y={-cy}
                      fontSize={fuente * 0.8}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="var(--ink)"
                      pointerEvents="none"
                      style={{ paintOrder: 'stroke', stroke: 'var(--panel)', strokeWidth: fuente / 6, fontWeight: cuenta ? 700 : 500 }}
                    >
                      {cuenta ? fmt(s.nCuarto) : s.id}
                    </text>
                  )
                })}
            </>
          )}
        </svg>
        {hover && (
          <div role="tooltip" className="glass pointer-events-none absolute z-10 max-w-[260px] px-3 py-2 text-caption" style={{ left: hover.x + 14, top: hover.y + 14 }}>
            {hover.tipo === 'espacio' ? (
              <>
                <div className="text-label font-semibold">
                  {hover.s.id} · {hover.s.nombre}
                </div>
                <div className="text-ink-secondary">
                  {hover.s.categoria} · {fmt(hover.s.area, 1)} m² · {hover.s.puestos} puestos · {hover.s.nCuarto} personas
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-label font-semibold">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: edificioVar(hover.e) }} />
                  {nombreEdificio(hover.e)}
                </div>
                {(() => {
                  const r = resumen.get(hover.e)
                  return r ? (
                    <div className="num text-ink-secondary">
                      {fmt(r.espacios)} espacios · {fmt(r.area)} m² · {fmt(r.puestos)} puestos · {fmt(r.personas)} personas
                    </div>
                  ) : (
                    <div className="text-ink-secondary">Sin espacios con los filtros actuales</div>
                  )
                })()}
                <div className="text-ink-secondary">Clic: ver solo este edificio</div>
              </>
            )}
          </div>
        )}
        {enfocado && conPersonas && <ChipSinUbicar n={sinUbicar} />}
        {enfocado && !delNivel.length && <p className="absolute inset-0 grid place-items-center text-body text-ink-secondary">Sin espacios en este nivel.</p>}
        <div className="glass absolute left-3 top-3 z-10 flex flex-col p-0.5" role="group" aria-label="Zoom de la planta">
          {(
            [
              ['Acercar (+)', 'plus', () => zoomBoton(1 / 1.5)],
              ['Alejar (−)', 'minus', () => zoomBoton(1.5)],
              ['Encuadrar (0)', 'frame', encuadrar],
            ] as const
          ).map(([t, icono, fn]) => (
            <button key={icono} onClick={fn} aria-label={t} title={t} className="pressable grid h-[30px] w-[30px] place-items-center rounded-control hover:bg-hover">
              <Icon name={icono} size={16} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

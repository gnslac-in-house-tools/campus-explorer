// Visor 3D (React Three Fiber). Z hacia arriba, como Rhino. Los espacios son una sola malla con colores por vértice;
// los edificios, su base del DWG extruida en vidrio gris; los contornos sin espacios, una línea de contexto en el piso;
// y el plano de conjunto en el piso. Las plantas arquitectónicas (DWG de cada edificio) solo van en la planta 2D.
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { edificioFoco, useApp } from '../../state/store.ts'
import { useLeyendaFiltro, useVista, useVrFoco } from '../../state/derived.ts'
import { colorResaltado, cssColor, edificioVar, esquema, nombreEdificio } from '../colors.ts'
import { contornoEspacio, envolvente, extraSep, lineaCerrada, lineasContexto, mallaEspacios, zDe } from './geometry3d.ts'
import { useTema } from '../theme.ts'
import { useMulti } from '../../state/multiEdificio.ts'
import type { Building, Space } from '../../engine/types.ts'
import type { Planta } from '../../io/plantas.ts'
import { fmt } from '../../engine/format.ts'
import { EtiquetaNivel3D } from '../nivel/EtiquetaNivel3D.tsx'
import { HORIZONTE, orbitaDe, puenteOrbita } from './cuboVista.ts'
import { CuboVista } from './CuboVista.tsx'
import { Recorridos3D } from './Recorridos3D.tsx'

THREE.Object3D.DEFAULT_UP.set(0, 0, 1)

const col = (v: string) => new THREE.Color(cssColor(v))

export function Viewport3D() {
  const v = useVista()
  const [hover, setHover] = useState<{ s: Space; x: number; y: number } | null>(null)
  const tema = useTema((s) => s.tema)
  const bg = useMemo(() => cssColor('var(--scene-bg)'), [tema])
  return (
    <div className="relative h-full w-full" onPointerLeave={() => setHover(null)}>
      <Canvas
        key={tema}
        dpr={[1, 2]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ fov: 32, near: 1, far: 20000, position: [-320, -420, 330] }}
        onPointerMissed={(e) => (clicFuera.actual ? clicFuera.actual(e) : useApp.getState().set({ seleccion: null }))}
        aria-label="Modelo 3D del campus"
      >
        <color attach="background" args={[bg]} />
        <hemisphereLight args={['#ffffff', '#d9d9d9', 2.2]} />
        <directionalLight position={[-200, -300, 500]} intensity={1.1} />
        <Escena vista={v} onHover={setHover} />
      </Canvas>
      <CuboVista />
      {hover && (
        <div
          role="tooltip"
          className="glass pointer-events-none absolute z-10 max-w-[280px] px-3 py-2 text-caption shadow-glass"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          <div className="text-label font-semibold">
            {hover.s.id} · {hover.s.nombre}
          </div>
          <div className="text-ink-secondary">
            {hover.s.categoria} · {fmt(hover.s.area, 1)} m² · {hover.s.puestos} puestos · {hover.s.nCuarto} personas
          </div>
          <div className="text-ink-secondary">
            {nombreEdificio(hover.s.edificio)} · {hover.s.nivelEtiqueta} · {hover.s.vicerrectoria || '—'}
          </div>
        </div>
      )}
    </div>
  )
}

/** Qué hace un clic en el vacío del 3D (lo define la escena, que conoce la cámara y las huellas). */
const clicFuera: { actual: ((e: MouseEvent) => void) | null } = { actual: null }

function Escena({ vista, onHover }: { vista: ReturnType<typeof useVista>; onHover: (h: { s: Space; x: number; y: number } | null) => void }) {
  const { pr, visibles, grupos } = vista
  const colorBy = useApp((s) => s.colorBy)
  const sep = useApp((s) => s.separar)
  const ocultar = useApp((s) => s.ocultar)
  const seleccion = useApp((s) => s.seleccion)
  const params = useApp((s) => s.params)
  const resaltado = useApp((s) => s.resaltado)
  const foco = useApp((s) => edificioFoco(s.filtros))
  // edificios filtrados: se aíslan y la cámara los encuadra (uno o varios, aunque estén lejos); sin filtro, el conjunto
  const focos = useApp((s) => s.filtros.edificio)
  const clave = focos.join('|')
  // Shift abajo: los demás edificios se ven atenuados (para poder picarlos) y los picados, completos
  const tecla = useMulti((s) => s.tecla)
  const pendientes = useMulti((s) => s.pendientes)
  const tema = useTema((s) => s.tema)

  useEffect(() => {
    useEncuadre.getState().pedir(encuadreDe(clave ? clave.split('|') : []))
  }, [clave])

  const vrFoco = useVrFoco()
  const esq = useMemo(() => esquema(colorBy, pr.spaces, pr.people, params, vrFoco), [colorBy, pr, params, vrFoco])
  // con un color elegido en la leyenda, lo demás casi desaparece (sin su color) para que lo elegido resalte
  const porLeyenda = !!useLeyendaFiltro()
  // con un filtro que deja fuera espacios de lo que se dibuja, el contexto (plantas, suelo, bases y envolventes) se
  // apaga más, para que lo aislado resalte
  const atenuar = useMemo(() => pr.spaces.some((s) => (!focos.length || focos.includes(s.edificio)) && !visibles.has(s.i)), [pr, focos, visibles])
  const malla = useMemo(() => {
    const fondo = col('var(--scene-bg)')
    // fuera de la leyenda: un gris sin tono, apenas sobre el fondo (atenuar el color dejaba ver su tinte)
    const apagado = col('var(--fill)').lerp(fondo, 0.6)
    const cache = new Map<string, THREE.Color>()
    const c = (k: string) => {
      let x = cache.get(k)
      if (!x) cache.set(k, (x = col(k)))
      return x
    }
    return mallaEspacios(
      pr.spaces,
      (s) => {
        // aislado: los espacios de los demás edificios no se dibujan
        // vista previa del asistente de liga: verde ligado, rojo sin fila, gris el resto
        const base = c(resaltado ? colorResaltado(resaltado, s.guid) : esq.color(s))
        if (pendientes.includes(s.edificio)) return base
        if (tecla && (focos.length || pendientes.length) && !focos.includes(s.edificio)) return base.clone().lerp(fondo, 0.94)
        if (focos.length && !focos.includes(s.edificio)) return null
        if (visibles.has(s.i)) return base
        return ocultar ? null : porLeyenda ? apagado : base.clone().lerp(fondo, 0.86)
      },
      sep,
    )
    // tema: los colores CSS cambian con él
  }, [pr, esq, visibles, ocultar, sep, tema, focos, tecla, pendientes, resaltado, porLeyenda])
  useEffect(() => () => (malla.geo.dispose(), malla.aristas.dispose()), [malla])

  const edificios = useMemo(
    () =>
      pr.buildings
        .map((b) => {
          const nombres = b.nombre.split(' · ').filter(Boolean)
          // con foco, los demás edificios quedan como su base en el piso (contexto)
          const activo = b.espacios > 0 && (!focos.length || nombres.some((n) => focos.includes(n) || pendientes.includes(n)))
          return {
            nombres,
            g: activo ? envolvente(b, extraSep(b, pr.spaces, sep)) : null,
            ctx: !activo && b.outline ? lineaCerrada(b.outline.pts, b.outline.z) : null,
          }
        })
        .filter((x) => x.g || x.ctx),
    [pr, sep, focos, pendientes],
  )
  useEffect(() => () => edificios.forEach((x) => (x.g?.solido.dispose(), x.g?.lineas.dispose(), x.ctx?.dispose())), [edificios])

  // las plantas arquitectónicas (DWG) no se dibujan en el 3D (solo en la planta 2D); sirven para encuadrar un edificio
  const plantas = pr.plantas

  // el plano de conjunto (vialidades, banquetas, edificios vecinos…) en el piso, bajo las bases
  const contexto = useApp((s) => s.data?.contexto)
  // el piso: lo más bajo de las bases y los espacios
  const zSuelo = useMemo(() => {
    let z = Infinity
    for (const b of pr.buildings) if (b.outline) z = Math.min(z, b.outline.z)
    for (const s of pr.spaces) z = Math.min(z, s.z0)
    return isFinite(z) ? z : 0
  }, [pr])
  const contextoGeo = useMemo(() => (contexto ? lineasContexto(contexto, zSuelo - 0.1) : null), [contexto, zSuelo])
  const tab = useApp((s) => s.tab)
  useEffect(() => () => contextoGeo?.dispose(), [contextoGeo])

  // el volumen de cada edificio aislado (la caja de sus espacios): un clic que no lo toca es «fuera del edificio». Solo
  // los espacios: la cámara encuadra también la planta y la base, y con ellas casi cualquier clic caería dentro
  const { camera, gl } = useThree()
  const cajasFoco = useMemo(
    () =>
      focos.map((e) => {
        const b = new THREE.Box3()
        const v = new THREE.Vector3()
        for (const s of pr.spaces)
          if (s.edificio === e)
            for (let i = 0; i + 1 < s.tris.length; i += 2) b.expandByPoint(v.set(s.tris[i], s.tris[i + 1], zDe(s, sep))).expandByPoint(v.set(s.tris[i], s.tris[i + 1], zDe(s, sep) + s.h))
        return b.isEmpty() ? b : b.expandByScalar(1)
      }),
    [pr, focos, sep],
  )
  // clic en el vacío: fuera de la huella de los aislados, de vuelta al conjunto; dentro, se suelta el espacio y la
  // cámara regresa al edificio (espacio → edificio → conjunto, igual que en la planta)
  useEffect(() => {
    clicFuera.actual = (e) => {
      if (e.shiftKey || e.ctrlKey || e.metaKey) return
      const st = useApp.getState()
      const r = gl.domElement.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
      if (focos.length && !cajasFoco.some((b) => !b.isEmpty() && ray.ray.intersectsBox(b))) {
        st.set({ seleccion: null })
        st.enfocar(null)
        return
      }
      if (!st.seleccion) return
      st.set({ seleccion: null })
      if (focos.length) useEncuadre.getState().pedir(encuadreDe(focos))
    }
    return () => {
      clicFuera.actual = null
    }
  }, [cajasFoco, focos, camera, gl])

  // capa «Empleados»: el total de cada nivel sobre su losa (solo los niveles con espacios visibles)
  const conEtiquetas = colorBy === 'personas' && !resaltado && tab !== 'recorridos'
  // Recorridos: el modelo queda neutro (el color solo significa minutos en la red)
  const neutro = tab === 'recorridos'
  const dibujado = useCallback((s: Space) => visibles.has(s.i) && (!focos.length || focos.includes(s.edificio)), [visibles, focos])

  const sel = seleccion ? pr.spaces.find((s) => s.guid === seleccion) : null
  const selGeo = useMemo(() => (sel ? contornoEspacio(sel, sep) : null), [sel, sep])

  const ink = cssColor('var(--scene-outline)')
  const edge = cssColor('var(--ink-tertiary)')
  const bld = cssColor('var(--scene-building)')

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    const f = e.faceIndex
    if (f == null) return null
    const i = malla.triEspacio[f]
    return i == null ? null : pr.spaces[i]
  }

  return (
    <>
      <mesh
        geometry={malla.geo}
        onClick={(e) => {
          e.stopPropagation()
          const s = pick(e)
          // Shift (o Ctrl/⌘) + clic: junta o suelta ese edificio entre los aislados
          if (s && (e.nativeEvent.shiftKey || e.nativeEvent.ctrlKey || e.nativeEvent.metaKey)) return useMulti.getState().alternar(s.edificio)
          if (!s) return
          const st = useApp.getState()
          // primer clic: encuadra y aísla el edificio; ya aislado, el segundo elige el espacio y hace zoom a él
          if (!st.filtros.edificio.includes(s.edificio)) return st.enfocar(s.edificio)
          st.set(s.edificio === foco ? { seleccion: s.guid, planta: { edificio: s.edificio, nivel: s.nivel } } : { seleccion: s.guid })
          useEncuadre.getState().pedir({ tipo: 'espacio', key: s.guid })
        }}
        onPointerMove={(e) => {
          e.stopPropagation()
          const s = pick(e)
          onHover(s ? { s, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY } : null)
        }}
        onPointerOut={() => onHover(null)}
      >
        {neutro ? (
          <meshStandardMaterial key="neutro" color={cssColor('var(--scene-building)')} transparent opacity={0.5} flatShading side={THREE.DoubleSide} roughness={0.85} metalness={0} />
        ) : (
          <meshStandardMaterial key="color" vertexColors flatShading side={THREE.DoubleSide} roughness={0.85} metalness={0} />
        )}
      </mesh>
      <lineSegments geometry={malla.aristas}>
        <lineBasicMaterial color={edge} transparent opacity={atenuar ? 0.2 : 0.35} />
      </lineSegments>
      {edificios.map(({ g, ctx, nombres }, i) => {
        // Color por edificio: la envolvente completa (sólido y contorno) toma el color del edificio
        const cb = colorBy === 'edificio' ? cssColor(edificioVar(nombres[0] ?? '')) : null
        return (
        <group key={i}>
          {g && (
            <>
              <mesh geometry={g.solido} raycast={() => null} renderOrder={2}>
                <meshStandardMaterial color={cb ?? bld} transparent opacity={(cb ? 0.3 : 0.16) * (atenuar ? 0.4 : 1)} depthWrite={false} side={THREE.DoubleSide} />
              </mesh>
              <lineSegments geometry={g.lineas} raycast={() => null}>
                <lineBasicMaterial color={cb ?? edge} transparent opacity={(cb ? 0.95 : 0.7) * (atenuar ? 0.4 : 1)} />
              </lineSegments>
            </>
          )}
          {ctx && (
            <lineSegments geometry={ctx} raycast={() => null}>
              <lineBasicMaterial color={edge} transparent opacity={atenuar ? 0.15 : 0.45} />
            </lineSegments>
          )}
        </group>
        )
      })}
      {contextoGeo && (
        <lineSegments geometry={contextoGeo} raycast={() => null}>
          <lineBasicMaterial color={edge} transparent opacity={atenuar ? 0.1 : 0.28} />
        </lineSegments>
      )}
      {selGeo && (
        <lineSegments geometry={selGeo} renderOrder={5}>
          <lineBasicMaterial color={ink} depthTest={false} />
        </lineSegments>
      )}
      {tab === 'recorridos' && <Recorridos3D z={zSuelo} />}
      {conEtiquetas && <EtiquetaNivel3D spaces={pr.spaces} people={pr.people} grupos={grupos} dibujado={dibujado} sep={sep} />}
      <Camara spaces={pr.spaces} visibles={visibles} buildings={pr.buildings} plantas={plantas} sep={sep} />
    </>
  )
}

/** Encuadre de la cámara y vuelo al espacio o edificio seleccionado; los ángulos van y vienen del cubito de vistas. */
function Camara({ spaces, visibles, buildings, plantas, sep }: { spaces: Space[]; visibles: Set<number>; buildings: Building[]; plantas: Planta[]; sep: number }) {
  const { camera, size } = useThree()
  const ctl = useRef<OrbitControlsImpl>(null)
  const vista = useApp((s) => s.vista)
  const encuadre = useEncuadre((s) => s.n)
  const objetivo = useEncuadre((s) => s.objetivo)

  // la cámara se mueve solo con Encuadrar, al cambiar de vista o al pedir un edificio/espacio; no al filtrar ni al
  // cambiar un parámetro: los espacios y la separación se leen de refs
  const datos = useRef({ spaces, visibles, buildings, plantas, sep, aspecto: 1 })
  datos.current = { spaces, visibles, buildings, plantas, sep, aspecto: size.width / Math.max(size.height, 1) }

  useEffect(() => {
    const c = ctl.current
    const { spaces, visibles, buildings, plantas, sep, aspecto } = datos.current
    const set = objetivo
      ? spaces.filter((s) =>
          objetivo.tipo === 'visibles' ? visibles.has(s.i) : objetivo.tipo === 'espacio' ? s.guid === objetivo.key : objetivo.tipo === 'edificios' ? objetivo.keys.includes(s.edificio) : s.edificio === objetivo.key,
        )
      : spaces
    const caja = new THREE.Box3()
    const v = new THREE.Vector3()
    for (const s of set.length ? set : spaces)
      for (let i = 0; i + 1 < s.tris.length; i += 2) {
        caja.expandByPoint(v.set(s.tris[i], s.tris[i + 1], zDe(s, sep)))
        caja.expandByPoint(v.set(s.tris[i], s.tris[i + 1], zDe(s, sep) + s.h))
      }
    // un edificio (o varios): su huella completa (la base y las plantas arquitectónicas), aunque tenga pocos espacios
    // modelados
    const claves = objetivo?.tipo === 'edificios' ? objetivo.keys : objetivo?.tipo === 'edificio' ? [objetivo.key] : []
    for (const b of buildings) {
      // solo las bases de esos edificios (una base compartida con un vecino agrandaría el encuadre de más)
      const ns = b.nombre.split(' · ').filter(Boolean)
      if (!b.outline || !ns.length || !ns.every((n) => claves.includes(n))) continue
      for (let i = 0; i + 1 < b.outline.pts.length; i += 2) caja.expandByPoint(v.set(b.outline.pts[i], b.outline.pts[i + 1], b.z0))
    }
    for (const p of plantas) {
      if (!claves.includes(p.edificio)) continue
      const z = caja.isEmpty() ? 0 : caja.min.z
      for (const v4 of Object.values(p.capas)) for (let i = 0; i < v4.length; i += 2) caja.expandByPoint(v.set(v4[i], v4[i + 1], z))
    }
    if (!c || caja.isEmpty()) return
    // un espacio: al menos 18 m alrededor, para verlo en su contexto (un cuarto chico no llena la pantalla)
    if (objetivo?.tipo === 'espacio' || objetivo?.tipo === 'visibles') {
      const m = caja.getCenter(new THREE.Vector3())
      caja.expandByPoint(v.set(m.x - 9, m.y - 9, caja.min.z)).expandByPoint(v.set(m.x + 9, m.y + 9, caja.max.z))
    }
    const centro = caja.getCenter(new THREE.Vector3())
    // distancia exacta para que las 8 esquinas de la caja quepan en el visor desde esta dirección, con su proporción
    // (en pantalla dividida el 3D es más alto que ancho)
    const dir = new THREE.Vector3(-0.55, -0.75, 0.62).normalize()
    const persp = camera as THREE.PerspectiveCamera
    const tv = Math.tan(((persp.fov ?? 32) * Math.PI) / 360)
    const th = tv * aspecto
    const adelante = dir.clone().negate()
    const derecha = new THREE.Vector3().crossVectors(adelante, new THREE.Vector3(0, 0, 1)).normalize()
    const arriba = new THREE.Vector3().crossVectors(derecha, adelante)
    // la distancia para que quepan las 8 esquinas, y luego se recentra en lo que se ve proyectado (en perspectiva, lo
    // cercano se ve más grande y el centro de la caja no queda al centro de la pantalla)
    const esquinas: THREE.Vector3[] = []
    for (const x of [caja.min.x, caja.max.x]) for (const y of [caja.min.y, caja.max.y]) for (const z of [caja.min.z, caja.max.z]) esquinas.push(new THREE.Vector3(x, y, z))
    let d = 10
    for (let it = 0; it < 4; it++) {
      d = 10
      for (const q of esquinas) {
        const p = v.copy(q).sub(centro)
        const prof = p.dot(adelante)
        d = Math.max(d, Math.abs(p.dot(derecha)) / th - prof, Math.abs(p.dot(arriba)) / tv - prof)
      }
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const q of esquinas) {
        const p = v.copy(q).sub(centro)
        const z = d + p.dot(adelante)
        const sx = p.dot(derecha) / (z * th), sy = p.dot(arriba) / (z * tv)
        ;[x0, x1, y0, y1] = [Math.min(x0, sx), Math.max(x1, sx), Math.min(y0, sy), Math.max(y1, sy)]
      }
      centro.addScaledVector(derecha, ((x0 + x1) / 2) * d * th).addScaledVector(arriba, ((y0 + y1) / 2) * d * tv)
    }
    // varios edificios lejanos: más aire, para que ninguno quede bajo la leyenda o los controles
    d *= objetivo?.tipo === 'edificios' ? 1.22 : objetivo?.tipo === 'espacio' ? 1.2 : 1.12
    const desde = camera.position.clone()
    const hacia = centro.clone().add(dir.multiplyScalar(d))
    const t0 = c.target.clone()
    const inicio = performance.now()
    let raf = 0
    const paso = () => {
      const k = Math.min(1, (performance.now() - inicio) / 450)
      const e = 1 - Math.pow(1 - k, 3)
      camera.position.lerpVectors(desde, hacia, e)
      c.target.lerpVectors(t0, centro, e)
      c.update()
      if (k < 1) raf = requestAnimationFrame(paso)
    }
    paso()
    return () => cancelAnimationFrame(raf)
  }, [encuadre, objetivo, vista, camera])

  // el cubito de vistas: oye los ángulos de la cámara y gira con estos controles
  useEffect(() => {
    const c = ctl.current
    if (!c) return
    const decir = () => puenteOrbita.publicar({ azimut: c.getAzimuthalAngle(), polar: c.getPolarAngle() })
    c.addEventListener('change', decir)
    decir()
    puenteOrbita.registrar(orbitaDe(c))
    return () => {
      c.removeEventListener('change', decir)
      puenteOrbita.registrar(null)
    }
  }, [])

  return (
    <OrbitControls
      ref={ctl}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      maxPolarAngle={HORIZONTE}
      minPolarAngle={0}
      screenSpacePanning
    />
  )
}

/* ---------- encuadre: quién pide mover la cámara ---------- */
interface Encuadre {
  n: number
  /** visibles: los espacios que dejan los filtros (p. ej., un tipo de espacio elegido en Stats). */
  objetivo: { tipo: 'edificio' | 'espacio'; key: string } | { tipo: 'edificios'; keys: string[] } | { tipo: 'visibles' } | null
  pedir: (o: Encuadre['objetivo']) => void
}
/** Qué encuadrar para unos edificios filtrados: uno, varios o (sin filtro) el conjunto. */
export const encuadreDe = (edificios: string[]): Encuadre['objetivo'] =>
  edificios.length === 1 ? { tipo: 'edificio', key: edificios[0] } : edificios.length ? { tipo: 'edificios', keys: edificios } : null

export const useEncuadre = create<Encuadre>((set) => ({
  n: 0,
  objetivo: null,
  pedir: (objetivo) => set((s) => ({ n: s.n + 1, objetivo })),
}))

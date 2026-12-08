// El cubito de vistas, arriba a la derecha del 3D: muestra cómo está girado el modelo, se arrastra para girarlo y un clic
// en una cara mira desde ese lado (Planta = desde arriba). Discreto: casi transparente hasta pasar el puntero. Se dibuja
// con CSS 3D fuera del lienzo y gira la cámara por `puenteOrbita` (cuboVista.ts), como el de gfit.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { CARAS, angulosDeCara, puenteOrbita, transformCubo, type Cara, type Orbita } from './cuboVista.ts'

/** px: la mitad del lado del cubo. */
const MITAD = 15
/** Radianes de giro por px de arrastre. */
const GIRO = 0.012
/** px: si se mueve menos, es un clic en una cara. */
const ARRASTRE = 4

const poner = (giro: string) => `${giro} translateZ(${MITAD}px)`
const LUGAR: Record<Cara | 'abajo', string> = {
  sur: poner(''),
  norte: poner('rotateY(180deg)'),
  este: poner('rotateY(90deg)'),
  oeste: poner('rotateY(-90deg)'),
  arriba: poner('rotateX(90deg)'),
  abajo: poner('rotateX(-90deg)'),
}

const CARA =
  'absolute inset-0 grid place-items-center border border-separator bg-[color-mix(in_srgb,var(--panel)_80%,transparent)] text-[0.5rem] font-medium uppercase tracking-wide text-ink-secondary [backface-visibility:hidden]'

export function CuboVista() {
  const cubo = useRef<HTMLDivElement>(null)
  const [orbita, setOrbita] = useState<Orbita | null>(() => puenteOrbita.actual())
  useEffect(() => puenteOrbita.vigilar(setOrbita), [])
  // el cubo gira con la cámara: su estilo se pone al llegar los ángulos, sin volver a pintar React
  useEffect(
    () =>
      puenteOrbita.oir((a) => {
        if (cubo.current) cubo.current.style.transform = transformCubo(a)
      }),
    [],
  )
  const presion = useRef<{ x: number; y: number; arrastrado: boolean } | null>(null)
  /** La última presión fue un arrastre: el clic que la termina no es de una cara. */
  const arrastrado = useRef(false)

  const bajar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !orbita) return
    presion.current = { x: e.clientX, y: e.clientY, arrastrado: false }
    arrastrado.current = false
  }
  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const p = presion.current
    if (!p || !orbita) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    if (!p.arrastrado) {
      if (Math.hypot(dx, dy) < ARRASTRE) return
      p.arrastrado = true
      arrastrado.current = true
      orbita.tomar()
      e.preventDefault()
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // un puntero que ya no está (táctil que terminó): el arrastre sigue igual
      }
    }
    // el cubo sigue al puntero: arrastrado a la derecha muestra su lado izquierdo; hacia abajo, su cara de arriba
    orbita.girar(-dx * GIRO, -dy * GIRO)
    p.x = e.clientX
    p.y = e.clientY
  }
  const subir = (e: PointerEvent<HTMLDivElement>) => {
    if (presion.current?.arrastrado && e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    presion.current = null
  }
  const mirar = (c: Cara) => {
    if (arrastrado.current || !orbita) return
    orbita.irA(angulosDeCara(c, orbita.angulos()))
  }

  return (
    <div
      className={`pointer-events-auto absolute right-2 top-2 z-10 grid h-[4.25rem] w-[4.25rem] touch-none select-none place-items-center opacity-45 transition-opacity [perspective:14rem] hover:opacity-100 ${orbita ? 'cursor-grab active:cursor-grabbing' : 'hidden'}`}
      role="group"
      aria-label="Cubo de vistas"
      title="Arrastra para girar el modelo; clic en una cara para ver desde ese lado"
      onPointerDown={bajar}
      onPointerMove={mover}
      onPointerUp={subir}
      onPointerCancel={subir}
    >
      <div ref={cubo} className="relative [transform-style:preserve-3d]" style={{ width: 2 * MITAD, height: 2 * MITAD, transform: transformCubo(orbita?.angulos() ?? { azimut: -0.63, polar: 0.9 }) }}>
        {CARAS.map((f) => (
          <button
            key={f.clave}
            type="button"
            className={`${CARA} hover:bg-hover hover:text-ink`}
            style={{ transform: LUGAR[f.clave], fontSize: f.clave === 'arriba' ? '0.4375rem' : undefined }}
            aria-label={f.titulo}
            title={f.titulo}
            onClick={() => mirar(f.clave)}
          >
            {f.etiqueta}
          </button>
        ))}
        <div className={CARA} style={{ transform: LUGAR.abajo }} aria-hidden="true" />
      </div>
    </div>
  )
}

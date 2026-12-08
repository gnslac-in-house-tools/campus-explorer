// El cubito de vistas, arriba a la derecha del 3D: muestra cómo está girado el modelo, se arrastra para girarlo y un clic
// en una cara mira desde ese lado (Arriba = la planta). Como el de gfit: caras sólidas Arriba / Frente / Derecha / Atrás /
// Izquierda y, bajo el cubo, un anillo de brújula (N arriba en la planta). Se dibuja con CSS 3D fuera del lienzo y gira
// la cámara por `puenteOrbita` (cuboVista.ts).
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { CARAS, angulosDeCara, puenteOrbita, transformCubo, type Cara, type Orbita } from './cuboVista.ts'

/** px: la mitad del lado del cubo. */
const MITAD = 18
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
  'absolute inset-0 grid place-items-center overflow-hidden border border-separator bg-panel text-[0.375rem] font-semibold uppercase leading-none tracking-normal text-ink-secondary [backface-visibility:hidden]'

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
      className={`pointer-events-auto absolute right-3 top-3 z-10 grid h-[4.5rem] w-[4.5rem] touch-none select-none place-items-center [perspective:14rem] ${orbita ? 'cursor-grab active:cursor-grabbing' : 'hidden'}`}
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
            style={{ transform: LUGAR[f.clave] }}
            aria-label={f.titulo}
            title={f.titulo}
            onClick={() => mirar(f.clave)}
          >
            {f.etiqueta}
          </button>
        ))}
        <div className={CARA} style={{ transform: LUGAR.abajo }} aria-hidden="true" />
        {/* la brújula: un anillo en el piso bajo el cubo, N hacia arriba de la planta (la cara Atrás) */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 grid place-items-center rounded-[50%] border border-separator text-[0.4375rem] font-medium text-ink-tertiary [transform-style:preserve-3d]"
          style={{ width: 3.6 * MITAD, height: 3.6 * MITAD, marginLeft: -1.8 * MITAD, marginTop: -1.8 * MITAD, transform: `translateY(${MITAD + 1}px) rotateX(90deg)` }}
          aria-hidden="true"
        >
          <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 text-ink-secondary">N</span>
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2">S</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2">E</span>
          <span className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2">O</span>
        </div>
      </div>
    </div>
  )
}

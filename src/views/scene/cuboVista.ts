// El cubito de vistas (como el de gfit): sus cuentas y el puente entre el lienzo 3D y el cubo, que se dibuja encima del
// visor, fuera del lienzo. Ángulos de OrbitControls: `azimut` 0 mirando al norte desde el sur, π/2 mirando al oeste
// desde el este; `polar` 0 desde arriba, π/2 en el horizonte. (La escena es Z arriba, X este, Y norte: OrbitControls la
// pasa a Y arriba con el norte en −Z, así que sus ángulos son los de gfit.)

/** Lo más bajo que mira la cámara (el mismo tope que los controles: nunca desde abajo del suelo). */
export const HORIZONTE = Math.PI * 0.49

export interface Angulos {
  azimut: number
  polar: number
}

/** Las caras desde las que se puede mirar (no desde abajo). */
export type Cara = 'arriba' | 'sur' | 'este' | 'norte' | 'oeste'

export const CARAS: { clave: Cara; etiqueta: string; titulo: string }[] = [
  { clave: 'arriba', etiqueta: 'Arriba', titulo: 'Ver desde arriba (planta)' },
  { clave: 'sur', etiqueta: 'Frente', titulo: 'Ver hacia el norte, desde el sur' },
  { clave: 'este', etiqueta: 'Derecha', titulo: 'Ver hacia el oeste, desde el este' },
  { clave: 'norte', etiqueta: 'Atrás', titulo: 'Ver hacia el sur, desde el norte' },
  { clave: 'oeste', etiqueta: 'Izquierda', titulo: 'Ver hacia el este, desde el oeste' },
]

const LADOS: Record<Exclude<Cara, 'arriba'>, number> = { sur: 0, este: Math.PI / 2, norte: Math.PI, oeste: -Math.PI / 2 }

/** Los ángulos para ver desde una cara. Desde arriba se conserva el giro, redondeado al cuarto de vuelta más cercano. */
export function angulosDeCara(cara: Cara, desde: Angulos): Angulos {
  if (cara === 'arriba') return { azimut: Math.round(desde.azimut / (Math.PI / 2)) * (Math.PI / 2), polar: 0 }
  return { azimut: LADOS[cara], polar: HORIZONTE }
}

/** `hacia` (un ángulo) como el giro más cercano a `desde`: por el camino corto. */
export function masCorto(desde: number, hacia: number): number {
  const vuelta = 2 * Math.PI
  return hacia + Math.round((desde - hacia) / vuelta) * vuelta
}

const grados = (r: number) => Math.round(((r * 180) / Math.PI) * 100) / 100

/** El transform CSS que muestra el cubo como la cámara ve el modelo (CSS: x derecha, y abajo, z hacia quien mira). */
export function transformCubo(a: Angulos): string {
  return `rotateX(${grados(a.polar - Math.PI / 2)}deg) rotateY(${grados(-a.azimut)}deg)`
}

/** Lo que el cubo le pide a los controles del 3D. */
export interface Orbita {
  angulos(): Angulos
  /** Empieza un arrastre del cubo: gira desde donde está la cámara ahora. */
  tomar(): void
  /** Gira tanto más (un movimiento del arrastre). */
  girar(azimut: number, polar: number): void
  /** Gira hasta mirar desde ahí, por el camino corto. */
  irA(a: Angulos): void
}

/** Lo que una Orbita necesita de los controles (OrbitControls de three-stdlib). */
export interface ControlesOrbita {
  getAzimuthalAngle(): number
  getPolarAngle(): number
  setAzimuthalAngle(v: number): void
  setPolarAngle(v: number): void
  update(): void
}

const limitarPolar = (v: number) => Math.min(HORIZONTE, Math.max(0, v))

/**
 * Los controles como Orbita. Su amortiguación suaviza el giro (el ángulo puesto se alcanza en los cuadros siguientes):
 * un arrastre lleva su meta y le suma cada movimiento, para no perder ninguno en la suavización.
 */
export function orbitaDe(c: ControlesOrbita): Orbita {
  const angulos = () => ({ azimut: c.getAzimuthalAngle(), polar: c.getPolarAngle() })
  let meta: Angulos | null = null
  const ir = (a: Angulos) => {
    meta = a
    c.setAzimuthalAngle(a.azimut)
    c.setPolarAngle(a.polar)
    c.update()
  }
  return {
    angulos,
    tomar() {
      meta = angulos()
    },
    girar(azimut, polar) {
      const d = meta ?? angulos()
      ir({ azimut: d.azimut + azimut, polar: limitarPolar(d.polar + polar) })
    },
    irA(a) {
      ir({ azimut: masCorto(c.getAzimuthalAngle(), a.azimut), polar: limitarPolar(a.polar) })
    },
  }
}

let orbita: Orbita | null = null
let ultimos: Angulos = { azimut: -0.63, polar: 0.9 }
const oyentes = new Set<(a: Angulos) => void>()
const montajes = new Set<(o: Orbita | null) => void>()

/** El lado del lienzo y el lado del cubo de los ángulos de la cámara. */
export const puenteOrbita = {
  /** El lienzo: cómo girar (null: no hay 3D montado). */
  registrar(o: Orbita | null): void {
    orbita = o
    for (const fn of montajes) fn(o)
  },
  /** El lienzo: los ángulos de la cámara ahora. */
  publicar(a: Angulos): void {
    ultimos = a
    for (const fn of oyentes) fn(a)
  },
  /** El cubo: los ángulos ahora y en cada cambio; devuelve cómo dejar de oír. */
  oir(fn: (a: Angulos) => void): () => void {
    oyentes.add(fn)
    fn(ultimos)
    return () => {
      oyentes.delete(fn)
    }
  },
  /** El cubo: si hay un 3D que girar, ahora y cuando cambie. */
  vigilar(fn: (o: Orbita | null) => void): () => void {
    montajes.add(fn)
    fn(orbita)
    return () => {
      montajes.delete(fn)
    }
  },
  actual: (): Orbita | null => orbita,
}

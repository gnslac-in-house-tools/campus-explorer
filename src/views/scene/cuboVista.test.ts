import { describe, expect, it } from 'vitest'
import { HORIZONTE, angulosDeCara, masCorto, orbitaDe, transformCubo, type ControlesOrbita } from './cuboVista.ts'

describe('cubito de vistas', () => {
  it('cada cara mira desde su lado, y Planta desde arriba conserva el giro redondeado al cuarto de vuelta', () => {
    expect(angulosDeCara('sur', { azimut: 2, polar: 0.5 })).toEqual({ azimut: 0, polar: HORIZONTE })
    expect(angulosDeCara('este', { azimut: 0, polar: 0.5 }).azimut).toBeCloseTo(Math.PI / 2)
    expect(angulosDeCara('norte', { azimut: 0, polar: 0.5 }).azimut).toBeCloseTo(Math.PI)
    expect(angulosDeCara('oeste', { azimut: 0, polar: 0.5 }).azimut).toBeCloseTo(-Math.PI / 2)
    const arriba = angulosDeCara('arriba', { azimut: 1.7, polar: 0.8 })
    expect(arriba.polar).toBe(0)
    expect(arriba.azimut).toBeCloseTo(Math.PI / 2)
  })

  it('gira por el camino corto', () => {
    expect(masCorto(3, -3)).toBeCloseTo(-3 + 2 * Math.PI)
    expect(masCorto(0.1, 0)).toBe(0)
  })

  it('el cubo se dibuja girado como la cámara', () => {
    expect(transformCubo({ azimut: 0, polar: Math.PI / 2 })).toBe('rotateX(0deg) rotateY(0deg)')
    expect(transformCubo({ azimut: Math.PI / 2, polar: 0 })).toBe('rotateX(-90deg) rotateY(-90deg)')
  })

  it('un arrastre suma cada movimiento a su meta y nunca baja del horizonte', () => {
    let az = 0
    let po = 1
    const c: ControlesOrbita = {
      getAzimuthalAngle: () => az,
      getPolarAngle: () => po,
      setAzimuthalAngle: (v) => (az = v),
      setPolarAngle: (v) => (po = v),
      update: () => {},
    }
    const o = orbitaDe(c)
    o.tomar()
    o.girar(0.2, 0.3)
    o.girar(0.2, 5)
    expect(az).toBeCloseTo(0.4)
    expect(po).toBe(HORIZONTE)
    o.girar(0, -10)
    expect(po).toBe(0)
  })
})

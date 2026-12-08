import { describe, expect, it } from 'vitest'
import { normalizar, proponerNormalizacion } from './normalizar.ts'

describe('proponerNormalizacion', () => {
  it('empareja prefijos, dígitos, letras, sótano y acentos; deja fuera lo que no tiene pareja', () => {
    const r = proponerNormalizacion(
      ['Edificio 6', '3', 'Sótano', 'A', 'Pabellon', 'X'],
      ['6', 'N3', 'NSO', 'NA', 'Pabellón'],
    )
    expect(r).toEqual({ 'Edificio 6': '6', '3': 'N3', 'Sótano': 'NSO', 'A': 'NA', 'Pabellon': 'Pabellón' })
    expect(r).not.toHaveProperty('X')
  })

  it('no propone nada para valores que ya coinciden exactamente', () => {
    expect(proponerNormalizacion(['6', 'N3'], ['6', 'N3'])).toEqual({})
  })

  it('compara sin mayúsculas ni acentos y recorta espacios', () => {
    expect(proponerNormalizacion([' pabellón ', 'SOTANO', 'Sotano'], ['Pabellón', 'NSO'])).toEqual({
      'pabellón': 'Pabellón', 'SOTANO': 'NSO', 'Sotano': 'NSO',
    })
  })

  it('quita el prefijo Edificio / Edif. sin importar mayúsculas y vuelve a probar igual y sin acentos', () => {
    expect(proponerNormalizacion(['EDIFICIO 6', 'Edif. 7', 'edificio pabellon'], ['6', '7', 'Pabellón'])).toEqual({
      'EDIFICIO 6': '6', 'Edif. 7': '7', 'edificio pabellon': 'Pabellón',
    })
  })

  it('una letra en minúscula se vuelve N + mayúscula', () => {
    expect(proponerNormalizacion(['b'], ['NB'])).toEqual({ b: 'NB' })
  })

  it('solo propone destinos que existen en el modelo y procesa duplicados una vez', () => {
    expect(proponerNormalizacion(['3', '3', ' 3 ', '4'], ['N3'])).toEqual({ '3': 'N3' })
  })

  it('ignora valores vacíos', () => {
    expect(proponerNormalizacion(['', '  '], ['N3'])).toEqual({})
  })
})

describe('normalizar', () => {
  it('recorta y aplica la tabla; si no hay entrada devuelve el valor recortado', () => {
    expect(normalizar(' 3 ', { '3': 'N3' })).toBe('N3')
    expect(normalizar(' 9 ', { '3': 'N3' })).toBe('9')
  })
})

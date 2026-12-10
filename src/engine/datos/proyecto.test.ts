import { describe, expect, it } from 'vitest'
import { clasificar } from '../../io/carpeta.ts'
import { escribirProyecto, leerProyecto, nuevoId, proyectoVacio } from './proyecto.ts'

describe('proyecto', () => {
  it('escribir y leer devuelven el mismo proyecto', () => {
    const p = proyectoVacio()
    expect(leerProyecto(escribirProyecto(p))).toEqual(p)
  })

  it('el proyecto vacío trae las dos capas y la versión 1', () => {
    const p = proyectoVacio()
    expect(p.version).toBe(1)
    expect(p.capas).toEqual([
      { id: 'espacios', nombre: 'Espacios', clase: 'caracteristicas' },
      { id: 'empleados', nombre: 'Empleados', clase: 'conteo' },
    ])
    expect(escribirProyecto(p)).toContain('\n  "version": 1')
  })

  it('rechaza una versión distinta', () => {
    expect(() => leerProyecto('{"version":2}')).toThrow(/no es válido/)
  })

  it('rechaza texto que no es JSON y estructuras incompletas', () => {
    expect(() => leerProyecto('esto no es json')).toThrow(/^El archivo de proyecto no es válido:/)
    expect(() => leerProyecto('{"version":1,"madres":[]}')).toThrow(/^El archivo de proyecto no es válido:/)
    expect(() => leerProyecto('null')).toThrow(/^El archivo de proyecto no es válido:/)
  })

  it('nuevoId usa el prefijo y ocho caracteres', () => {
    expect(nuevoId('madre')).toMatch(/^madre-[0-9a-f]{8}$/)
    expect(nuevoId('madre')).not.toBe(nuevoId('madre'))
  })
})

describe('clasificar', () => {
  it('separa los archivos de la carpeta por tipo', () => {
    expect(
      clasificar(['a.3dm', 'b.xlsx', '~$b.xlsx', 'plantas.json', 'contexto.json', 'Recorridos.json', 'x.dxf', 'campus-explorer.proyecto.json', 'notas.txt']),
    ).toEqual({
      modelos: ['a.3dm'],
      excels: ['b.xlsx'],
      plantas: 'plantas.json',
      contexto: 'contexto.json',
      recorridos: 'Recorridos.json',
      bases: ['x.dxf'],
      proyecto: 'campus-explorer.proyecto.json',
    })
  })

  it('sin archivos conocidos deja todo vacío', () => {
    expect(clasificar([])).toEqual({ modelos: [], excels: [], plantas: null, contexto: null, recorridos: null, bases: [], proyecto: null })
  })
})

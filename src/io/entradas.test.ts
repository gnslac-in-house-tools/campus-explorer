import { describe, expect, it } from 'vitest'
import { carpetaConEntradas, type ArchivoExterno } from './entradas.ts'
import { carpetaEnMemoria } from './carpetaMemoria.ts'
import { clasificar } from './carpeta.ts'
import { limpiarRuta, nombreDeRuta } from '../engine/datos/proyecto.ts'
import { rutasLimpias } from '../state/store.ts'

const bytes = (t: string) => new TextEncoder().encode(t).buffer as ArrayBuffer
const texto = (b: ArrayBuffer) => new TextDecoder().decode(b)
const externo = (nombre: string, contenido: string): ArchivoExterno => ({ nombre, tamano: contenido.length, fecha: 5, leer: async () => bytes(contenido) })

describe('rutas de los casilleros', () => {
  it('el nombre del archivo sale de una ruta de red, local o pegada entre comillas', () => {
    expect(nombreDeRuta(String.raw`\\servidor\a b\c\Modelo 1.3dm`)).toBe('Modelo 1.3dm')
    expect(nombreDeRuta(String.raw`"C:\datos\x.xlsx"`)).toBe('x.xlsx')
    expect(nombreDeRuta('/home/x/y.3dm')).toBe('y.3dm')
    expect(nombreDeRuta('  ')).toBe('')
  })

  it('limpiar quita comillas y espacios; las vacías no se guardan', () => {
    expect(limpiarRuta('  "C:\\a\\b.3dm" ')).toBe('C:\\a\\b.3dm')
    expect(rutasLimpias({ modelo: ' "C:\\m.3dm" ', dataset: '   ', distancias: '' })).toEqual({ modelo: 'C:\\m.3dm' })
  })
})

describe('carpeta con casilleros', () => {
  it('lista y lee los archivos de entrada como si estuvieran en la carpeta; escribir va a la carpeta', async () => {
    const base = carpetaEnMemoria({ 'plantas.json': '{}', 'campus-explorer.proyecto.json': '{}' }, true)
    const c = carpetaConEntradas(base, [externo('Campus.3dm', 'modelo'), externo('Personas.xlsx', 'excel')])
    const cl = clasificar((await c.listar()).map((a) => a.nombre))
    expect(cl.modelos).toEqual(['Campus.3dm'])
    expect(cl.excels).toEqual(['Personas.xlsx'])
    expect(cl.plantas).toBe('plantas.json')
    expect(texto(await c.leer('Campus.3dm'))).toBe('modelo')
    expect(texto(await c.leer('plantas.json'))).toBe('{}')
    expect(await c.fecha('Personas.xlsx')).toBe(5)
    await c.escribir('nuevo.json', '1')
    expect(texto(await base.leer('nuevo.json'))).toBe('1')
  })

  it('si se llaman igual, gana el archivo de entrada (sin importar mayúsculas)', async () => {
    const base = carpetaEnMemoria({ 'campus.3dm': 'viejo' }, true)
    const c = carpetaConEntradas(base, [externo('Campus.3dm', 'nuevo')])
    expect((await c.listar()).map((a) => a.nombre)).toEqual(['Campus.3dm'])
    expect(texto(await c.leer('campus.3dm'))).toBe('nuevo')
  })

  it('sin archivos de entrada es la misma carpeta', () => {
    const base = carpetaEnMemoria({}, true)
    expect(carpetaConEntradas(base, [])).toBe(base)
  })
})

import { describe, expect, it } from 'vitest'
import { ARCHIVO_PROYECTO } from './carpeta.ts'
import { carpetaEnMemoria } from './carpetaMemoria.ts'
import { cargarProyecto, guardarCopia, guardarProyecto } from './proyectoArchivo.ts'
import { escribirProyecto, proyectoVacio } from '../engine/datos/proyecto.ts'

describe('carpetaEnMemoria', () => {
  it('lista, lee y fecha los archivos; tocar sube la fecha', async () => {
    const c = carpetaEnMemoria({ 'a.txt': 'hola' })
    expect((await c.listar()).map((a) => a.nombre)).toEqual(['a.txt'])
    expect(new TextDecoder().decode(await c.leer('a.txt'))).toBe('hola')
    const antes = await c.fecha('a.txt')
    expect(await c.fecha('no.txt')).toBeNull()
    c.tocar('a.txt')
    expect(await c.fecha('a.txt')).toBeGreaterThan(antes as number)
  })

  it('escribir en una carpeta de solo lectura lanza', async () => {
    const c = carpetaEnMemoria({}, false)
    await expect(c.escribir('x.txt', 'a')).rejects.toThrow('La carpeta es de solo lectura')
  })
})

describe('archivo de proyecto', () => {
  it('sin archivo, cargarProyecto da null', async () => {
    expect(await cargarProyecto(carpetaEnMemoria({}))).toBeNull()
  })

  it('guardar con la fecha leída funciona y sube la revisión', async () => {
    const c = carpetaEnMemoria({})
    const g = await guardarProyecto(c, proyectoVacio(), null)
    expect(g.ok).toBe(true)
    const cargado = await cargarProyecto(c)
    expect(cargado?.proyecto.revision.n).toBe(1)
    expect(cargado?.fecha).toBe(g.ok ? g.fecha : -1)
    const g2 = await guardarProyecto(c, cargado!.proyecto, cargado!.fecha)
    expect(g2.ok).toBe(true)
    expect((await cargarProyecto(c))?.proyecto.revision.n).toBe(2)
  })

  it('no modifica el proyecto que recibe', async () => {
    const c = carpetaEnMemoria({})
    const p = proyectoVacio()
    await guardarProyecto(c, p, null)
    expect(p.revision.n).toBe(0)
  })

  it('si otra persona guardó antes, no sobrescribe (cambio-externo)', async () => {
    const c = carpetaEnMemoria({ [ARCHIVO_PROYECTO]: escribirProyecto(proyectoVacio()) })
    const cargado = (await cargarProyecto(c))!
    c.tocar(ARCHIVO_PROYECTO)
    const contenido = new TextDecoder().decode(await c.leer(ARCHIVO_PROYECTO))
    const g = await guardarProyecto(c, cargado.proyecto, cargado.fecha)
    expect(g).toEqual({ ok: false, motivo: 'cambio-externo' })
    expect(new TextDecoder().decode(await c.leer(ARCHIVO_PROYECTO))).toBe(contenido)
  })

  it('si el archivo apareció y yo no lo había leído, tampoco sobrescribe', async () => {
    const c = carpetaEnMemoria({ [ARCHIVO_PROYECTO]: escribirProyecto(proyectoVacio()) })
    expect(await guardarProyecto(c, proyectoVacio(), null)).toEqual({ ok: false, motivo: 'cambio-externo' })
  })

  it('en una carpeta de solo lectura no escribe (solo-lectura)', async () => {
    const c = carpetaEnMemoria({}, false)
    expect(await guardarProyecto(c, proyectoVacio(), null)).toEqual({ ok: false, motivo: 'solo-lectura' })
  })

  it('guardarCopia crea el archivo con fecha y hora locales', async () => {
    const c = carpetaEnMemoria({})
    const nombre = await guardarCopia(c, proyectoVacio(), new Date('2026-12-07T18:05:00'))
    expect(nombre).toBe('campus-explorer.proyecto (copia 2026-12-07 1805).json')
    expect(await c.fecha(nombre)).not.toBeNull()
  })
})

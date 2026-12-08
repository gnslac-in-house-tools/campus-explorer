import { describe, expect, it, vi } from 'vitest'
import { ErrorSoloLectura } from './carpeta.ts'
import { escribirEnCarpeta } from './carpetaNavegador.ts'

/** Una carpeta del navegador de mentira: `falla` dice en qué paso truena la escritura y con qué error. */
function carpeta(falla: { en: 'crear' | 'escribir' | 'cerrar'; error: unknown } | null = null) {
  const w = {
    write: vi.fn(async () => {
      if (falla?.en === 'escribir') throw falla.error
    }),
    close: vi.fn(async () => {
      if (falla?.en === 'cerrar') throw falla.error
    }),
    abort: vi.fn(async () => undefined),
  }
  const archivo = {
    createWritable: vi.fn(async () => {
      if (falla?.en === 'crear') throw falla.error
      return w
    }),
  }
  const dir = { getFileHandle: vi.fn(async () => archivo) } as unknown as FileSystemDirectoryHandle
  return { dir, w }
}

describe('escribirEnCarpeta', () => {
  it('escribe y cierra (el cierre es lo que reemplaza al archivo)', async () => {
    const { dir, w } = carpeta()
    await escribirEnCarpeta(dir, 'p.json', '{}')
    expect(w.write).toHaveBeenCalledWith('{}')
    expect(w.close).toHaveBeenCalled()
    expect(w.abort).not.toHaveBeenCalled()
  })

  it('si escribir falla, descarta con abort y no cierra: el archivo anterior no se pisa con uno a medias', async () => {
    const { dir, w } = carpeta({ en: 'escribir', error: new DOMException('disk', 'QuotaExceededError') })
    await expect(escribirEnCarpeta(dir, 'p.json', '{}')).rejects.toThrow('No se pudo escribir «p.json» en la carpeta (QuotaExceededError)')
    expect(w.abort).toHaveBeenCalled()
    expect(w.close).not.toHaveBeenCalled()
  })

  it.each(['NoModificationAllowedError', 'NotAllowedError', 'InvalidModificationError'])(
    'un %s (el sistema no deja escribir) es «solo lectura», en español',
    async (nombre) => {
      const { dir, w } = carpeta({ en: 'escribir', error: new DOMException('Access denied', nombre) })
      const e = await escribirEnCarpeta(dir, 'p.json', '{}').catch((x: unknown) => x)
      expect(e).toBeInstanceOf(ErrorSoloLectura)
      expect((e as Error).message).toMatch(/^El sistema no deja escribir en esta carpeta \(solo lectura\)/)
      expect(w.abort).toHaveBeenCalled()
      expect(w.close).not.toHaveBeenCalled()
    },
  )

  it('sin permiso al crear el archivo temporal o al cerrarlo, también es «solo lectura»', async () => {
    const a = carpeta({ en: 'crear', error: new DOMException('denied', 'NotAllowedError') })
    await expect(escribirEnCarpeta(a.dir, 'p.json', '{}')).rejects.toBeInstanceOf(ErrorSoloLectura)
    const b = carpeta({ en: 'cerrar', error: new DOMException('denied', 'NoModificationAllowedError') })
    await expect(escribirEnCarpeta(b.dir, 'p.json', '{}')).rejects.toBeInstanceOf(ErrorSoloLectura)
  })
})

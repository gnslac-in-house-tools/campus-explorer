// Nombres de los archivos que esperan los scripts de plantas en la carpeta `_entrada/` (local, fuera del repo).
import type { Fuente } from '../../src/io/load.ts'

export const ENTRADA: Record<Fuente, string> = {
  modelo: 'campus.3dm',
  bases: 'edificios_base.dxf',
  colaboradores: 'colaboradores.xlsx',
}

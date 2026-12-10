// En la barra superior: de cuándo son los datos que se ven (modelo, Excel y última aprobación).
import { useEffect, useState } from 'react'
import { useProyecto } from '../state/proyecto.ts'
import { selloDatos, textoSello } from '../engine/datos/sello.ts'
import type { ArchivoCarpeta } from '../io/carpeta.ts'

export function SelloDatos() {
  const carpeta = useProyecto((s) => s.carpeta)
  const p = useProyecto((s) => s.h.presente)
  const [archivos, setArchivos] = useState<ArchivoCarpeta[]>([])
  useEffect(() => {
    let vivo = true
    if (carpeta) void carpeta.listar().then((a) => vivo && setArchivos(a)).catch(() => {})
    return () => {
      vivo = false
    }
  }, [carpeta, p.modelo, p.madres])
  const texto = textoSello(selloDatos(p, archivos))
  if (!texto) return null
  return (
    <span className="hidden truncate text-caption text-ink-secondary md:inline" title="Versión de los datos: fecha del modelo 3D, del Excel y de la última aprobación de ligas">
      Datos: {texto}
    </span>
  )
}

// Los avisos del proyecto (ligas desactualizadas, cambio externo del archivo de proyecto, copia guardada) en un botón
// de la barra superior con su conteo y un panel flotante: antes eran barras a todo lo ancho que empujaban el tablero
// hacia abajo cada vez que aparecían. Solo en desarrollo: en el HTML de SharePoint nadie puede volver a aprobar ni
// guardar, así que no se muestran.
import { useEffect, useRef, useState } from 'react'
import { useProyecto } from '../state/proyecto.ts'
import { useApp } from '../state/store.ts'
import { AvisoCambioExterno } from './Fuentes.tsx'
import { AvisoLigas, useLigasDesactualizadas } from './liga/AvisoLigas.tsx'
import { Icon } from './controls.tsx'

export function BotonAvisos() {
  const ligas = useLigasDesactualizadas().length
  const externo = useProyecto((s) => s.guardado === 'cambio-externo')
  const copia = useProyecto((s) => !!s.ultimaCopia)
  const asistente = useApp((s) => !!s.asistente)
  const n = ligas + (externo ? 1 : 0) + (copia ? 1 : 0)
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)

  // el cambio externo pide decidir (no se guardó nada): se abre solo
  useEffect(() => {
    if (externo) setAbierto(true)
  }, [externo])

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false)
    }
    document.addEventListener('mousedown', fuera)
    window.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('keydown', esc)
    }
  }, [abierto])

  if (!n) return null
  const visible = abierto && !asistente
  return (
    <div ref={caja} className="relative">
      <button
        onClick={() => setAbierto(!abierto)}
        aria-label={`${n} ${n === 1 ? 'aviso' : 'avisos'}`}
        title={`${n} ${n === 1 ? 'aviso' : 'avisos'} del proyecto`}
        aria-expanded={visible}
        className={`pressable relative grid h-[28px] w-[28px] shrink-0 place-items-center rounded-control ${visible ? 'bg-hover text-ink' : 'text-status-over hover:bg-hover'}`}
      >
        <Icon name="alert" />
        {/* la insignia flota sobre la esquina: que aparezca no ensancha el botón ni mueve la barra */}
        <span className="num pointer-events-none absolute -right-1 -top-1 grid h-[16px] min-w-[16px] place-items-center rounded-pill bg-ink px-1 text-[0.6875rem] font-semibold text-on-ink">
          {n}
        </span>
      </button>
      {/* en pantallas chicas el botón queda a la izquierda: el panel toma el ancho de la ventana */}
      {visible && (
        <div className="panel fixed inset-x-2 top-14 z-50 space-y-1 overflow-hidden text-ink shadow-sheet sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[34rem]">
          <AvisoCambioExterno />
          <AvisoLigas />
        </div>
      )}
    </div>
  )
}

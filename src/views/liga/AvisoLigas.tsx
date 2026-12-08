// Aviso de ligas desactualizadas (el Excel o el modelo cambiaron desde que se aprobaron): el tablero sigue con el
// resultado guardado; aquí se dice qué cambió y «Revisar» reabre el asistente con las decisiones previas.
import { useMemo } from 'react'
import { useApp } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { diffLlaves, vistaDe } from '../../engine/datos/recetas.ts'
import { estadoLiga } from '../../engine/datos/capas.ts'
import { BOTON_SECUNDARIO } from '../Dialogo.tsx'
import { Icon } from '../controls.tsx'
import { textoCambioExcel } from './logica.ts'

const MAXIMO = 3

export interface LigaDesactualizada {
  liga: string
  subrama: string
  nombre: string
  capa: string
  texto: string
}

/** Las ligas aprobadas cuya huella ya no es la de su sub-rama más el modelo. */
export function useLigasDesactualizadas(): LigaDesactualizada[] {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const huellaModelo = useApp((s) => s.huellaModelo)
  return useMemo(() => {
    const out: LigaDesactualizada[] = []
    for (const l of p.ligas) {
      if (!l.aprobada) continue
      let vista = null
      try {
        vista = vistaDe(p, tablas, { subrama: l.subrama })
      } catch {
        continue
      }
      if (estadoLiga(l, vista, huellaModelo) !== 'desactualizada') continue
      out.push({
        liga: l.id,
        subrama: l.subrama,
        nombre: p.subramas.find((s) => s.id === l.subrama)?.nombre ?? l.subrama,
        capa: p.capas.find((c) => c.id === l.capa)?.nombre ?? l.capa,
        texto: textoCambioExcel(diffLlaves(l.aprobada.llavesFilas, vista.llaves)),
      })
    }
    return out
  }, [p, tablas, huellaModelo])
}

/** Una línea por liga desactualizada (máx. 3 y «y K más»), con «Revisar». */
export function AvisoLigas() {
  const lista = useLigasDesactualizadas()
  const set = useApp((s) => s.set)
  const abierto = useApp((s) => !!s.asistente)
  if (!lista.length || abierto) return null
  return (
    <div role="status" className="shrink-0 space-y-1 bg-earth-soft px-gutter py-2 text-label">
      {lista.slice(0, MAXIMO).map((x) => (
        <div key={x.liga} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Icon name="alert" />
          <span className="min-w-0 flex-1">
            Liga «{x.nombre}» → {x.capa}: {x.texto}. El tablero sigue con lo que se aprobó.
          </span>
          <button onClick={() => set({ asistente: { subrama: x.subrama, liga: x.liga } })} className={`${BOTON_SECUNDARIO} py-1`}>
            Revisar
          </button>
        </div>
      ))}
      {lista.length > MAXIMO && <p className="pl-6 text-caption text-ink-secondary">y {lista.length - MAXIMO} más (ver en Datos).</p>}
    </div>
  )
}

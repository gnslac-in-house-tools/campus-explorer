// Aviso de ligas desactualizadas (el Excel o el modelo cambiaron desde que se aprobaron): el tablero sigue con el
// resultado guardado; aquí se dice qué cambió y «Revisar» reabre el asistente con las decisiones previas. Y una línea
// para la capa de conteo cuando su conteo vigente ya no cuadra (se quitó una sub-rama, falta una o un nivel ya no
// existe en el modelo): volver a aprobar cualquiera de sus ligas la vuelve a contar.
import { useMemo } from 'react'
import { useApp } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { useEspaciosConteo } from '../../state/derived.ts'
import { diffLlaves, vistaDe } from '../../engine/datos/recetas.ts'
import { estadoLiga } from '../../engine/datos/capas.ts'
import { capaDeConteo, desajusteConteo, textoDesajuste, type DesajusteConteo } from '../../engine/datos/personas.ts'
import type { Proyecto } from '../../engine/datos/proyecto.ts'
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
  /** La línea es de toda la capa de conteo (su conteo vigente ya no cuadra), no de una liga. */
  deCapa?: boolean
}

/** El desajuste de la capa de conteo del proyecto con el modelo leído (null si cuadra). */
export function useDesajusteConteo(): DesajusteConteo | null {
  const p = useProyecto((s) => s.h.presente)
  const espacios = useEspaciosConteo()
  return useMemo(() => desajusteConteo(p, espacios), [p, espacios])
}

/** ¿Esta liga es de la capa de conteo desajustada? (todas sus ligas se ven desactualizadas) */
export const esDeCapaDesajustada = (p: Proyecto, l: { capa: string; tipo: string }, d: DesajusteConteo | null): boolean =>
  !!d && l.tipo === 'propiedades' && l.capa === capaDeConteo(p)

/**
 * Las ligas aprobadas cuya huella ya no es la de su sub-rama más el modelo, y antes una línea de la capa de conteo si
 * su conteo vigente ya no cuadra («Revisar» abre su liga aprobada más reciente: aprobarla vuelve a contar la capa).
 */
export function useLigasDesactualizadas(): LigaDesactualizada[] {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const huellaModelo = useApp((s) => s.huellaModelo)
  const desajuste = useDesajusteConteo()
  return useMemo(() => {
    const out: LigaDesactualizada[] = []
    const nombreSub = (id: string) => p.subramas.find((s) => s.id === id)?.nombre ?? id
    const nombreCapa = (id: string) => p.capas.find((c) => c.id === id)?.nombre ?? id
    if (desajuste) {
      const capa = capaDeConteo(p)
      const ultima = [...p.ligas].reverse().find((l) => l.aprobada && esDeCapaDesajustada(p, l, desajuste))
      if (capa && ultima) {
        out.push({
          liga: ultima.id,
          subrama: ultima.subrama,
          nombre: nombreSub(ultima.subrama),
          capa: nombreCapa(capa),
          texto: textoDesajuste(desajuste, new Map(p.subramas.map((s) => [s.id, s.nombre]))),
          deCapa: true,
        })
      }
    }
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
        nombre: nombreSub(l.subrama),
        capa: nombreCapa(l.capa),
        texto: textoCambioExcel(diffLlaves(l.aprobada.llavesFilas, vista.llaves)),
      })
    }
    return out
  }, [p, tablas, huellaModelo, desajuste])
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
        <div key={`${x.deCapa ? 'capa' : 'liga'}-${x.liga}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Icon name="alert" />
          <span className="min-w-0 flex-1">
            {x.deCapa ? (
              <>
                Capa {x.capa}: {x.texto}. Sus ligas están desactualizadas: vuelve a aprobar una (p. ej. «{x.nombre}») para volver a contar la capa.
              </>
            ) : (
              <>
                Liga «{x.nombre}» → {x.capa}: {x.texto}. El tablero sigue con lo que se aprobó.
              </>
            )}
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

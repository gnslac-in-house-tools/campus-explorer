// Banda fija de la planta 2D con la capa «Empleados» (color por «Personas»): el total del nivel en foco, cuántas
// personas están en un espacio identificado y cuántas no (sin espacio en el 3DM), los puestos del nivel y las personas
// por puesto, y el desglose por sub-rama. Las métricas del nivel siempre usan el total, nunca solo lo granular.
import { fmt } from '../../engine/format.ts'
import { textoPorPuesto, type ResumenNivel } from '../../engine/empleados.ts'
import { nombreEdificio } from '../colors.ts'

const etiquetaNivel = (r: ResumenNivel) => (r.nivelEtiqueta && r.nivelEtiqueta !== r.nivel ? `${r.nivel} · ${r.nivelEtiqueta}` : r.nivel)

export function BandaNivel({ r }: { r: ResumenNivel }) {
  const sinUbicar = r.total - r.granular
  const grupos = Object.entries(r.porGrupo).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
  return (
    <section aria-label={`Total del nivel ${etiquetaNivel(r)}`} className="rounded-control border border-separator bg-panel px-3 py-2">
      <p className="flex flex-wrap items-baseline gap-x-2 text-caption">
        <span className="font-semibold">
          {nombreEdificio(r.edificio)} · {etiquetaNivel(r)}
        </span>
        <span className="text-ink-secondary">— TOTAL DEL NIVEL</span>
        <span className="num text-headline">{fmt(r.total)}</span>
        <span>{r.total === 1 ? 'persona' : 'personas'}</span>
      </p>
      <div className="mt-1.5 flex h-[6px] overflow-hidden rounded-pill bg-separator" role="img" aria-label={`${fmt(r.granular)} de ${fmt(r.total)} en un espacio identificado`}>
        <span className="block h-full" style={{ width: `${r.total ? (100 * r.granular) / r.total : 0}%`, background: 'var(--seq-3)' }} />
      </div>
      <p className="num mt-1 flex flex-wrap gap-x-3 text-caption text-ink-secondary">
        <span>
          en espacio identificado <b className="font-semibold text-ink">{fmt(r.granular)}</b> · sin espacio en el 3DM <b className="font-semibold text-ink">{fmt(sinUbicar)}</b>
        </span>
        <span>
          puestos del nivel <b className="font-semibold text-ink">{fmt(r.puestos)}</b> → <b className="font-semibold text-ink">{textoPorPuesto(r)}</b> personas por puesto
        </span>
      </p>
      {grupos.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-caption" aria-label="Desglose por sub-rama">
          {grupos.map(([g, n]) => (
            <li key={g}>
              <span className="text-ink-secondary">{g}</span> <span className="num font-medium">{fmt(n)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Chip sobre la planta: las personas del nivel que no tienen un espacio en el modelo. */
export function ChipSinUbicar({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <span
      className="glass num absolute right-3 top-3 z-10 rounded-pill px-2.5 py-1 text-caption font-medium"
      title="Personas del nivel sin espacio identificado en el 3DM: suman al total del nivel, no a un espacio"
    >
      +{fmt(n)} sin ubicar
    </span>
  )
}

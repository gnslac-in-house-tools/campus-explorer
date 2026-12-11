// «Ocupación por grupo» (pestaña «Empleados»): qué parte del área ocupa cada grupo de personal y, dentro de él, los m²,
// espacios y personas de cada tipo de espacio. El grupo sale del CD Directivo del espacio, como el color «Grupo» (mismos
// colores); las personas son las ubicadas en el espacio por ID. Sigue a los filtros (espacios visibles y grupos).
import { useMemo, useState } from 'react'
import { useVista } from '../../state/derived.ts'
import { useApp } from '../../state/store.ts'
import { fmt } from '../../engine/format.ts'
import { ocupacionPorGrupo, type BloqueGrupo } from '../../engine/ocupacion.ts'
import { colorGrupo, paletaGrupos } from '../colors.ts'
import { Section } from '../controls.tsx'

/** Tipos de espacio que se ven de cada grupo antes de «N tipos más». */
const TIPOS_VISIBLES = 6

const plural = (n: number, uno: string, varios: string) => `${fmt(n)} ${n === 1 ? uno : varios}`
const porcentaje = (x: number) => `${fmt(100 * x)} %`
const cifras = (c: { area: number; espacios: number; personas: number }) =>
  `${fmt(c.area)} m² · ${plural(c.espacios, 'espacio', 'espacios')} · ${plural(c.personas, 'persona', 'personas')}`

export function OcupacionGrupos() {
  const { pr, vis, grupos } = useVista()
  const params = useApp((s) => s.params)
  const colorBy = useApp((s) => s.colorBy)
  const set = useApp((s) => s.set)
  const o = useMemo(() => ocupacionPorGrupo(vis, params, grupos), [vis, params, grupos])
  const pal = useMemo(() => paletaGrupos(pr.spaces, params), [pr, params])
  const color = (g: string) => colorGrupo(g, pal)
  // cuántas personas de la capa se pudieron ubicar en un espacio (el resto solo tiene edificio y nivel)
  const ubicacion = useMemo(() => {
    const ps = grupos?.size ? pr.people.filter((x) => grupos.has(x.grupo)) : pr.people
    return { ubicadas: ps.filter((x) => x.sp).length, total: ps.length }
  }, [pr, grupos])
  const maxTipo = Math.max(0, ...o.bloques.flatMap((b) => b.tipos.map((t) => t.area)))
  const compartidos = params.compartidosPorNombre ?? []

  return (
    <Section title="Ocupación por grupo" aside={<span className="num text-caption text-ink-secondary">{fmt(o.total.area)} m²</span>}>
      {!o.bloques.length ? (
        <p className="text-caption text-ink-secondary">Ningún espacio con grupo de personal entre los visibles.</p>
      ) : (
        <>
          {/* parte del área de cada grupo */}
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-fill" role="img" aria-label={o.bloques.map((b) => `${b.grupo} ${porcentaje(b.parte)}`).join(', ')}>
            {o.bloques.map((b) => (
              <span key={b.grupo} title={`${b.grupo}: ${porcentaje(b.parte)} · ${fmt(b.area)} m²`} style={{ width: `${100 * b.parte}%`, background: color(b.grupo) }} className="h-full border-r border-panel last:border-r-0" />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-caption">
            {o.bloques.map((b) => (
              <li key={b.grupo} className="flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color(b.grupo) }} />
                <span>{b.grupo}</span>
                <span className="num font-semibold">{porcentaje(b.parte)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 space-y-4">
            {o.bloques.map((b) => (
              <Bloque key={b.grupo} b={b} color={color(b.grupo)} maxTipo={maxTipo} />
            ))}
          </div>

          <p className="mt-4 text-caption text-ink-secondary">
            % del área de los espacios con grupo de personal, según su CD Directivo (el de «No aplica» queda fuera). Varios grupos
            {compartidos.length ? <>, o {compartidos.join(', ').toLowerCase()},</> : null} cuenta como «Compartidos». Personas: las ubicadas en su espacio por ID (
            <span className="num">{fmt(ubicacion.ubicadas)}</span> de <span className="num">{fmt(ubicacion.total)}</span> en la capa); el resto solo tiene edificio y nivel.
          </p>
          {colorBy !== 'grupo' && (
            <button onClick={() => set({ colorBy: 'grupo' })} className="pressable mt-2 rounded-control border border-separator px-2.5 py-1 text-caption font-medium hover:bg-hover">
              Colorear el modelo por grupo
            </button>
          )}
        </>
      )}
    </Section>
  )
}

function Bloque({ b, color, maxTipo }: { b: BloqueGrupo; color: string; maxTipo: number }) {
  const [todos, setTodos] = useState(false)
  // con uno o dos de más no vale la pena plegar
  const plegar = !todos && b.tipos.length > TIPOS_VISIBLES + 2
  const tipos = plegar ? b.tipos.slice(0, TIPOS_VISIBLES) : b.tipos
  const resto = b.tipos.slice(TIPOS_VISIBLES)
  return (
    <section aria-label={b.grupo}>
      <header className="border-b border-separator pb-1">
        <div className="flex items-baseline gap-2">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 self-center rounded-[3px]" style={{ background: color }} />
          <h3 className="min-w-0 flex-1 truncate text-label font-semibold">{b.grupo}</h3>
          <span className="num text-label font-semibold">{porcentaje(b.parte)}</span>
        </div>
        <p className="num pl-[18px] text-caption text-ink-secondary">{cifras(b)}</p>
      </header>
      <ul className="mt-1.5 space-y-1.5">
        {tipos.map((t) => (
          <li key={t.tipo} className="text-caption">
            <div className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{t.tipo}</span>
              <span className="num font-medium">{fmt(t.area)} m²</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-fill">
                <span className="block h-full rounded-full" style={{ width: `${maxTipo > 0 ? (100 * t.area) / maxTipo : 0}%`, background: color }} />
              </span>
              <span className="num shrink-0 text-ink-secondary">
                {plural(t.espacios, 'espacio', 'espacios')} · {plural(t.personas, 'persona', 'personas')}
              </span>
            </div>
          </li>
        ))}
        {plegar && (
          <li>
            <button onClick={() => setTodos(true)} className="pressable w-full rounded-control py-0.5 text-left text-caption text-ink-secondary hover:bg-hover hover:text-ink">
              <span className="num">
                + {plural(resto.length, 'tipo', 'tipos')} más · {fmt(resto.reduce((a, t) => a + t.area, 0))} m² · {plural(resto.reduce((a, t) => a + t.espacios, 0), 'espacio', 'espacios')} ·{' '}
                {plural(resto.reduce((a, t) => a + t.personas, 0), 'persona', 'personas')}
              </span>
            </button>
          </li>
        )}
      </ul>
    </section>
  )
}

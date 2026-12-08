// Comparador de equipos (reunión 2026-12-02 y Fase C del Explorer original): por vicerrectoría o por dirección, cuántas
// personas hay en cada grupo (administrativo / académico), sus m² y puestos, y sus departamentos al desplegar. Se ordena
// por cualquier columna, en los dos sentidos: no hay una calificación combinada.
import { useMemo, useState } from 'react'
import { useVista } from '../../state/derived.ts'
import { useApp } from '../../state/store.ts'
import { fmt, pct, ratio } from '../../engine/format.ts'
import { porEquipo, estadoPpp, type FilaEquipo, type NivelEquipo } from '../../engine/metrics.ts'
import { paletaVicerrectorias } from '../colors.ts'
import { Estado, Icon, Section, Segmented } from '../controls.tsx'

type Orden = 'personas' | 'area' | 'puestos' | 'dens' | 'ppp' | 'flot' | 'colab' | 'edif' | 'pv' | 'nombre'

/** Valor de cada columna para ordenar (null = sin dato: siempre al final). */
const VALOR: Record<Exclude<Orden, 'nombre'>, (r: FilaEquipo) => number | null> = {
  personas: (r) => r.personas,
  area: (r) => r.area,
  puestos: (r) => r.puestos,
  dens: (r) => (r.puestos ? r.areaWorkspace / r.puestos : null),
  ppp: (r) => (r.puestos ? r.pInd / r.puestos : null),
  flot: (r) => (r.personas ? r.flotantes / r.personas : null),
  colab: (r) => (r.puestos ? r.capColab / r.puestos : null),
  edif: (r) => r.edificios.length,
  pv: (r) => (r.espacios ? r.porValidar / r.espacios : null),
}

export function VicerrectoriasPanel() {
  const { vis, pr, grupos } = useVista()
  const p = useApp((s) => s.params)
  const setParams = useApp((s) => s.setParams)
  const [nivel, setNivel] = useState<NivelEquipo>('vicerrectoria')
  const [orden, setOrden] = useState<Orden>('personas')
  // sentido: de mayor a menor (o A → Z en el nombre); el botón lo invierte
  const [desc, setDesc] = useState(true)
  const filas = useMemo(() => porEquipo(vis, pr.people, p, grupos, nivel), [vis, pr, p, grupos, nivel])
  const pal = useMemo(() => paletaVicerrectorias(pr.people), [pr])
  const orden_ = [...filas].sort((a, b) => {
    if (orden === 'nombre') return (desc ? 1 : -1) * a.equipo.localeCompare(b.equipo)
    const va = VALOR[orden](a), vb = VALOR[orden](b)
    if (va == null || vb == null) return va == null ? (vb == null ? a.equipo.localeCompare(b.equipo) : 1) : -1
    return (desc ? vb - va : va - vb) || a.equipo.localeCompare(b.equipo)
  })
  const maxP = Math.max(...filas.map((r) => r.personas), 1)
  const maxA = Math.max(...filas.map((r) => r.area), 1)
  const tot = filas.reduce((t, r) => ({ personas: t.personas + r.personas, admin: t.admin + r.admin, acad: t.acad + r.acad }), { personas: 0, admin: 0, acad: 0 })

  return (
    <>
      <Section
        title="Comparador de equipos"
        id="h-vr"
        aside={
          <span className="num text-caption text-ink-secondary">
            {filas.length} {nivel === 'vicerrectoria' ? 'vicerrectorías' : 'direcciones'} · {fmt(tot.personas)} personas
          </span>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Segmented
            label="Nivel de equipo"
            size="sm"
            value={nivel}
            onChange={setNivel}
            options={[
              { value: 'vicerrectoria', label: 'Vicerrectoría' },
              { value: 'direccion', label: 'Dirección' },
            ]}
          />
          <div className="flex min-w-0 items-center gap-1.5">
            <Segmented
              label="Ordenar por" wrap
              size="sm"
              value={orden}
              onChange={(v) => {
                setOrden(v)
                setDesc(v !== 'nombre')
              }}
              options={[
                { value: 'personas', label: 'Personas' },
                { value: 'area', label: 'm²' },
                { value: 'puestos', label: 'Puestos' },
                { value: 'dens', label: 'm²/puesto' },
                { value: 'ppp', label: 'Persona : puesto' },
                { value: 'flot', label: '% flot.' },
                { value: 'colab', label: 'Colab.', title: 'Asientos de colaboración por puesto' },
                { value: 'edif', label: '# edif.', title: 'Edificios donde tiene espacios o personas (dispersión)' },
                { value: 'pv', label: '% Por validar', title: 'Espacios del equipo con algún campo Por validar' },
                { value: 'nombre', label: 'Nombre' },
              ]}
            />
            <button
              onClick={() => setDesc(!desc)}
              aria-label={desc ? 'Orden descendente; cambiar a ascendente' : 'Orden ascendente; cambiar a descendente'}
              title={orden === 'nombre' ? (desc ? 'A → Z' : 'Z → A') : desc ? 'De mayor a menor' : 'De menor a mayor'}
              className="pressable grid h-[28px] w-[28px] shrink-0 place-items-center self-start rounded-control border border-separator hover:bg-hover"
            >
              <span className={`transition ${desc === (orden !== 'nombre') ? '' : 'rotate-180'}`}>
                <Icon name="arrowsDown" size={14} />
              </span>
            </button>
          </div>
          <Segmented
            label="Espacios compartidos entre vicerrectorías"
            size="sm"
            value={p.compartidos}
            onChange={(v) => setParams((x) => void (x.compartidos = v))}
            options={[
              { value: 'completo', label: 'Compartidos: completo', title: 'Un espacio de varias vicerrectorías cuenta completo en cada una' },
              { value: 'repartido', label: 'repartido', title: 'Un espacio de varias vicerrectorías se reparte en partes iguales' },
            ]}
          />
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-secondary" aria-label="Leyenda">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: 'var(--grp-admin)' }} /> Administrativos {fmt(tot.admin)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: 'var(--grp-acad)' }} /> Académicos {fmt(tot.acad)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-2.5 rounded-[2px] bg-ink-tertiary" /> m² de sus espacios
          </span>
        </div>
        <ul className="divide-y divide-separator">
          {orden_.map((r) => (
            <FilaVR key={r.equipo} r={r} nivel={nivel} maxP={maxP} maxA={maxA} color={pal.get(r.padres[0] ?? '')} />
          ))}
        </ul>
        <p className="mt-3 text-caption text-ink-secondary">
          Cada columna se ordena por separado; no hay una calificación combinada. Las personas cuentan en la {nivel === 'vicerrectoria' ? 'vicerrectoría' : 'dirección'} de la
          base de colaboradores. El área y los puestos son los de los espacios marcados con ese equipo en el modelo
          {nivel === 'direccion' ? ' (el color es el de su vicerrectoría)' : ''}{p.compartidos === 'completo' ? '; un espacio compartido cuenta completo en cada una (los totales no se suman)' : '; un espacio compartido se reparte en partes iguales'}.
        </p>
      </Section>
    </>
  )
}

function FilaVR({ r, nivel, maxP, maxA, color }: { r: FilaEquipo; nivel: NivelEquipo; maxP: number; maxA: number; color?: string }) {
  const [abierta, setAbierta] = useState(false)
  const p = useApp((s) => s.params)
  const f = useApp((s) => s.filtros)
  const st = estadoPpp(r.pInd, r.puestos, p)
  // una dirección se filtra como «vicerrectoría|dirección» (la clave del menú de filtros), en cada vicerrectoría suya
  const claves = r.padres.map((vr) => `${vr}|${r.equipo}`)
  const on = nivel === 'vicerrectoria' ? f.vicerrectoria.includes(r.equipo) : claves.length > 0 && claves.every((k) => f.direccion.includes(k))
  const verEnModelo = () => {
    const st_ = useApp.getState()
    st_.set({
      filtros: { ...f, vicerrectoria: nivel === 'vicerrectoria' && !on ? [r.equipo] : [], direccion: nivel === 'direccion' && !on ? claves : [] },
      colorBy: nivel,
    })
  }
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <span aria-hidden className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: color ?? 'var(--cat-out)' }} />
          <span className="text-headline">{r.equipo}</span>
          {nivel === 'direccion' && r.padres.length > 0 && <span className="text-caption text-ink-secondary">{r.padres.join(', ')}</span>}
        </div>
        <span className="num text-caption text-ink-secondary">
          <b className="text-label text-ink">{fmt(r.personas)}</b> personas · <b className="text-label text-ink">{fmt(r.area)}</b> m²
        </span>
      </div>
      {/* personas: barra apilada admin / académico (2px de separación); debajo, los m² de sus espacios */}
      <div className="mt-1.5 flex items-center gap-2">
        <div className="flex h-3 flex-1" role="img" aria-label={`${r.personas} personas: ${r.admin} administrativos, ${r.acad} académicos`}>
          <div style={{ width: `${(100 * r.personas) / maxP}%` }} className="flex h-full gap-[2px]">
            {r.admin > 0 && <span className={`h-full ${r.acad ? '' : 'rounded-r-bar'}`} style={{ flex: r.admin, background: 'var(--grp-admin)' }} title={`${r.admin} administrativos`} />}
            {r.acad > 0 && <span className="h-full rounded-r-bar" style={{ flex: r.acad, background: 'var(--grp-acad)' }} title={`${r.acad} académicos`} />}
          </div>
        </div>
        <span className="num w-[6.5rem] shrink-0 whitespace-nowrap text-right text-caption" title="administrativos / académicos">
          {fmt(r.admin)} adm. / {fmt(r.acad)} acad.
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <div className="h-1.5 flex-1">
          <div className="h-full rounded-r-bar" style={{ width: `${(100 * r.area) / maxA}%`, background: 'var(--ink-tertiary)' }} />
        </div>
        <span className="w-[6.5rem] shrink-0" aria-hidden />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-secondary">
        <span className="num">{fmt(r.puestos)} puestos</span>
        <span className="num">{r.puestos ? fmt(r.areaWorkspace / r.puestos, 1) : '—'} m²/puesto</span>
        <span className="num">
          persona : puesto {ratio(r.pInd, r.puestos)} {st.estado && <Estado estado={st.estado} texto={st.texto} />}
        </span>
        <span className="num">{pct(r.flotantes, r.personas)} flotantes</span>
        <span className="num" title="Puestos : asientos de colaboración de sus espacios, normalizado a 1 puesto">
          puesto : colab. {r.puestos && r.capColab ? ratio(r.puestos, r.capColab) : '—'}
        </span>
        <span className="num" title={`${r.porValidar} de sus ${r.espacios} espacios tienen algún campo Por validar`}>
          {pct(r.porValidar, r.espacios)} por validar
        </span>
        <span title={r.edificios.join(', ')}>
          {r.edificios.length} edif. · {r.departamentos.length} deptos.
          {r.compartidos > 0 && ` · ${r.compartidos} esp. compartidos`}
        </span>
        <span className="ml-auto flex gap-1">
          <button onClick={verEnModelo} aria-pressed={on} className={`pressable rounded-control px-2 py-1 font-medium ${on ? 'bg-ink text-on-ink' : 'text-ink hover:bg-hover'}`}>
            {on ? 'Quitar filtro' : 'Ver en el modelo'}
          </button>
          <button onClick={() => setAbierta(!abierta)} aria-expanded={abierta} className="pressable flex items-center gap-1 rounded-control px-2 py-1 font-medium text-ink hover:bg-hover">
            Departamentos
            <span className={`transition ${abierta ? 'rotate-180' : ''}`}>
              <Icon name="chevron" size={12} />
            </span>
          </button>
        </span>
      </div>
      {abierta && (
        <div className="mt-2 overflow-x-auto">
        <table className="num w-full min-w-[22rem] text-caption">
          <thead className="text-ink-secondary">
            <tr>
              <th className="py-1 text-left font-medium">Departamento</th>
              <th className="text-right font-medium">Personas</th>
              <th className="text-right font-medium">Admin.</th>
              <th className="text-right font-medium">Acad.</th>
              <th className="text-right font-medium">Flot.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {r.departamentos.map((d) => (
              <tr key={d.nombre}>
                <td className="max-w-[14rem] truncate py-1 pr-2" title={`${d.nombre}${d.direccion ? ` · ${d.direccion}` : ''}`}>
                  {d.nombre}
                </td>
                <td className="text-right font-medium">{d.personas}</td>
                <td className="text-right">{d.admin}</td>
                <td className="text-right">{d.acad}</td>
                <td className="text-right">{d.flotantes}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </li>
  )
}

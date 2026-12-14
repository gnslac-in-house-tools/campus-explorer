// Comparador de equipos (reunión 2026-12-02 y Fase C del Explorer original): por vicerrectoría o por dirección, cuántas
// personas hay (por grupo: las sub-ramas de la capa «Empleados»), sus m² y puestos. Se ordena por cualquier columna, en
// los dos sentidos: no hay una calificación combinada.
import { useMemo, useState, type ReactNode } from 'react'
import { useVista } from '../../state/derived.ts'
import { useApp } from '../../state/store.ts'
import { fmt, pct, ratio } from '../../engine/format.ts'
import { SIN_GRUPO, porEquipo, estadoPpp, type FilaEquipo, type NivelEquipo } from '../../engine/metrics.ts'
import { colorFijoGrupo, paletaVicerrectorias } from '../colors.ts'
import { BotonIcono, Icon, Section, Segmented, Selector } from '../controls.tsx'

type Orden = 'personas' | 'area' | 'puestos' | 'dens' | 'ppp' | 'flot' | 'colab' | 'edif' | 'pv' | 'nombre'

/** Los dos grupos con más personas llevan color (el suyo si es un grupo conocido); el resto se junta en «Otros grupos». */
const COLOR_GRUPO = ['var(--grp-1)', 'var(--grp-2)']
const COLOR_OTROS = 'var(--ink-tertiary)'
const etiquetaGrupo = (g: string) => g || SIN_GRUPO

interface Tramo { nombre: string; n: number; color: string }

/** Personas de una fila por grupo: los dos principales (en el orden global) y «Otros grupos». */
function tramos(grupos: Record<string, number>, principales: string[]): Tramo[] {
  const out: Tramo[] = principales.map((g, i) => ({ nombre: etiquetaGrupo(g), n: grupos[g] ?? 0, color: colorFijoGrupo(g) ?? COLOR_GRUPO[i] }))
  const otros = Object.entries(grupos).filter(([g]) => !principales.includes(g)).reduce((t, [, n]) => t + n, 0)
  if (otros) out.push({ nombre: 'Otros grupos', n: otros, color: COLOR_OTROS })
  return out.filter((t) => t.n > 0)
}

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
  const tot = filas.reduce((t, r) => t + r.personas, 0)
  // grupos de todo el comparador: los dos con más personas llevan color
  const porGrupo: Record<string, number> = {}
  for (const r of filas) for (const [g, n] of Object.entries(r.grupos)) porGrupo[g] = (porGrupo[g] ?? 0) + n
  const principales = Object.entries(porGrupo).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).slice(0, 2).map(([g]) => g)

  return (
    <>
      <Section
        title="Comparador de equipos"
        id="h-vr"
        aside={
          <span className="num text-caption text-ink-secondary">
            {filas.length} {nivel === 'vicerrectoria' ? 'vicerrectorías' : 'direcciones'} · {fmt(tot)} personas
          </span>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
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
          {/* orden: selector compacto (diez opciones a la vista hacían ruido) */}
          <div className="flex min-w-0 items-center">
            <Selector
              etiqueta="Ordenar"
              label="Ordenar por"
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
            <BotonIcono
              onClick={() => setDesc(!desc)}
              label={(orden === 'nombre' ? (desc ? 'A → Z' : 'Z → A') : desc ? 'De mayor a menor' : 'De menor a mayor') + ' (clic para invertir)'}
            >
              <span className={`grid place-items-center transition ${desc === (orden !== 'nombre') ? '' : 'rotate-180'}`}>
                <Icon name="arrowsDown" size={14} />
              </span>
            </BotonIcono>
          </div>
        </div>
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-secondary" aria-label="Leyenda">
          {tramos(porGrupo, principales).map((t) => (
            <span key={t.nombre} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: t.color }} /> {t.nombre} {fmt(t.n)}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-2.5 rounded-[2px] bg-ink-tertiary" /> m² de sus espacios
          </span>
        </div>
        <ul className="divide-y divide-separator">
          {orden_.map((r) => (
            <FilaVR key={r.equipo} r={r} nivel={nivel} maxP={maxP} maxA={maxA} color={pal.get(r.padres[0] ?? '')} principales={principales} orden={orden} />
          ))}
        </ul>
        {/* compartidos: es un parámetro del conteo, junto a la nota que lo explica */}
        <div className="mt-3 border-t border-separator pt-2">
            <Selector
              etiqueta="Compartidos"
              label="Espacios compartidos entre vicerrectorías"
              value={p.compartidos}
              onChange={(v) => setParams((x) => void (x.compartidos = v))}
              options={[
                { value: 'completo', label: 'completo', title: 'Un espacio de varias vicerrectorías cuenta completo en cada una' },
                { value: 'repartido', label: 'repartido', title: 'Un espacio de varias vicerrectorías se reparte en partes iguales' },
              ]}
            />
        </div>
        <p className="mt-1 text-caption text-ink-tertiary">
          Cada columna se ordena por separado; no hay una calificación combinada. Las personas cuentan en la {nivel === 'vicerrectoria' ? 'vicerrectoría' : 'dirección'} de su
          fila de la capa Empleados, si su edificio y nivel tienen espacios visibles. El área y los puestos son los de los espacios marcados con ese equipo en el modelo
          {nivel === 'direccion' ? ' (el color es el de su vicerrectoría)' : ''}{p.compartidos === 'completo' ? '; un espacio compartido cuenta completo en cada una (los totales no se suman)' : '; un espacio compartido se reparte en partes iguales'}.
        </p>
      </Section>
    </>
  )
}

function FilaVR({ r, nivel, maxP, maxA, color, principales, orden }: { r: FilaEquipo; nivel: NivelEquipo; maxP: number; maxA: number; color?: string; principales: string[]; orden: Orden }) {
  const tr = tramos(r.grupos, principales)
  const resumenGrupos = tr.map((t) => `${fmt(t.n)} ${t.nombre}`).join(', ')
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
      {/* personas: barra apilada por grupo (2px de separación); debajo, los m² de sus espacios */}
      <div className="mt-1.5 flex items-center gap-2">
        <div className="flex h-2 flex-1" role="img" aria-label={`${r.personas} personas${resumenGrupos ? `: ${resumenGrupos}` : ''}`}>
          <div style={{ width: `${(100 * r.personas) / maxP}%` }} className="flex h-full gap-[2px]">
            {tr.map((t, i) => (
              <span key={t.nombre} className={`h-full ${i === tr.length - 1 ? 'rounded-r-bar' : ''}`} style={{ flex: t.n, background: t.color }} title={`${fmt(t.n)} ${t.nombre}`} />
            ))}
          </div>
        </div>
        {/* con un solo grupo, el desglose repetiría las personas de la cabecera */}
        <span className="num w-[6.5rem] shrink-0 truncate whitespace-nowrap text-right text-caption text-ink-secondary" title={resumenGrupos}>
          {tr.length > 1 ? tr.map((t) => fmt(t.n)).join(' / ') : ''}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <div className="h-1 flex-1">
          <div className="h-full rounded-r-bar opacity-70" style={{ width: `${(100 * r.area) / maxA}%`, background: 'var(--ink-tertiary)' }} />
        </div>
        <span className="w-[6.5rem] shrink-0" aria-hidden />
      </div>
      {/* datos en una rejilla fija (dato arriba, etiqueta abajo): las columnas quedan alineadas de una fila a otra */}
      <dl className="mt-2.5 grid grid-cols-4 gap-x-3 gap-y-2 text-caption">
        <Dato k="puestos" orden={orden} label="puestos">{fmt(r.puestos)}</Dato>
        <Dato k="dens" orden={orden} label="m²/puesto">{r.puestos ? fmt(r.areaWorkspace / r.puestos, 1) : '—'}</Dato>
        <Dato k="ppp" orden={orden} label="persona : puesto">
          {ratio(r.pInd, r.puestos)} {st.estado && <Senal estado={st.estado} texto={st.texto} />}
        </Dato>
        <Dato k="flot" orden={orden} label="flotantes">{pct(r.flotantes, r.personas)}</Dato>
        <Dato k="colab" orden={orden} label="puesto : colab." title="Puestos : asientos de colaboración de sus espacios, normalizado a 1 puesto">
          {r.puestos && r.capColab ? ratio(r.puestos, r.capColab) : '—'}
        </Dato>
        <Dato k="pv" orden={orden} label="por validar" title={`${r.porValidar} de sus ${r.espacios} espacios tienen algún campo Por validar`}>
          {pct(r.porValidar, r.espacios)}
        </Dato>
        <Dato k="edif" orden={orden} label={r.compartidos > 0 ? `edif. · ${r.compartidos} compart.` : 'edificios'} title={r.edificios.join(', ')}>
          {r.edificios.length}
        </Dato>
        <div className="flex items-end justify-end">
          <button
            onClick={verEnModelo}
            aria-pressed={on}
            className={`pressable inline-flex items-center gap-1 whitespace-nowrap rounded-control px-2 py-1 font-medium ${on ? 'bg-hover text-ink' : 'text-ink-secondary hover:bg-hover hover:text-ink'}`}
          >
            <Icon name={on ? 'close' : 'filter'} size={12} />
            {on ? 'Quitar filtro' : 'Ver en el modelo'}
          </button>
        </div>
      </dl>
    </li>
  )
}

/** Un dato de la fila: la cifra (en tinta si es la columna del orden) y su etiqueta debajo. */
function Dato({ k, orden, label, title, children }: { k: Orden; orden: Orden; label: string; title?: string; children: ReactNode }) {
  return (
    // en el HTML va primero la etiqueta (dt, dd); a la vista, la cifra arriba
    <div className="flex min-w-0 flex-col-reverse" title={title}>
      <dt className="truncate text-[0.6875rem] text-ink-tertiary">{label}</dt>
      <dd className={`num truncate font-medium ${orden === k ? 'text-ink' : 'text-ink-secondary'}`}>{children}</dd>
    </div>
  )
}

/** Holgura / equilibrio / presión en corto: el glifo de color, con el texto al pasar el puntero y para lectores de pantalla. */
function Senal({ estado, texto }: { estado: 'good' | 'warn' | 'crit'; texto: string }) {
  const color = estado === 'good' ? 'var(--status-within)' : estado === 'crit' ? 'var(--status-over)' : 'var(--ink-secondary)'
  return (
    <span title={texto} style={{ color }}>
      <span aria-hidden>{estado === 'good' ? '▼' : estado === 'crit' ? '▲' : '●'}</span>
      <span className="sr-only">{texto}</span>
    </span>
  )
}

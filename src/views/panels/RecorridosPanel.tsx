// Panel de la pestaña «Recorridos»: cuánto tarda cada base de trabajo en llegar a estacionamiento, aulas, alimentos,
// salud y accesos (caminando sobre la red peatonal, más los niveles). Arriba la matriz por base, como en el reporte de
// movilidad; al elegir una base, todos sus destinos con el desglose. Abajo los supuestos y la simulación: velocidad,
// minutos por nivel, nivel de trabajo de cada base, destinos que se apagan y servicios que se agregan. Todo se guarda
// en los parámetros del proyecto (Ctrl+Z deshace).
import { useMemo, useState } from 'react'
import { useApp } from '../../state/store.ts'
import { useRecorridos, useSelRecorrido } from '../../state/recorridos.ts'
import {
  COLUMNAS,
  TIPOS,
  matriz,
  nombreTipo,
  recorridosDe,
  type Destino,
  type Grupo,
  type ParamsRecorridos,
  type Poblacion,
  type ResultadoRecorridos,
  type Ruta,
} from '../../engine/recorridos.ts'
import { fmt } from '../../engine/format.ts'
import { CARGA_DE_ENTRADAS } from '../../io/embebido.ts'
import { Icon, Section, Segmented } from '../controls.tsx'
import { BANDAS, colorBanda, colorTipo, minutos } from '../recorridos/estilo.ts'

const NOMBRE_POBLACION: Record<Poblacion, string> = { FACULTY: 'Facultad', ADMIN: 'Administrativos' }

/** Cambia los parámetros de recorridos del proyecto. */
function cambiar(fn: (p: ParamsRecorridos) => void) {
  useApp.getState().setParams((p) => {
    const r = recorridosDe(p.recorridos)
    fn(r)
    p.recorridos = r
  })
}

export function RecorridosPanel() {
  const res = useRecorridos()
  if (!res) return <SinRecorridos />
  return (
    <>
      <Matriz res={res} />
      <DetalleBase res={res} />
      <Supuestos />
      <Simulacion res={res} />
      <Avisos res={res} />
    </>
  )
}

function SinRecorridos() {
  return (
    <Section title="Recorridos">
      <p className="text-label">Esta carpeta no trae recorridos.</p>
      <p className="mt-2 text-caption text-ink-secondary">
        {CARGA_DE_ENTRADAS
          ? 'Conecta el modelo de distancias en Carpeta → Archivos de entrada → «Distancias y circulación». La app lee sus puntos y su red peatonal y los guarda como recorridos.json en la carpeta (eso es lo que viaja en el HTML).'
          : 'Se agregan en desarrollo, desde el modelo de distancias.'}
      </p>
    </Section>
  )
}

// ---------------------------------------------------------------- matriz

function Matriz({ res }: { res: ResultadoRecorridos }) {
  const { poblacion, base, set } = useSelRecorrido()
  const m = useMemo(() => matriz(res.rutas, poblacion), [res, poblacion])
  const columnas = COLUMNAS.filter((c) => c.poblaciones.includes(poblacion))
  const bases = res.bases.filter((b) => m.has(b.id))
  const hay = (p: Poblacion) => res.bases.some((b) => b.poblaciones.includes(p))
  return (
    <Section
      title="Minutos desde cada base"
      aside={
        <Segmented
          label="Población"
          size="sm"
          value={poblacion}
          onChange={(v) => set({ poblacion: v, destino: null })}
          options={(['FACULTY', 'ADMIN'] as Poblacion[]).map((p) => ({ value: p, label: NOMBRE_POBLACION[p], disabled: !hay(p) }))}
        />
      }
    >
      <p className="mb-2 text-caption text-ink-secondary">El destino más cercano de cada tipo, en minutos. Elige una base para ver sus rutas.</p>
      <table className="w-full table-fixed border-separate border-spacing-[2px] text-caption">
        <thead>
          <tr className="text-ink-secondary">
            <th className="w-[26%] px-1 text-left font-medium">Base</th>
            {columnas.map((c) => (
              <th key={c.clave} className="px-0 pb-1 text-center font-medium" title={c.tipos.map(nombreTipo).join(' o ')}>
                {c.nombre}
                <span aria-hidden className="mx-auto mt-0.5 block h-[3px] w-4 rounded-pill" style={{ background: colorTipo(c.tipos[0]) }} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bases.map((b) => {
            const fila = m.get(b.id)!
            const on = base === b.id
            return (
              <tr key={b.id} className={`cursor-pointer ${on ? 'outline outline-2 outline-ink' : ''}`} onClick={() => set({ base: on ? null : b.id, destino: null })}>
                <td className={`truncate rounded-control px-1 py-1 ${on ? 'font-semibold' : ''}`} title={b.nombre}>
                  {b.nombre}
                </td>
                {columnas.map((c) => {
                  const x = fila.get(c.clave)
                  if (!x) return <td key={c.clave} className="text-center text-ink-tertiary">—</td>
                  const destino = res.destinos.find((d) => d.id === x.ruta.destino)
                  const titulo = c.mediana
                    ? `Mediana de ${fmt(x.min, 1)} min${x.rango ? ` · ${fmt(x.rango[0], 1)}–${fmt(x.rango[1], 1)} fuera del edificio` : ''} · la más cercana: ${destino?.nombre ?? x.ruta.destino} (${fmt(x.ruta.total, 1)} min)`
                    : `${destino?.nombre ?? x.ruta.destino}${x.ruta.enSitio ? ' (en el edificio)' : ''}: ${fmt(x.min, 1)} min`
                  return (
                    <td
                      key={c.clave}
                      title={titulo}
                      onClick={(e) => {
                        e.stopPropagation()
                        set({ base: b.id, destino: x.ruta.destino })
                      }}
                      className="num rounded-[4px] py-1 text-center font-medium text-ink"
                      style={{ background: colorBanda(x.min) }}
                    >
                      {minutos(x.min)}
                      {c.mediana && <span className="text-[0.625rem] font-normal"> med</span>}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-secondary">
        {BANDAS.map((b) => (
          <span key={b.etiqueta} className="inline-flex items-center gap-1">
            <span className="h-2.5 w-4 rounded-[3px]" style={{ background: colorBanda(b.min) }} />
            {b.etiqueta}
          </span>
        ))}
        <span>min</span>
      </div>
      <p className="mt-2 text-caption text-ink-tertiary">
        Supuesto: {fmt(res.params.velocidad)} m/min caminando + {fmt(res.params.minPorNivel, 1)} min por nivel. Compara accesibilidad relativa, no frecuencia real de viajes.
      </p>
    </Section>
  )
}

// ---------------------------------------------------------------- una base

function DetalleBase({ res }: { res: ResultadoRecorridos }) {
  const { poblacion, base, destino, set } = useSelRecorrido()
  const b = res.bases.find((x) => x.id === base)
  if (!b) return null
  const rutas = res.rutas.filter((r) => r.origen === b.id && r.poblacion === poblacion)
  const porDestino = new Map(res.destinos.map((d) => [d.id, d]))
  const orden = TIPOS.map((t) => t.tipo)
  const lista = [...rutas].sort((x, y) => orden.indexOf(x.tipo) - orden.indexOf(y.tipo) || (x.total ?? 99) - (y.total ?? 99))
  const simulado = res.params.niveles[b.id] !== undefined
  return (
    <Section
      title={b.nombre}
      aside={
        <button onClick={() => set({ base: null, destino: null })} className="pressable rounded-control p-1 text-ink-secondary hover:bg-hover hover:text-ink" aria-label="Soltar la base">
          <Icon name="close" size={14} />
        </button>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-caption">
        <span className="text-ink-secondary">{b.attrs.POBLACION || '—'}</span>
        <label className="inline-flex items-center gap-2">
          <span>Nivel de trabajo</span>
          <input
            type="number"
            step={0.5}
            value={b.nivel ?? ''}
            onChange={(e) => {
              const v = parseFloat(e.target.value)
              if (isFinite(v)) cambiar((p) => void (p.niveles = { ...p.niveles, [b.id]: v }))
            }}
            className={`num w-16 rounded-control border bg-panel px-2 py-0.5 text-right ${simulado ? 'border-ink' : 'border-separator'}`}
          />
        </label>
        {simulado && (
          <button
            onClick={() =>
              cambiar((p) => {
                const { [b.id]: _, ...resto } = p.niveles
                p.niveles = resto
              })
            }
            className="text-ink-secondary underline hover:text-ink"
          >
            volver al del modelo ({b.nivelModelo ?? '—'})
          </button>
        )}
      </div>
      {b.attrs.DISTRIBUCION_TRABAJO && <p className="mb-2 text-caption text-ink-secondary">{b.attrs.DISTRIBUCION_TRABAJO}</p>}
      <ul className="space-y-0.5">
        {lista.map((r) => (
          <FilaRuta key={r.destino} r={r} d={porDestino.get(r.destino)} activa={destino === r.destino} onClick={() => set({ destino: destino === r.destino ? null : r.destino })} />
        ))}
      </ul>
      {!lista.length && <p className="text-caption text-ink-secondary">Sin destinos para {NOMBRE_POBLACION[poblacion].toLowerCase()} desde esta base.</p>}
    </Section>
  )
}

function FilaRuta({ r, d, activa, onClick }: { r: Ruta; d?: Destino; activa: boolean; onClick: () => void }) {
  const desglose =
    r.total === null
      ? 'Sin camino sobre la red'
      : r.enSitio
        ? `En el edificio · ${fmt(r.vDestino, 2)} min de niveles`
        : `${fmt(r.dist, 0)} m · caminata ${fmt(r.hMin, 1)}${r.vOrigen ? ` + bajar ${fmt(r.vOrigen, 2)}` : ''}${r.vDestino ? ` + subir ${fmt(r.vDestino, 2)}` : ''} min`
  return (
    <li>
      <button
        onClick={onClick}
        className={`pressable flex w-full items-center gap-2 rounded-control px-1.5 py-1 text-left hover:bg-hover ${activa ? 'bg-hover' : ''}`}
      >
        <span className="h-2.5 w-2.5 shrink-0 rounded-pill" style={{ background: colorTipo(r.tipo) }} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-label ${r.masCercano ? 'font-semibold' : ''}`}>
            {d?.nombre ?? r.destino}
            <span className="ml-1 font-normal text-ink-secondary">{nombreTipo(r.tipo).toLowerCase()}</span>
          </span>
          <span className="block truncate text-caption text-ink-secondary">{desglose}</span>
        </span>
        <span className="num shrink-0 rounded-[4px] px-1.5 py-0.5 text-label font-semibold" style={r.total === null ? undefined : { background: colorBanda(r.total) }}>
          {minutos(r.total)}
        </span>
      </button>
    </li>
  )
}

// ---------------------------------------------------------------- supuestos y simulación

function Numero({ etiqueta, valor, paso, onChange, unidad }: { etiqueta: string; valor: number; paso: number; unidad: string; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-caption">
      <span>{etiqueta}</span>
      <span className="inline-flex items-center gap-1.5">
        <input
          type="number"
          step={paso}
          min={0}
          value={valor}
          onChange={(e) => {
            const v = parseFloat(e.target.value)
            if (isFinite(v) && v >= 0) onChange(v)
          }}
          className="num w-20 rounded-control border border-separator bg-panel px-2 py-1 text-right"
        />
        <span className="w-12 text-ink-secondary">{unidad}</span>
      </span>
    </label>
  )
}

function Supuestos() {
  const p = recorridosDe(useApp((s) => s.params.recorridos))
  return (
    <Section title="Supuestos">
      <div className="space-y-2">
        <Numero etiqueta="Velocidad caminando" valor={p.velocidad} paso={1} unidad="m/min" onChange={(v) => v > 0 && cambiar((x) => void (x.velocidad = v))} />
        <Numero etiqueta="Tiempo por nivel" valor={p.minPorNivel} paso={0.1} unidad="min" onChange={(v) => cambiar((x) => void (x.minPorNivel = v))} />
        <Numero etiqueta="Redondear a" valor={p.redondeo} paso={0.5} unidad="min" onChange={(v) => cambiar((x) => void (x.redondeo = v))} />
      </div>
      <p className="mt-2 text-caption text-ink-tertiary">Planta baja = nivel {p.pb}. Los cambios se guardan en el proyecto; Ctrl+Z los deshace.</p>
    </Section>
  )
}

const GRUPOS: { value: Grupo; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'FACULTY', label: 'Facultad' },
  { value: 'ADMIN', label: 'Admin.' },
]

function Simulacion({ res }: { res: ResultadoRecorridos }) {
  const nombreBase = (id: string | null) => (id ? (res.bases.find((b) => b.id === id)?.nombre ?? id) : 'Exterior')
  const orden = TIPOS.map((t) => t.tipo)
  const destinos = [...res.destinos].sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo) || a.nombre.localeCompare(b.nombre, 'es'))
  return (
    <Section title="Simulación: destinos">
      <p className="mb-2 text-caption text-ink-secondary">Apaga un destino para ver cómo cambian los tiempos sin él, o agrega un servicio en otro edificio.</p>
      <ul className="space-y-0.5">
        {destinos.map((d) => (
          <li key={d.id} className="flex items-center gap-2 text-caption">
            <input
              type="checkbox"
              checked={!d.apagado}
              aria-label={`${d.nombre}: cuenta`}
              onChange={() => cambiar((p) => void (p.apagados = d.apagado ? p.apagados.filter((x) => x !== d.id) : [...p.apagados, d.id]))}
            />
            <span className="h-2 w-2 shrink-0 rounded-pill" style={{ background: colorTipo(d.tipo) }} />
            <span className={`min-w-0 flex-1 truncate ${d.apagado ? 'text-ink-tertiary line-through' : ''}`} title={`${nombreTipo(d.tipo)} · ${nombreBase(d.edificio)} · nivel ${d.nivel}`}>
              {d.nombre}
            </span>
            {d.fuente === 'parametro' ? (
              <>
                <input
                  type="number"
                  step={0.5}
                  value={d.nivel}
                  aria-label={`${d.nombre}: nivel`}
                  title="Nivel"
                  onChange={(e) => {
                    const v = parseFloat(e.target.value)
                    if (isFinite(v)) cambiar((p) => void (p.servicios = p.servicios.map((s) => (s.id === d.id ? { ...s, nivel: v } : s))))
                  }}
                  className="num w-14 rounded-control border border-separator bg-panel px-1.5 py-0.5 text-right"
                />
                <button
                  onClick={() => cambiar((p) => void ((p.servicios = p.servicios.filter((s) => s.id !== d.id)), (p.apagados = p.apagados.filter((x) => x !== d.id))))}
                  className="pressable rounded-control p-0.5 text-ink-secondary hover:bg-hover hover:text-ink"
                  aria-label={`Quitar ${d.nombre}`}
                  title="Quitar"
                >
                  <Icon name="close" size={12} />
                </button>
              </>
            ) : (
              <span className="text-ink-tertiary">{d.fuente === 'punto' ? 'punto' : `nivel ${d.nivel}`}</span>
            )}
          </li>
        ))}
      </ul>
      <NuevoServicio res={res} />
    </Section>
  )
}

function NuevoServicio({ res }: { res: ResultadoRecorridos }) {
  const [tipo, setTipo] = useState('CAFE')
  const [edificio, setEdificio] = useState('')
  const [nivel, setNivel] = useState(1)
  const [grupo, setGrupo] = useState<Grupo>('ALL')
  const ed = edificio || res.bases[0]?.id || ''
  const agregar = () => {
    const b = res.bases.find((x) => x.id === ed)
    if (!b) return
    cambiar((p) => {
      const base = `SIM_${tipo}_${b.id}`
      let id = base
      for (let k = 2; p.servicios.some((s) => s.id === id) || res.destinos.some((d) => d.id === id); k++) id = `${base}_${k}`
      p.servicios = [...p.servicios, { id, nombre: `${nombreTipo(tipo)} ${b.nombre} (simulado)`, tipo, edificio: b.id, nivel, grupo }]
    })
  }
  const campo = 'rounded-control border border-separator bg-panel px-1.5 py-1 text-caption'
  return (
    <div className="mt-3 rounded-control bg-panel-sunken p-2">
      <div className="mb-1.5 text-caption font-semibold">Agregar servicio</div>
      <div className="flex flex-wrap items-center gap-1.5">
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={campo} aria-label="Tipo">
          {TIPOS.filter((t) => t.tipo !== 'PARKING' && t.tipo !== 'ACCESS' && t.tipo !== 'HEALTH').map((t) => (
            <option key={t.tipo} value={t.tipo}>
              {t.nombre}
            </option>
          ))}
        </select>
        <select value={ed} onChange={(e) => setEdificio(e.target.value)} className={`${campo} min-w-0 flex-1`} aria-label="Edificio">
          {res.bases.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nombre}
            </option>
          ))}
        </select>
        <input type="number" step={0.5} value={nivel} onChange={(e) => isFinite(parseFloat(e.target.value)) && setNivel(parseFloat(e.target.value))} className={`num w-14 text-right ${campo}`} aria-label="Nivel" title="Nivel" />
        <select value={grupo} onChange={(e) => setGrupo(e.target.value as Grupo)} className={campo} aria-label="Para quién">
          {GRUPOS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
        <button onClick={agregar} className="pressable rounded-control bg-ink px-2.5 py-1 text-caption font-medium text-on-ink">
          Agregar
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- avisos

function Avisos({ res }: { res: ResultadoRecorridos }) {
  const pendientes = [...res.bases.map((b) => ({ nombre: b.nombre, attrs: b.attrs })), ...res.destinos.filter((d) => d.fuente === 'punto').map((d) => ({ nombre: d.nombre, attrs: d.attrs }))].filter(
    (x) => x.attrs.ESTADO_DATO && x.attrs.ESTADO_DATO.toUpperCase() !== 'LISTO',
  )
  if (!res.avisos.length && !pendientes.length) return null
  return (
    <Section title="Datos por confirmar">
      <ul className="space-y-1 text-caption">
        {pendientes.map((x) => (
          <li key={x.nombre}>
            <span className="font-medium">{x.nombre}</span>: <span className="text-ink-secondary">{x.attrs.ESTADO_DATO.toLowerCase()}</span>
            {x.attrs.NOTAS && <span className="text-ink-tertiary"> · {x.attrs.NOTAS}</span>}
          </li>
        ))}
        {res.avisos.map((a) => (
          <li key={a} className="text-status-over">
            {a}
          </li>
        ))}
      </ul>
    </Section>
  )
}

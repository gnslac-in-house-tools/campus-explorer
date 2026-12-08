// Paso 2 del asistente: conteos de la liga y lista filtrable de lo que faltó. Por ID: espacios sin fila, filas sin
// geometría, IDs duplicados en el modelo; el 3D y la planta se pintan verde ligado, rojo sin fila, gris el resto. Por
// propiedades (conteo): filas ligadas a un nivel y las que no, por motivo, de esta sub-rama y de toda la capa; el 3D y la
// planta pintan verde los niveles con filas y gris el resto.
import { useMemo, useState } from 'react'
import type { EspacioLiga, ResultadoId } from '../../engine/datos/ligaId.ts'
import type { MotivoFalta, ResultadoConteo } from '../../engine/datos/ligaConteo.ts'
import type { Liga } from '../../engine/datos/proyecto.ts'
import { normalizar } from '../../engine/datos/normalizar.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { fmt } from '../../engine/format.ts'
import { Segmented } from '../controls.tsx'
import { CAMPO } from './TablaNormalizacion.tsx'
import { COLOR_LIGADO, COLOR_SIN_FILA, LEYENDA_RESALTADO, LEYENDA_RESALTADO_CONTEO } from '../colors.ts'
import { porEdificioYNivel, resumenConteo, type ResumenConteo } from './logica.ts'

type Pestaña = 'sinFila' | 'sinGeometria' | 'duplicados'
const MAXIMO = 200

function Conteo({ n, texto, tono }: { n: number; texto: string; tono?: 'ok' | 'mal' | 'aviso' }) {
  const color = tono === 'ok' ? COLOR_LIGADO : tono === 'mal' ? COLOR_SIN_FILA : tono === 'aviso' ? 'var(--earth)' : undefined
  return (
    <div className="rounded-control bg-panel-sunken px-3 py-2">
      <div className="num text-headline" style={{ color }}>
        {fmt(n)}
      </div>
      <div className="text-caption text-ink-secondary">{texto}</div>
    </div>
  )
}

function Muestra({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />
      {texto}
    </span>
  )
}

export function PasoVistaPrevia({
  resultado,
  espacios,
  onVer,
}: {
  resultado: ResultadoId
  espacios: Map<string, EspacioLiga>
  /** Selecciona el espacio en el visor y lo encuadra. */
  onVer: (guid: string) => void
}) {
  const [pestaña, setPestaña] = useState<Pestaña>(resultado.sinFila.length ? 'sinFila' : resultado.sinGeometria.length ? 'sinGeometria' : 'duplicados')
  const [q, setQ] = useState('')
  const ligados = Object.keys(resultado.asignados).length

  const filas = useMemo(() => {
    const t = q.trim().toLowerCase()
    const pasa = (...xs: string[]) => !t || xs.some((x) => x.toLowerCase().includes(t))
    if (pestaña === 'sinFila') {
      return resultado.sinFila
        .map((g) => ({ g, e: espacios.get(g) }))
        .filter(({ e }) => pasa(e?.id ?? '', e?.anterior['Nombre'] ?? ''))
        .map(({ g, e }) => ({ key: g, a: e?.id || '(sin ID)', b: e?.anterior['Nombre'] ?? '', guid: g }))
    }
    if (pestaña === 'sinGeometria') {
      return resultado.sinGeometria.filter((x) => pasa(x.id, x.llave)).map((x) => ({ key: x.llave, a: x.id, b: `fila ${x.llave}`, guid: null }))
    }
    return resultado.duplicadosModelo.filter((id) => pasa(id)).map((id) => ({ key: id, a: id, b: 'ID en 2 o más geometrías: todas reciben los valores', guid: null }))
  }, [pestaña, q, resultado, espacios])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Conteo n={ligados} texto="espacios ligados" tono="ok" />
        <Conteo n={resultado.sinFila.length} texto="espacios sin fila" tono={resultado.sinFila.length ? 'mal' : undefined} />
        <Conteo n={resultado.sinGeometria.length} texto="filas sin geometría" tono={resultado.sinGeometria.length ? 'aviso' : undefined} />
        <Conteo n={resultado.duplicadosModelo.length} texto="IDs duplicados en el modelo" tono={resultado.duplicadosModelo.length ? 'aviso' : undefined} />
        <Conteo n={resultado.conflictos.length} texto="conflictos por decidir" tono={resultado.conflictos.length ? 'aviso' : undefined} />
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption" aria-label="Colores del visor">
        {LEYENDA_RESALTADO.map((l) => (
          <Muestra key={l.clave} color={l.color} texto={l.etiqueta} />
        ))}
      </div>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<Pestaña>
            label="Qué faltó"
            size="sm"
            value={pestaña}
            onChange={setPestaña}
            options={[
              { value: 'sinFila', label: `Sin fila (${fmt(resultado.sinFila.length)})` },
              { value: 'sinGeometria', label: `Sin geometría (${fmt(resultado.sinGeometria.length)})` },
              { value: 'duplicados', label: `Duplicados (${fmt(resultado.duplicadosModelo.length)})` },
            ]}
          />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ID o nombre" aria-label="Buscar en la lista" className={`${CAMPO} ml-auto w-44`} />
        </div>
        {filas.length ? (
          <ul className="max-h-72 overflow-y-auto rounded-control border border-separator text-caption">
            {filas.slice(0, MAXIMO).map((f) => (
              <li key={f.key} className="border-t border-separator first:border-t-0">
                {f.guid ? (
                  <button onClick={() => onVer(f.guid!)} className="flex w-full items-baseline gap-2 px-2 py-1 text-left hover:bg-hover" title="Ver en el visor">
                    <span className="num font-medium">{f.a}</span>
                    <span className="truncate text-ink-secondary">{f.b}</span>
                  </button>
                ) : (
                  <div className="flex items-baseline gap-2 px-2 py-1">
                    <span className="num font-medium">{f.a}</span>
                    <span className="truncate text-ink-secondary">{f.b}</span>
                  </div>
                )}
              </li>
            ))}
            {filas.length > MAXIMO && <li className="border-t border-separator px-2 py-1 text-ink-secondary">y {fmt(filas.length - MAXIMO)} más: usa la búsqueda.</li>}
          </ul>
        ) : (
          <p className="text-caption text-ink-secondary">{q ? 'Nada coincide con la búsqueda.' : 'Nada en esta lista.'}</p>
        )}
      </section>
    </div>
  )
}

/** Qué quiere decir cada motivo de una fila sin nivel. */
export const TEXTO_MOTIVO: Record<MotivoFalta, string> = {
  sinValor: 'Sin valor en alguna llave',
  sinNormalizar: 'Valor que no está en el modelo (falta normalizar)',
  nivelSinGeometria: 'Nivel sin geometría en el modelo',
}
const MOTIVOS: MotivoFalta[] = ['sinValor', 'sinNormalizar', 'nivelSinGeometria']

function Resumen({ r }: { r: ResumenConteo }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Conteo n={r.filas} texto="filas" />
      <Conteo n={r.ligadas} texto="ligadas a un nivel" tono="ok" />
      <Conteo n={r.flotantes} texto="flotantes (solo el nivel)" />
      <Conteo n={r.conGranular} texto="con espacio (granular)" />
      <Conteo n={r.sinValor} texto="sin valor" tono={r.sinValor ? 'aviso' : undefined} />
      <Conteo n={r.sinNormalizar} texto="sin normalizar" tono={r.sinNormalizar ? 'aviso' : undefined} />
      <Conteo n={r.nivelSinGeometria} texto="nivel sin geometría" tono={r.nivelSinGeometria ? 'aviso' : undefined} />
    </div>
  )
}

export function PasoVistaPreviaConteo({
  capa,
  sola,
  nombreCapa,
  fuentes,
  omitidas,
  desactualizadas,
  vista,
  liga,
  nombres,
}: {
  /** Resultado de la capa con esta liga y las demás aprobadas. */
  capa: ResultadoConteo
  /** Resultado de esta sub-rama sola. */
  sola: ResultadoConteo
  nombreCapa: string
  /** Cuántas sub-ramas alimentan la capa con esta liga. */
  fuentes: number
  /** Sub-ramas de la capa cuya tabla no se pudo leer (no entran al total). */
  omitidas: string[]
  /** Otras sub-ramas aprobadas de la capa que cambiaron desde su aprobación: se vuelven a contar con su tabla actual. */
  desactualizadas: string[]
  vista: Vista
  liga: Liga
  /** id de sub-rama → nombre */
  nombres: Map<string, string>
}) {
  const rSola = useMemo(() => resumenConteo(sola), [sola])
  const rCapa = useMemo(() => resumenConteo(capa), [capa])
  const conFalta = MOTIVOS.filter((m) => rSola[m] > 0)
  const [motivo, setMotivo] = useState<MotivoFalta>(conFalta[0] ?? 'sinValor')
  const [q, setQ] = useState('')
  // cada fila sin nivel con los valores de sus llaves (del Excel → normalizados)
  const lista = useMemo(() => {
    const filaDe = new Map(vista.llaves.map((k, i) => [k, vista.tabla.filas[i]]))
    const valoresDe = (llave: string) => {
      const f = filaDe.get(llave)
      return liga.llaves.map((l) => {
        const j = vista.tabla.columnas.indexOf(l.columna)
        const crudo = j < 0 || !f ? '' : (f[j] ?? '').trim()
        const n = normalizar(crudo, l.normalizacion)
        return `${l.propiedad}: ${crudo || '(vacío)'}${n !== crudo ? ` → ${n}` : ''}`
      }).join(' · ')
    }
    const t = q.trim().toLowerCase()
    return sola.faltantes
      .filter((f) => f.motivo === motivo)
      .map((f) => ({ llave: f.llave, texto: valoresDe(f.llave) }))
      .filter((x) => !t || x.llave.toLowerCase().includes(t) || x.texto.toLowerCase().includes(t))
  }, [sola, motivo, q, vista, liga])
  const niveles = Object.keys(sola.niveles).length

  return (
    <div className="space-y-5">
      {!porEdificioYNivel(liga.llaves) && (
        <p role="alert" className="rounded-control bg-earth-soft px-3 py-2 text-caption">
          Las personas del tablero solo se ligan por Edificio y Nivel. Con estas llaves la capa cuenta, pero el tablero puede no cruzar las personas con sus espacios.
        </p>
      )}
      {omitidas.length > 0 && (
        <p role="alert" className="rounded-control bg-earth-soft px-3 py-2 text-caption">
          No se pudo leer la tabla de {omitidas.map((n) => `«${n}»`).join(', ')}: sus filas no entran al total de la capa hasta que se lea.
        </p>
      )}
      {desactualizadas.length > 0 && (
        <p role="alert" className="rounded-control bg-earth-soft px-3 py-2 text-caption">
          {desactualizadas.map((n) => `«${n}»`).join(', ')} {desactualizadas.length === 1 ? 'cambió' : 'cambiaron'} desde su aprobación: al aprobar esta liga se
          vuelven a contar con su tabla actual, sin otra revisión. Se pide confirmación.
        </p>
      )}

      <section className="space-y-2">
        <h3 className="text-label font-semibold">Esta sub-rama</h3>
        <Resumen r={rSola} />
        <p className="text-caption text-ink-secondary">{fmt(niveles)} {niveles === 1 ? 'nivel' : 'niveles'} con filas.</p>
      </section>

      <section className="space-y-2">
        <h3 className="text-label font-semibold">
          Capa «{nombreCapa}» con esta liga ({fmt(fuentes)} {fuentes === 1 ? 'sub-rama' : 'sub-ramas'})
        </h3>
        <Resumen r={rCapa} />
        <p className="text-caption text-ink-secondary">Cada fila cuenta una vez aunque esté en varias sub-ramas.</p>
        {capa.traslapes.length > 0 && (
          <ul className="space-y-0.5 text-caption">
            {capa.traslapes.map((t) => (
              <li key={`${t.a}|${t.b}`}>
                «{nombres.get(t.a) ?? t.a}» y «{nombres.get(t.b) ?? t.b}» comparten {fmt(t.n)} {t.n === 1 ? 'fila' : 'filas'}: cuentan una vez, en la primera.
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption" aria-label="Colores del visor">
        {LEYENDA_RESALTADO_CONTEO.map((l) => (
          <Muestra key={l.clave} color={l.color} texto={`${l.etiqueta} (esta sub-rama)`} />
        ))}
      </div>

      <section className="space-y-2">
        <h3 className="text-label font-semibold">Filas de esta sub-rama sin nivel</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<MotivoFalta>
            label="Motivo"
            size="sm"
            wrap
            value={motivo}
            onChange={setMotivo}
            options={MOTIVOS.map((m) => ({ value: m, label: `${TEXTO_MOTIVO[m]} (${fmt(rSola[m])})` }))}
          />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar fila o valor" aria-label="Buscar en la lista" className={`${CAMPO} ml-auto w-44`} />
        </div>
        {lista.length ? (
          <ul className="max-h-72 overflow-y-auto rounded-control border border-separator text-caption">
            {lista.slice(0, MAXIMO).map((f) => (
              <li key={f.llave} className="flex items-baseline gap-2 border-t border-separator px-2 py-1 first:border-t-0">
                <span className="num font-medium">{f.llave}</span>
                <span className="truncate text-ink-secondary">{f.texto}</span>
              </li>
            ))}
            {lista.length > MAXIMO && <li className="border-t border-separator px-2 py-1 text-ink-secondary">y {fmt(lista.length - MAXIMO)} más: usa la búsqueda.</li>}
          </ul>
        ) : (
          <p className="text-caption text-ink-secondary">{q ? 'Nada coincide con la búsqueda.' : 'Nada en esta lista.'}</p>
        )}
      </section>
    </div>
  )
}

// Panel de la pestaña «Empleados» (capa de conteo): arriba, la ocupación por grupo de personal (OcupacionGrupos.tsx); luego, por edificio y nivel, el total de personas (cada una una vez), su
// desglose por sub-rama, los puestos del nivel y las personas por puesto, con totales por edificio y del campus. Abajo,
// las filas de la base que no llegaron a un nivel y por qué (sirve para encontrar datos faltantes). Sigue a los filtros:
// entran los niveles con algún espacio visible, siempre con su total completo.
import { useMemo, useState } from 'react'
import { useVista } from '../../state/derived.ts'
import { useApp } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { fmt } from '../../engine/format.ts'
import { nivelesVisibles, textoFueraDelModelo } from '../../engine/metrics.ts'
import { resumenNiveles, tablaEmpleados, textoPorPuesto, type TotalesEmpleados } from '../../engine/empleados.ts'
import { fuentesDeConteo, resultadoDeConteo } from '../../engine/datos/personas.ts'
import type { MotivoFalta } from '../../engine/datos/ligaConteo.ts'
import { nombreEdificio } from '../colors.ts'
import { Icon, Section, Segmented } from '../controls.tsx'
import { faltantesUnicos } from '../liga/logica.ts'
import { TEXTO_MOTIVO } from '../liga/PasoVistaPrevia.tsx'
import { CAMPO } from '../liga/TablaNormalizacion.tsx'
import { OcupacionGrupos } from './OcupacionGrupos.tsx'

const MAXIMO = 200
/** Niveles que ya no existen en el modelo que se nombran en el aviso. */
const MAX_FUERA = 6

/** ¿Hay una liga aprobada a la capa de conteo? (la pestaña «Empleados» solo se habilita con ella) */
export const useHayEmpleados = () => useProyecto((s) => resultadoDeConteo(s.h.presente) !== null)

export function EmpleadosPanel() {
  const hay = useHayEmpleados()
  if (!hay) return <ComoLigar />
  return (
    <>
      <OcupacionGrupos />
      <TablaNiveles />
      <Faltantes />
    </>
  )
}

/** Sin liga aprobada: cómo ligar la capa. */
function ComoLigar() {
  const set = useApp((s) => s.set)
  return (
    <Section title="Empleados">
      <div className="space-y-2 text-label">
        <p>La capa «Empleados» todavía no tiene una liga aprobada.</p>
        <ol className="list-decimal space-y-1 pl-5 text-caption text-ink-secondary">
          <li>Abre «Datos» y elige la sub-rama de personas (por ejemplo, un perfil de la rama de personal).</li>
          <li>«Ligar…» → «Varias propiedades», capa «Empleados», llaves Edificio y Nivel.</li>
          <li>Revisa la normalización y la vista previa, y aprueba. Repite con cada sub-rama: la capa las suma sin duplicar.</li>
        </ol>
        <button onClick={() => set({ datos: true })} className="pressable rounded-control bg-ink px-3 py-1.5 text-label font-medium text-on-ink">
          Abrir datos
        </button>
      </div>
    </Section>
  )
}

function Celdas({ t, grupos, fuerte }: { t: TotalesEmpleados; grupos: string[]; fuerte?: boolean }) {
  const c = `num px-2 py-1 text-right ${fuerte ? 'font-semibold' : ''}`
  return (
    <>
      <td className={c}>{fmt(t.total)}</td>
      {grupos.map((g) => (
        <td key={g} className={`${c} text-ink-secondary`}>
          {t.porGrupo[g] ? fmt(t.porGrupo[g]) : '—'}
        </td>
      ))}
      <td className={c}>{fmt(t.puestos)}</td>
      <td className={c}>{textoPorPuesto(t)}</td>
    </>
  )
}

function TablaNiveles() {
  const { pr, vis, grupos: filtroGrupos, fuera } = useVista()
  const enfocar = useApp((s) => s.enfocar)
  const set = useApp((s) => s.set)
  const tabla = useMemo(
    () => tablaEmpleados(resumenNiveles(pr.spaces, pr.people, filtroGrupos).values(), new Set(nivelesVisibles(vis).keys())),
    [pr, vis, filtroGrupos],
  )
  const verNivel = (edificio: string, nivel: string) => {
    enfocar(edificio)
    const s = useApp.getState()
    set({ planta: { edificio, nivel }, filtros: { ...s.filtros, nivel: [nivel] }, colorBy: 'personas' })
  }
  const { grupos, campus } = tabla
  return (
    <Section title="Personas por edificio y nivel" aside={<span className="num text-caption text-ink-secondary">{fmt(campus.total)} personas</span>}>
      <p className="mb-2 text-caption text-ink-secondary">
        Total del nivel = cada persona una vez, aunque esté en varias sub-ramas. Puestos: los de todos los espacios del nivel. Clic en un nivel para verlo en la planta.
      </p>
      {fuera.total > 0 && (
        <p role="status" className="mb-2 rounded-control bg-earth-soft px-3 py-2 text-caption">
          <span className="font-semibold">{textoFueraDelModelo(fuera.total)}</span>:{' '}
          {fuera.niveles
            .slice(0, MAX_FUERA)
            .map((n) => `${nombreEdificio(n.edificio)} · ${n.nivel} (${fmt(n.n)})`)
            .join(', ')}
          {fuera.niveles.length > MAX_FUERA ? ` y ${fmt(fuera.niveles.length - MAX_FUERA)} niveles más` : ''}. No entran a ningún total. Si el .3dm cambió el
          Edificio o el Nivel de sus espacios, vuelve a aprobar una liga de la capa para ubicarlas otra vez.
        </p>
      )}
      <div className="overflow-x-auto rounded-control border border-separator">
        <table className="w-full border-collapse text-caption">
          <thead className="bg-panel-sunken text-ink-secondary">
            <tr>
              <th className="px-2 py-1 text-left font-medium">Edificio · nivel</th>
              <th className="px-2 py-1 text-right font-medium">Total</th>
              {grupos.map((g) => (
                <th key={g} className="max-w-[7rem] truncate px-2 py-1 text-right font-medium" title={g}>
                  {g}
                </th>
              ))}
              <th className="px-2 py-1 text-right font-medium">Puestos</th>
              <th className="px-2 py-1 text-right font-medium" title="Personas del nivel entre sus puestos">
                Pers. por puesto
              </th>
            </tr>
          </thead>
          <tbody>
            {tabla.edificios.map((e) => (
              <FilasEdificio key={e.edificio} e={e} grupos={grupos} onNivel={verNivel} />
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-separator bg-panel-sunken">
              <td className="px-2 py-1 font-semibold">Campus</td>
              <Celdas t={campus} grupos={grupos} fuerte />
            </tr>
          </tfoot>
        </table>
      </div>
      {!tabla.edificios.length && <p className="mt-2 text-caption text-ink-secondary">Ningún nivel con espacios visibles con los filtros actuales.</p>}
    </Section>
  )
}

function FilasEdificio({
  e,
  grupos,
  onNivel,
}: {
  e: ReturnType<typeof tablaEmpleados>['edificios'][number]
  grupos: string[]
  onNivel: (edificio: string, nivel: string) => void
}) {
  return (
    <>
      <tr className="border-t border-separator">
        <td className="px-2 py-1 font-semibold">{nombreEdificio(e.edificio)}</td>
        <Celdas t={e.total} grupos={grupos} fuerte />
      </tr>
      {e.niveles.map((n) => (
        <tr key={n.clave} className="border-t border-separator hover:bg-hover">
          <td className="px-2 py-0">
            <button onClick={() => onNivel(n.edificio, n.nivel)} className="w-full py-1 pl-3 text-left" title="Ver el nivel en la planta">
              {n.nivelEtiqueta && n.nivelEtiqueta !== n.nivel ? `${n.nivel} · ${n.nivelEtiqueta}` : n.nivel}
            </button>
          </td>
          <Celdas t={n} grupos={grupos} />
        </tr>
      ))}
    </>
  )
}

const MOTIVOS: MotivoFalta[] = ['sinValor', 'sinNormalizar', 'nivelSinGeometria']

/** Las filas de la base que no llegaron a un nivel (de la aprobación vigente), por motivo. */
function Faltantes() {
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const r = useMemo(() => resultadoDeConteo(p), [p])
  const fuentes = useMemo(() => fuentesDeConteo(p, tablas), [p, tablas])
  const lista = useMemo(() => (r ? faltantesUnicos(r) : []), [r])
  const cuenta = useMemo(() => {
    const c: Record<MotivoFalta, number> = { sinValor: 0, sinNormalizar: 0, nivelSinGeometria: 0 }
    for (const f of lista) c[f.motivo]++
    return c
  }, [lista])
  const [motivo, setMotivo] = useState<MotivoFalta>(() => MOTIVOS.find((m) => cuenta[m] > 0) ?? 'sinValor')
  const [q, setQ] = useState('')

  // los valores de las llaves de cada fila, en la vista de su sub-rama
  const texto = useMemo(() => {
    const porFuente = new Map(fuentes.map((f) => [f.subrama, f]))
    return (llave: string, subrama: string): string => {
      const f = porFuente.get(subrama)
      if (!f) return ''
      const i = f.vista.llaves.indexOf(llave)
      if (i < 0) return ''
      return f.liga.llaves
        .map((l) => {
          const j = f.vista.tabla.columnas.indexOf(l.columna)
          return `${l.propiedad}: ${(j < 0 ? '' : (f.vista.tabla.filas[i][j] ?? '').trim()) || '(vacío)'}`
        })
        .join(' · ')
    }
  }, [fuentes])
  const nombres = useMemo(() => new Map(p.subramas.map((s) => [s.id, s.nombre])), [p.subramas])
  const [abierta, setAbierta] = useState(false)
  const filas = useMemo(() => {
    const t = q.trim().toLowerCase()
    return lista
      .filter((f) => f.motivo === motivo)
      .map((f) => ({ ...f, valores: texto(f.llave, f.subrama), sub: nombres.get(f.subrama) ?? f.subrama }))
      .filter((f) => !t || f.llave.toLowerCase().includes(t) || f.valores.toLowerCase().includes(t) || f.sub.toLowerCase().includes(t))
  }, [lista, motivo, q, texto, nombres])

  return (
    <Section
      title="Filas sin nivel"
      aside={
        <span className="flex items-center gap-2">
          <span className="num text-caption text-ink-secondary">{fmt(lista.length)}</span>
          {/* plegada por omisión: la flechita la despliega (gira hacia arriba al abrir) */}
          <button
            type="button"
            onClick={() => setAbierta(!abierta)}
            aria-expanded={abierta}
            aria-controls="filas-sin-nivel"
            aria-label={abierta ? 'Plegar las filas sin nivel' : 'Desplegar las filas sin nivel'}
            title={abierta ? 'Plegar' : 'Desplegar'}
            className="pressable grid h-[24px] w-[24px] shrink-0 place-items-center rounded-control text-ink-secondary hover:bg-hover hover:text-ink"
          >
            <span className={`grid place-items-center transition-transform ${abierta ? 'rotate-180' : ''}`}>
              <Icon name="chevron" size={14} />
            </span>
          </button>
        </span>
      }
    >
      {!abierta ? null : lista.length ? (
        <div id="filas-sin-nivel" className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<MotivoFalta>
              label="Motivo"
              size="sm"
              wrap
              value={motivo}
              onChange={setMotivo}
              options={MOTIVOS.map((m) => ({ value: m, label: `${TEXTO_MOTIVO[m]} (${fmt(cuenta[m])})` }))}
            />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar fila, valor o sub-rama" aria-label="Buscar en las filas sin nivel" className={`${CAMPO} ml-auto w-48`} />
          </div>
          {filas.length ? (
            <ul className="max-h-80 overflow-y-auto rounded-control border border-separator text-caption">
              {filas.slice(0, MAXIMO).map((f) => (
                <li key={f.llave} className="flex items-baseline gap-2 border-t border-separator px-2 py-1 first:border-t-0">
                  <span className="num font-medium">{f.llave}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-secondary">{f.valores}</span>
                  <span className="shrink-0 text-ink-tertiary">{f.sub}</span>
                </li>
              ))}
              {filas.length > MAXIMO && <li className="border-t border-separator px-2 py-1 text-ink-secondary">y {fmt(filas.length - MAXIMO)} más: usa la búsqueda.</li>}
            </ul>
          ) : (
            <p className="text-caption text-ink-secondary">{q ? 'Nada coincide con la búsqueda.' : 'Nada en esta lista.'}</p>
          )}
          <p className="text-caption text-ink-secondary">De la aprobación más reciente de la capa. Para corregir: arregla la base o la normalización de la liga y vuelve a aprobar.</p>
        </div>
      ) : (
        <p className="text-caption text-ink-secondary">Todas las filas de la capa llegaron a un nivel.</p>
      )}
    </Section>
  )
}

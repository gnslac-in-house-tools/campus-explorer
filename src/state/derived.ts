// Datos derivados: reglas aplicadas (prepare), espacios visibles según filtros y los KPIs de la vista.
import { createContext, useContext, useMemo } from 'react'
import { agregados, kpis, personasFueraDelModelo } from '../engine/metrics.ts'
import { prepare, type Prepared } from '../engine/prepare.ts'
import type { Params } from '../engine/params.ts'
import type { Dataset, Space } from '../engine/types.ts'
import { espaciosDeConteo } from '../engine/datos/capas.ts'
import type { EspacioConteo } from '../engine/datos/ligaConteo.ts'
import { SIN_DATO, dirTok, vrTok } from '../engine/jerarquia.ts'
import { esquema, registrarEdificios } from '../views/colors.ts'
import { padreEnFoco } from './seleccion.ts'
import { useApp, type FiltroKey } from './store.ts'

// El último `prepare`: los componentes que lo piden con los mismos datos y parámetros comparten el resultado (se trata
// como de solo lectura) en vez de volver a calcularlo cada uno.
let ultimo: { data: Dataset; params: Params; pr: Prepared } | null = null
function preparado(data: Dataset, params: Params): Prepared {
  if (ultimo && ultimo.data === data && ultimo.params === params) return ultimo.pr
  const pr = prepare(data, params)
  registrarEdificios(pr.spaces.map((s) => s.edificio))
  ultimo = { data, params, pr }
  return pr
}

export function usePrepared(): Prepared | null {
  const data = useApp((s) => s.data)
  const params = useApp((s) => s.params)
  return useMemo(() => (data ? preparado(data, params) : null), [data, params])
}

/**
 * Los espacios del modelo como los ve la liga de conteo (Edificio y Nivel efectivos, los de `prepare`); null si el
 * modelo todavía no se lee.
 */
export function useEspaciosConteo(): EspacioConteo[] | null {
  const pr = usePrepared()
  const data = useApp((s) => s.data)
  return useMemo(() => (pr && data ? espaciosDeConteo(pr.spaces, data.spaces) : null), [pr, data])
}

export { SIN_DATO, dirTok, vrTok } from '../engine/jerarquia.ts'

/**
 * Filtros de dos niveles (padre › hijo): el hijo se guarda como «padre|hijo». Un espacio pasa si su padre está
 * elegido completo o si alguno de sus hijos está elegido (un «o» dentro de la jerarquía; un «y» entre filtros).
 */
function parPasa(padres: string[], hijos: string[], ps: string[], hs: string[]): boolean {
  if (!padres.length && !hijos.length) return true
  for (const p of ps) {
    if (padres.includes(p)) return true
    for (const h of hs) if (hijos.includes(`${p}|${h}`)) return true
  }
  return false
}

/** ¿El espacio pasa los filtros? `except` ignora uno o varios filtros (para contar sus opciones o para los Stats). */
export function pasa(
  s: Space,
  f: Record<FiltroKey, string[]>,
  q: string,
  soloVer: boolean,
  except?: FiltroKey | FiltroKey[],
): boolean {
  const ex = (k: FiltroKey) => (Array.isArray(except) ? except.includes(k) : k === except)
  const t = (k: FiltroKey, fn: (v: string[]) => boolean) => ex(k) || !f[k].length || fn(f[k])
  const par = (pk: FiltroKey, hk: FiltroKey, ps: string[], hs: string[]) => parPasa(ex(pk) ? [] : f[pk], ex(hk) ? [] : f[hk], ps, hs)
  return (
    (!soloVer || s.validacion === 'Completo') &&
    t('edificio', (v) => v.includes(s.edificio)) &&
    t('nivel', (v) => v.includes(s.nivel)) &&
    par('categoria', 'tipo', [s.categoria], [s.nombre]) &&
    par('vicerrectoria', 'direccion', vrTok(s), dirTok(s)) &&
    par('grupoEsp', 'grupoTipo', [s.grupoPersonal], [s.nombre || SIN_DATO]) &&
    t('tipologia', (v) => v.includes(s.tipologia)) &&
    t('reservable', (v) => v.includes(s.reservable || 'Sin dato')) &&
    t('validacion', (v) => v.includes(s.validacion)) &&
    // grupo: el nivel del espacio tiene personas de ese grupo (casi todas se conocen solo por nivel)
    t('grupo', (v) => s.gruposNivel.some((g) => v.includes(g))) &&
    (!q || s.texto.includes(q))
  )
}

/** Se calcula una sola vez (en App) y se reparte por contexto: ver VistaContext. */
export function useComputeVista() {
  const pr = usePrepared()
  const filtros = useApp((s) => s.filtros)
  const busqueda = useApp((s) => s.busqueda)
  const soloVer = useApp((s) => s.soloVerificados)
  const params = useApp((s) => s.params)
  const seleccion = useApp((s) => s.seleccion)
  const leyenda = useLeyendaFiltro()
  const colorBy = useApp((s) => s.colorBy)
  const vrFoco = useVrFoco()
  const base = useMemo(() => {
    if (!pr) return null
    const q = busqueda.trim().toLowerCase()
    // la leyenda filtra por color: un espacio pasa si su color de «Color por» es uno de los elegidos
    const color = leyenda ? esquema(colorBy, pr.spaces, pr.people, params, vrFoco).color : null
    const vis = pr.spaces.filter((s) => pasa(s, filtros, q, soloVer) && (!color || leyenda!.includes(color(s))))
    const visibles = new Set(vis.map((s) => s.i))
    const grupos = filtros.grupo.length ? new Set(filtros.grupo) : undefined
    const util = pr.areaUtil ? { ligada: pr.areaUtil, todos: pr.spaces } : null
    const ag = agregados(vis, pr.people, params, grupos, util)
    // personas cuyo nivel ya no está en el modelo: no entran a ninguna cifra, pero se dicen
    const fuera = personasFueraDelModelo(pr.spaces, pr.people, grupos)
    return { pr, vis, visibles, grupos, util, ag, fuera, kpis: kpis(ag, params, fuera.total) }
  }, [pr, filtros, busqueda, soloVer, params, leyenda, colorBy, vrFoco])
  // la franja sigue a la selección: con un espacio elegido, sus cifras; si no, las de los filtros
  return useMemo(() => {
    if (!base) return null
    const sel = seleccion ? (base.pr.spaces.find((s) => s.guid === seleccion) ?? null) : null
    const kpisSel = sel ? kpis(agregados([sel], base.pr.people, params, base.grupos, base.util), params, base.fuera.total) : null
    return { ...base, sel, kpisVista: kpisSel ?? base.kpis }
  }, [base, seleccion, params])
}

export type Vista = NonNullable<ReturnType<typeof useComputeVista>>

export const VistaContext = createContext<Vista | null>(null)

/** La vista calculada (los componentes que la usan solo se montan con datos cargados). */
export function useVista(): Vista {
  const v = useContext(VistaContext)
  if (!v) throw new Error('useVista fuera de VistaContext')
  return v
}

/** Vicerrectoría en foco en los filtros (todo lo elegido cae en una sola), para colorear por sus direcciones. */
/** Colores elegidos en la leyenda para el «Color por» actual (null si no hay filtro de leyenda). */
export function useLeyendaFiltro(): string[] | null {
  const lf = useApp((s) => s.leyendaFiltro)
  const colorBy = useApp((s) => s.colorBy)
  return lf && lf.colorBy === colorBy && lf.colores.length ? lf.colores : null
}

export const useVrFoco = () => useApp((s) => padreEnFoco(s.filtros, 'vicerrectoria', 'direccion'))

// Filtros en una ventana emergente con fondo oscuro, que abre el botón «Filtros» de la barra superior (menús
// desplegables): Edificio, Nivel, Tipo de espacio (agrupado por categoría), Vicerrectoría (agrupada por dirección),
// Grupo (sub-ramas de la capa «Empleados»), Tipología, Reservable y Validación. Cada opción dice cuántos espacios
// quedan con los demás filtros.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useApp, type FiltroKey } from '../state/store.ts'
import { pasa, useLeyendaFiltro, useVista, vrTok, dirTok } from '../state/derived.ts'
import { estadoPadre, hijoOn, toggleHijo, togglePadre, PAR } from '../state/seleccion.ts'
import { ordenEdificios, ordenNivel } from '../engine/params.ts'
import { catVar, edificioVar, nombreEdificio, ordenCategoria, paletaVicerrectorias } from './colors.ts'
import { Icon } from './controls.tsx'
import { useEscape } from './Dialogo.tsx'

interface Item {
  key: string
  label: string
  n: number
  on: boolean
}
interface Grupo extends Item {
  color?: string
  parcial?: boolean
  items?: Item[]
}

function Desplegable({
  titulo,
  resumen,
  grupos,
  onGrupo,
  onItem,
  onLimpiar,
  activo,
  nota,
  alMenu,
}: {
  titulo: string
  resumen: ReactNode
  grupos: Grupo[]
  onGrupo: (key: string) => void
  onItem?: (key: string, hermanos: string[]) => void
  onLimpiar: () => void
  activo: boolean
  /** aclaración al pie del menú */
  nota?: string
  /** Avisa a la ventana cuando este menú se abre (+1) o se cierra (-1): Escape cierra primero el menú. */
  alMenu?: (d: 1 | -1) => void
}) {
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    if (!abierto || !alMenu) return
    alMenu(1)
    return () => alMenu(-1)
  }, [abierto, alMenu])
  const [q, setQ] = useState('')
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => caja.current && !caja.current.contains(e.target as Node) && setAbierto(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), setAbierto(false))
    window.addEventListener('pointerdown', fuera)
    window.addEventListener('keydown', esc, true)
    return () => {
      window.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', esc, true)
    }
  }, [abierto])
  const qq = q.trim().toLowerCase()
  const total = grupos.reduce((t, g) => t + 1 + (g.items?.length ?? 0), 0)
  const visibles = qq
    ? grupos
        .map((g) => ({ ...g, items: g.items?.filter((i) => i.label.toLowerCase().includes(qq)) }))
        .filter((g) => g.label.toLowerCase().includes(qq) || g.items?.length)
    : grupos
  const casilla = (on: boolean, parcial = false) => (
    <span
      aria-hidden
      className={`grid h-[16px] w-[16px] shrink-0 place-items-center rounded-[4px] border ${on || parcial ? 'border-ink bg-ink text-on-ink' : 'border-ink-tertiary'}`}
    >
      {on ? <Icon name="check" size={12} /> : parcial ? <span className="h-[2px] w-[8px] rounded-pill bg-on-ink" /> : null}
    </span>
  )
  return (
    <div ref={caja} className="relative min-w-0">
      <button
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
        aria-haspopup="listbox"
        className={`pressable flex h-[34px] w-full items-center gap-2 rounded-control border px-3 text-left text-label ${
          activo ? 'border-ink bg-panel' : 'border-separator bg-panel hover:bg-hover'
        }`}
      >
        <span className="text-ink-secondary">{titulo}</span>
        <span className="min-w-0 truncate font-semibold">{resumen}</span>
        <span className={`ml-auto text-ink-secondary transition ${abierto ? 'rotate-180' : ''}`}>
          <Icon name="chevron" size={14} />
        </span>
      </button>
      {abierto && (
        <div className="glass sheet-in absolute inset-x-0 top-full z-40 mt-1 p-2" role="listbox" aria-multiselectable aria-label={titulo}>
          <div className="mb-1.5 flex items-center gap-2">
            {total > 10 ? (
              <label className="flex flex-1 items-center gap-2 rounded-control bg-panel px-2 py-1.5 shadow-control">
                <Icon name="search" size={14} />
                <input autoFocus placeholder="Buscar" aria-label={`Buscar en ${titulo}`} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-label outline-none" />
              </label>
            ) : (
              <span className="flex-1" />
            )}
            {activo && (
              <button onClick={onLimpiar} className="px-1 text-caption font-medium text-ink-secondary hover:text-ink">
                Todos
              </button>
            )}
          </div>
          <ul className="max-h-[min(60vh,26rem)] overflow-y-auto">
            {visibles.map((g) => {
              const desplegado = !!g.items?.length && (abiertos.has(g.key) || !!qq)
              return (
                <li key={g.key}>
                  <div className="flex items-center">
                    <button
                      role="option"
                      aria-selected={g.on}
                      onClick={() => onGrupo(g.key)}
                      className={`flex min-h-[30px] flex-1 items-center gap-2 rounded-control px-2 text-left text-label hover:bg-hover ${g.n ? '' : 'opacity-45'}`}
                    >
                      {casilla(g.on, g.parcial)}
                      {g.color && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: g.color }} />}
                      <span className={`flex-1 truncate ${g.items ? 'font-medium' : ''}`}>{g.label}</span>
                      <span className="num text-caption text-ink-secondary">{g.n}</span>
                    </button>
                    {!!g.items?.length && (
                      <button
                        onClick={() => setAbiertos((s) => { const n = new Set(s); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n })}
                        aria-label={desplegado ? `Plegar ${g.label}` : `Ver ${g.label} por detalle`}
                        aria-expanded={desplegado}
                        className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-control text-ink-secondary hover:bg-hover hover:text-ink"
                      >
                        <span className={`transition ${desplegado ? 'rotate-180' : ''}`}>
                          <Icon name="chevron" size={14} />
                        </span>
                      </button>
                    )}
                  </div>
                  {desplegado && (
                    <ul className="mb-1 ml-[1.35rem] border-l border-separator pl-1">
                      {g.items!.map((i) => (
                        <li key={i.key}>
                          <button
                            role="option"
                            aria-selected={i.on}
                            onClick={() => onItem?.(i.key, g.items!.map((x) => x.key))}
                            className={`flex min-h-[28px] w-full items-center gap-2 rounded-control px-2 text-left text-caption hover:bg-hover ${i.n ? '' : 'opacity-45'}`}
                          >
                            {casilla(i.on)}
                            <span className="flex-1 truncate">{i.label}</span>
                            <span className="num text-ink-secondary">{i.n}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
            {!visibles.length && <li className="px-2 py-2 text-caption text-ink-secondary">Sin coincidencias</li>}
          </ul>
          {nota && <p className="mt-1.5 border-t border-separator px-2 pt-1.5 text-caption text-ink-secondary">{nota}</p>}
        </div>
      )}
    </div>
  )
}

const resumenDe = (n: number, uno: () => string, todos = 'Todos') => (n === 0 ? todos : n === 1 ? uno() : `${n} elegidos`)

function BarraFiltros({ alMenu }: { alMenu: (d: 1 | -1) => void }) {
  const v = useVista()
  const f = useApp((s) => s.filtros)
  const q = useApp((s) => s.busqueda)
  const soloVer = useApp((s) => s.soloVerificados)
  const set = useApp((s) => s.set)
  const enfocar = useApp((s) => s.enfocar)
  const limpiar = useApp((s) => s.limpiarFiltros)
  const leyenda = useLeyendaFiltro()
  const qq = q.trim().toLowerCase()

  const op = useMemo(() => {
    const cuenta = (except: FiltroKey[], clave: (s: (typeof v.pr.spaces)[number]) => [string, string?][]) => {
      const m = new Map<string, number>()
      for (const s of v.pr.spaces) {
        if (!pasa(s, f, qq, soloVer, except)) continue
        for (const [a, b] of clave(s)) {
          m.set(a, (m.get(a) ?? 0) + 1)
          if (b) m.set(`${a}|${b}`, (m.get(`${a}|${b}`) ?? 0) + 1)
        }
      }
      return m
    }
    const edif = cuenta(['edificio', 'nivel'], (s) => [[s.edificio]])
    const niv = cuenta(['nivel'], (s) => [[s.nivel]])
    const esp = cuenta(PAR.espacio, (s) => [[s.categoria, s.nombre]])
    const org = cuenta(PAR.organizacion, (s) => vrTok(s).flatMap((a) => dirTok(s).map((b) => [a, b] as [string, string])))
    const tip = cuenta(['tipologia'], (s) => [[s.tipologia]])
    const res = cuenta(['reservable'], (s) => [[s.reservable || 'Sin dato']])
    const val = cuenta(['validacion'], (s) => [[s.validacion]])
    const gru = cuenta(['grupo'], (s) => s.gruposNivel.map((g) => [g] as [string]))
    // etiquetas de nivel (NA → «Planta baja») del edificio en foco
    const etiq = new Map<string, string>()
    for (const s of v.pr.spaces) if (f.edificio.length === 1 && s.edificio === f.edificio[0] && s.nivelEtiqueta !== s.nivel) etiq.set(s.nivel, s.nivelEtiqueta)
    return { edif, niv, esp, org, gru, tip, res, val, etiq }
  }, [v.pr, f, qq, soloVer])

  const pal = useMemo(() => paletaVicerrectorias(v.pr.people), [v.pr])
  const todosEdificios = useMemo(() => [...new Set(v.pr.spaces.map((s) => s.edificio))].sort(ordenEdificios), [v.pr])
  const hijosDe = (m: Map<string, number>) => {
    const g = new Map<string, string[]>()
    for (const k of m.keys()) {
      const i = k.indexOf('|')
      if (i < 0) continue
      const p = k.slice(0, i)
      g.set(p, [...(g.get(p) ?? []), k.slice(i + 1)])
    }
    return g
  }

  // Edificio
  const gEdif: Grupo[] = todosEdificios.map((e) => ({ key: e, label: nombreEdificio(e), n: op.edif.get(e) ?? 0, on: f.edificio.includes(e), color: edificioVar(e) }))
  const cambiarEdificio = (e: string) => {
    const nuevo = f.edificio.includes(e) ? f.edificio.filter((x) => x !== e) : [...f.edificio, e]
    if (nuevo.length <= 1) enfocar(nuevo[0] ?? null)
    else set({ filtros: { ...f, edificio: nuevo } })
  }

  // Nivel (códigos; con un edificio en foco, con su etiqueta)
  const gNivel: Grupo[] = [...op.niv.keys()]
    .sort((a, b) => ordenNivel(a) - ordenNivel(b) || a.localeCompare(b))
    .map((n) => ({ key: n, label: op.etiq.get(n) ? `${n} · ${op.etiq.get(n)}` : n, n: op.niv.get(n) ?? 0, on: f.nivel.includes(n) }))
  const cambiarNivel = (n: string) => {
    const nuevo = f.nivel.includes(n) ? f.nivel.filter((x) => x !== n) : [...f.nivel, n]
    set({ filtros: { ...f, nivel: nuevo }, ...(nuevo.length === 1 && f.edificio.length === 1 ? { planta: { edificio: f.edificio[0], nivel: nuevo[0] } } : {}) })
  }

  // jerarquías: Categoría › Tipo y Vicerrectoría › Dirección
  const jerarquia = (dim: 'espacio' | 'organizacion', m: Map<string, number>, orden: (a: string, b: string) => number, color: (p: string) => string | undefined): Grupo[] => {
    const [pk, hk] = PAR[dim]
    const hijos = hijosDe(m)
    const padres = [...new Set([...hijos.keys(), ...f[pk]])].sort(orden)
    return padres.map((p) => {
      const st = estadoPadre(f, pk, hk, p)
      return {
        key: p,
        label: p,
        n: m.get(p) ?? 0,
        on: st === 'on',
        parcial: st === 'parcial',
        color: color(p),
        items: (hijos.get(p) ?? [])
          .map((h) => ({ key: `${p}|${h}`, label: h, n: m.get(`${p}|${h}`) ?? 0, on: hijoOn(f, pk, hk, `${p}|${h}`) }))
          .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)),
      }
    })
  }
  const gEsp = jerarquia('espacio', op.esp, (a, b) => ordenCategoria(a) - ordenCategoria(b) || a.localeCompare(b), catVar)
  const gOrg = jerarquia('organizacion', op.org, (a, b) => (op.org.get(b) ?? 0) - (op.org.get(a) ?? 0) || a.localeCompare(b), (p) => pal.get(p))
  const resumenPar = (dim: 'espacio' | 'organizacion', todos: string) => {
    const [pk, hk] = PAR[dim]
    const n = f[pk].length + f[hk].length
    return resumenDe(n, () => (f[pk][0] ?? f[hk][0].split('|')[1]), todos)
  }

  // Grupo (sub-ramas de la capa «Empleados»): deja los espacios de los niveles con personas del grupo y las métricas de
  // personas cuentan solo a ese grupo
  const gGrupo: Grupo[] = [...new Set([...op.gru.keys(), ...f.grupo])].sort().map((g) => ({ key: g, label: g, n: op.gru.get(g) ?? 0, on: f.grupo.includes(g) }))
  const cambiarGrupo = (g: string) => set({ filtros: { ...f, grupo: f.grupo.includes(g) ? f.grupo.filter((x) => x !== g) : [...f.grupo, g] } })

  // Tipología (del edificio), Reservable y Validación: listas simples
  const simple = (k: 'tipologia' | 'reservable' | 'validacion', m: Map<string, number>, orden?: string[]): Grupo[] =>
    [...new Set([...m.keys(), ...f[k]])]
      .sort((a, b) => (orden ? ((orden.indexOf(a) + 99) % 99) - ((orden.indexOf(b) + 99) % 99) : 0) || a.localeCompare(b))
      .map((x) => ({ key: x, label: x, n: m.get(x) ?? 0, on: f[k].includes(x) }))
  const alternar = (k: 'tipologia' | 'reservable' | 'validacion', x: string) => set({ filtros: { ...f, [k]: f[k].includes(x) ? f[k].filter((y) => y !== x) : [...f[k], x] } })
  const menuSimple = (k: 'tipologia' | 'reservable' | 'validacion', titulo: string, m: Map<string, number>, orden?: string[]) => (
    <Desplegable
      key={k}
      titulo={titulo}
      resumen={resumenDe(f[k].length, () => f[k][0])}
      grupos={simple(k, m, orden)}
      onGrupo={(x) => alternar(k, x)}
      onLimpiar={() => set({ filtros: { ...f, [k]: [] } })}
      activo={f[k].length > 0}
      alMenu={alMenu}
    />
  )

  return (
    <>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Desplegable
          titulo="Edificio"
          resumen={resumenDe(f.edificio.length, () => nombreEdificio(f.edificio[0]))}
          grupos={gEdif}
          onGrupo={cambiarEdificio}
          onLimpiar={() => enfocar(null)}
          activo={f.edificio.length > 0}
          alMenu={alMenu}
        />
        <Desplegable
          titulo="Nivel"
          resumen={resumenDe(f.nivel.length, () => op.etiq.get(f.nivel[0]) ?? f.nivel[0])}
          grupos={gNivel}
          onGrupo={cambiarNivel}
          onLimpiar={() => set({ filtros: { ...f, nivel: [] } })}
          activo={f.nivel.length > 0}
          alMenu={alMenu}
        />
        <Desplegable
          titulo="Tipo de espacio"
          resumen={resumenPar('espacio', 'Todos')}
          grupos={gEsp}
          onGrupo={(p) => set({ filtros: togglePadre(f, 'categoria', 'tipo', p) })}
          onItem={(k, hs) => set({ filtros: toggleHijo(f, 'categoria', 'tipo', k, hs) })}
          onLimpiar={() => set({ filtros: { ...f, categoria: [], tipo: [] } })}
          activo={f.categoria.length + f.tipo.length > 0}
          alMenu={alMenu}
        />
        <Desplegable
          titulo="Vicerrectoría"
          resumen={resumenPar('organizacion', 'Todas')}
          grupos={gOrg}
          onGrupo={(p) => set({ filtros: togglePadre(f, 'vicerrectoria', 'direccion', p) })}
          onItem={(k, hs) => set({ filtros: toggleHijo(f, 'vicerrectoria', 'direccion', k, hs) })}
          onLimpiar={() => set({ filtros: { ...f, vicerrectoria: [], direccion: [] } })}
          activo={f.vicerrectoria.length + f.direccion.length > 0}
          alMenu={alMenu}
        />
        <Desplegable
          titulo="Grupo"
          resumen={resumenDe(f.grupo.length, () => f.grupo[0])}
          grupos={gGrupo}
          onGrupo={cambiarGrupo}
          onLimpiar={() => set({ filtros: { ...f, grupo: [] } })}
          activo={f.grupo.length > 0}
          alMenu={alMenu}
          nota="Espacios de los niveles con personas del grupo; las métricas de personas cuentan solo a ese grupo."
        />
        {menuSimple('tipologia', 'Tipología', op.tip)}
        {menuSimple('reservable', 'Reservable', op.res, ['Sí', 'No'])}
        {menuSimple('validacion', 'Validación', op.val, ['Completo', 'Por validar'])}
      </div>
      <label className="mt-3 flex h-[34px] items-center gap-2 rounded-control border border-separator bg-panel px-2.5">
        <Icon name="search" size={14} />
        <input placeholder="Buscar ID o nombre" aria-label="Buscar espacios" value={q} onChange={(e) => set({ busqueda: e.target.value })} className="min-w-0 flex-1 bg-transparent text-label outline-none" />
      </label>
      <div className="mt-4 flex items-center gap-2 border-t border-separator pt-3">
        <span className="num text-caption text-ink-secondary">
          {v.vis.length} de {v.pr.spaces.length} espacios
          {leyenda && ` · ${leyenda.length} de la leyenda`}
        </span>
        {activosDe(f, q) + (leyenda?.length ?? 0) > 0 && (
          <button onClick={limpiar} className="pressable ml-auto flex h-[32px] items-center gap-1.5 rounded-control px-2.5 text-label font-medium text-ink-secondary hover:bg-hover hover:text-ink">
            <Icon name="reset" size={14} /> Limpiar
          </button>
        )}
      </div>
    </>
  )
}

/** Filtros elegidos (cada valor cuenta uno) más la búsqueda. */
function activosDe(f: Record<FiltroKey, string[]>, q: string) {
  return Object.values(f).reduce((t, x) => t + x.length, 0) + (q.trim() ? 1 : 0)
}

/** Cuántos filtros hay puestos, para el botón de la barra superior. */
export function useFiltrosActivos() {
  const f = useApp((s) => s.filtros)
  const q = useApp((s) => s.busqueda)
  const leyenda = useLeyendaFiltro()
  return activosDe(f, q) + (leyenda?.length ?? 0)
}

/** La ventana emergente: fondo oscuro, clic fuera o Escape la cierran (Escape cierra antes un menú abierto). */
export function VentanaFiltros() {
  const abierta = useApp((s) => s.filtrosAbiertos)
  const set = useApp((s) => s.set)
  const [menus, setMenus] = useState(0)
  const alMenu = useCallback((d: 1 | -1) => setMenus((n) => Math.max(0, n + d)), [])
  const cerrar = () => set({ filtrosAbiertos: false })
  useEscape(cerrar, abierta && menus === 0)
  if (!abierta) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-black/60 p-4 pt-[8vh]" onClick={cerrar}>
      <div role="dialog" aria-modal aria-label="Filtros" className="panel h-fit w-[min(46rem,100%)] shadow-sheet" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between gap-3 border-b border-separator px-panel-pad py-3">
          <h2 className="flex items-center gap-2 text-headline">
            <Icon name="filter" /> Filtros
          </h2>
          <button onClick={cerrar} className="pressable rounded-control p-1.5 hover:bg-hover" aria-label="Cerrar filtros">
            <Icon name="close" />
          </button>
        </header>
        <div className="px-panel-pad py-4">
          <BarraFiltros alMenu={alMenu} />
        </div>
      </div>
    </div>,
    document.body,
  )
}

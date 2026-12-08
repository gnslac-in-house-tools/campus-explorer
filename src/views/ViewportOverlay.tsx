// Barra del visor (color, vista, encuadre y navegación por edificio) y lo que flota sobre él: separar niveles abajo a
// la izquierda y la leyenda abajo a la derecha. Los filtros están en una ventana emergente (botón «Filtros» de la barra superior, Filtros.tsx).
import { useMemo, useState } from 'react'
import { edificioFoco, useApp, type ColorBy } from '../state/store.ts'
import { useLeyendaFiltro, useVista, useVrFoco } from '../state/derived.ts'
import { ordenEdificios } from '../engine/params.ts'
import { leyendaResaltado, esquema, catVar, edificioVar, nombreEdificio, type Esquema } from './colors.ts'
import { fmt } from '../engine/format.ts'
import { BarButton, Icon, Segmented } from './controls.tsx'
import { encuadreDe, useEncuadre } from './scene/Viewport3D.tsx'
import { useEncuadrePlanta } from './plan/encuadrePlanta.ts'

const MULTI = '__varios'

const COLORES: { value: ColorBy; label: string; title?: string }[] = [
  { value: 'categoria', label: 'Categoría' },
  { value: 'edificio', label: 'Edificio' },
  { value: 'vicerrectoria', label: 'Vicerrectoría' },
  { value: 'direccion', label: 'Dirección' },
  { value: 'ppp', label: 'Persona : puesto' },
  { value: 'personas', label: 'Personas', title: 'Capa Empleados: personas por espacio y total de cada nivel' },
  { value: 'validacion', label: 'Validación' },
]

/** Conjunto ‹ edificio › : navega edificio por edificio en cualquier vista. */
function NavEdificios() {
  const { pr } = useVista()
  const foco = useApp((s) => edificioFoco(s.filtros))
  const enfocar = useApp((s) => s.enfocar)
  const n = useApp((s) => s.filtros.edificio.length)
  const multi = n > 1
  const edificios = useMemo(() => [...new Set(pr.spaces.map((s) => s.edificio))].sort(ordenEdificios), [pr])
  const i = foco ? edificios.indexOf(foco) : -1
  const mover = (paso: number) => {
    if (!edificios.length) return
    enfocar(edificios[i < 0 ? (paso > 0 ? 0 : edificios.length - 1) : (i + paso + edificios.length) % edificios.length])
  }
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        onClick={() => enfocar(null)}
        aria-pressed={!n}
        className={`pressable flex h-[30px] items-center gap-1.5 rounded-control px-2.5 text-label font-medium max-[420px]:px-2 ${n ? 'text-ink-secondary hover:bg-hover hover:text-ink' : 'bg-hover text-ink'}`}
      >
        <Icon name="layers" size={14} />
        <span className="max-[420px]:sr-only">Conjunto</span>
      </button>
      <div className="flex items-center rounded-control">
        <button onClick={() => mover(-1)} aria-label="Edificio anterior" title="Edificio anterior" className="pressable grid h-[30px] w-[30px] place-items-center rounded-control text-ink-secondary hover:bg-hover hover:text-ink">
          <span className="rotate-90">
            <Icon name="chevron" size={14} />
          </span>
        </button>
        <span className="flex items-center gap-1.5 rounded-control pl-2 hover:bg-hover">
          {foco && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: edificioVar(foco) }} />}
          <select value={multi ? MULTI : foco ?? ''} onChange={(e) => e.target.value !== MULTI && enfocar(e.target.value || null)} aria-label="Edificio" className="h-[30px] max-w-[11rem] bg-transparent pr-1 text-label font-medium max-[420px]:max-w-[7.5rem]">
            <option value="">Planta de conjunto</option>
            {multi && <option value={MULTI}>{`${n} edificios`}</option>}
            {edificios.map((e) => (
              <option key={e} value={e}>
                {nombreEdificio(e)}
              </option>
            ))}
          </select>
        </span>
        <button onClick={() => mover(1)} aria-label="Edificio siguiente" title="Edificio siguiente" className="pressable grid h-[30px] w-[30px] place-items-center rounded-control text-ink-secondary hover:bg-hover hover:text-ink">
          <span className="-rotate-90">
            <Icon name="chevron" size={14} />
          </span>
        </button>
      </div>
    </div>
  )
}

/**
 * Barra superior del visor (horizontal, arriba de la ventana, no flotando sobre ella): filtros, color, vista,
 * encuadre y navegación por edificio. En el celular es una sola fila que se desliza de lado.
 */
export function BarraVisor() {
  const colorBy = useApp((s) => s.colorBy)
  const vista = useApp((s) => s.vista)
  const focos = useApp((s) => s.filtros.edificio)
  const set = useApp((s) => s.set)
  return (
    <div className="relative z-20 shrink-0 border-b border-separator bg-panel-sunken">
      {/* escritorio: una sola barra. Celular: Filtros y edificios arriba; Color y Vista abajo, deslizables de lado */}
      <div className="flex min-h-[var(--alto-barra-visor)] flex-wrap items-center gap-2 px-2 py-2">
        <div className="lg:order-last lg:ml-auto">
          <NavEdificios />
        </div>
        <div className="no-scrollbar -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 overflow-x-auto px-2 [mask-image:linear-gradient(to_right,black_88%,transparent)] lg:contents">
          {/* color: un selector compacto (siete botones a la vista hacían ruido) */}
          <label className="pressable relative flex h-[30px] shrink-0 items-center gap-1.5 rounded-control pl-2.5 pr-7 text-label hover:bg-hover">
            <span className="text-ink-secondary">Color</span>
            <select
              value={colorBy}
              onChange={(e) => set({ colorBy: e.target.value as ColorBy })}
              aria-label="Color por"
              className="cursor-pointer appearance-none bg-transparent font-medium text-ink outline-none [field-sizing:content]"
            >
              {COLORES.map((c) => (
                <option key={c.value} value={c.value} title={c.title}>
                  {c.label}
                </option>
              ))}
            </select>
            <span aria-hidden className="pointer-events-none absolute right-2 text-ink-secondary">
              <Icon name="chevron" size={14} />
            </span>
          </label>
          <Segmented
            label="Vista"
            size="sm"
            quieto
            value={vista}
            onChange={(v) => set({ vista: v })}
            options={[
              { value: 'dividida', label: 'Dividida', title: 'Plantas a la izquierda, 3D a la derecha' },
              { value: '3d', label: '3D' },
              { value: 'planta', label: 'Planta 2D' },
            ]}
          />
          {/* encuadre: en el 3D, los edificios en foco; en la planta, el edificio o el conjunto que muestra */}
          <BarButton
            label={vista === 'planta' ? 'Encuadrar la planta' : focos.length ? (focos.length > 1 ? 'Encuadrar los edificios' : 'Encuadrar el edificio') : 'Encuadrar todo'}
            onClick={() => {
              if (vista !== '3d') useEncuadrePlanta.getState().pedir()
              if (vista !== 'planta') useEncuadre.getState().pedir(encuadreDe(focos))
            }}
          >
            <Icon name="frame" />
          </BarButton>
          <span aria-hidden className="w-4 shrink-0 lg:hidden" />
        </div>
      </div>
    </div>
  )
}

function Leyenda() {
  const { pr } = useVista()
  const colorBy = useApp((s) => s.colorBy)
  const p = useApp((s) => s.params)
  const vrFoco = useVrFoco()
  const resaltado = useApp((s) => s.resaltado)
  const esq = useMemo(
    // la vista previa del asistente de liga reemplaza los colores (y la leyenda) de «Color por»
    (): Esquema => (resaltado ? { color: () => '', leyenda: leyendaResaltado(resaltado), titulo: 'Vista previa de la liga' } : esquema(colorBy, pr.spaces, pr.people, p, vrFoco)),
    [resaltado, colorBy, pr, p, vrFoco],
  )
  // clic en un elemento: filtra el modelo (y las cifras) a sus espacios; Ctrl/⌘ + clic suma varios
  const elegidos = useLeyendaFiltro()
  const set = useApp((s) => s.set)
  const elegir = (color: string, sumar: boolean) => {
    const ya = elegidos ?? []
    const colores = ya.includes(color) ? ya.filter((c) => c !== color) : sumar ? [...ya, color] : [color]
    set({ leyendaFiltro: colores.length ? { colorBy, colores } : null })
  }
  return (
    <div className="glass max-w-[17rem] px-2 py-2" aria-label="Leyenda">
      {esq.titulo && <div className="eyebrow mb-1 px-1">{esq.titulo}</div>}
      <ul className="text-caption">
        {esq.leyenda.map((l) => {
          const on = !!elegidos?.includes(l.color)
          return (
            <li key={l.clave}>
              {resaltado ? (
                <span className="flex items-center gap-2 px-1 py-[1px]">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: l.color }} />
                  <span className="truncate">{l.etiqueta}</span>
                </span>
              ) : (
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={(e) => elegir(l.color, e.ctrlKey || e.metaKey)}
                  title={on ? 'Quitar este filtro' : 'Ver solo estos espacios (Ctrl/⌘ + clic: sumar)'}
                  className={`pressable flex w-full items-center gap-2 rounded-[4px] px-1 py-[1px] text-left hover:bg-hover ${elegidos && !on ? 'opacity-45' : ''} ${on ? 'font-semibold' : ''}`}
                >
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: l.color }} />
                  <span className="truncate">{l.etiqueta}</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {elegidos && (
        <button type="button" onClick={() => set({ leyendaFiltro: null })} className="pressable mt-1 flex items-center gap-1 px-1 text-caption font-medium text-ink-secondary hover:text-ink">
          <Icon name="reset" size={12} /> Ver todos
        </button>
      )}
      {esq.nota && <p className="mt-1 px-1 text-caption text-ink-secondary">{esq.nota}</p>}
    </div>
  )
}

/** Lo que flota dentro de la ventana del visor: la leyenda (plegable en el celular) y, en el celular, el espacio elegido. */
export function ViewportOverlay() {
  const [leyenda, setLeyenda] = useState(() => typeof window === 'undefined' || window.innerWidth >= 640)
  return (
    <>
      <SeleccionMovil />
      <div className="pointer-events-auto absolute bottom-3 right-3 z-10 flex flex-col items-end gap-1.5">
        {leyenda && <Leyenda />}
        <button onClick={() => setLeyenda(!leyenda)} aria-expanded={leyenda} className="pressable glass px-2.5 py-1 text-caption font-medium sm:hidden">
          {leyenda ? 'Ocultar leyenda' : 'Leyenda'}
        </button>
      </div>
    </>
  )
}

/** En pantallas chicas el panel queda abajo: una tarjeta con el espacio elegido y el atajo a su ficha. */
function SeleccionMovil() {
  const { pr } = useVista()
  const sel = useApp((s) => s.seleccion)
  const set = useApp((s) => s.set)
  const s = sel ? pr.spaces.find((x) => x.guid === sel) : null
  if (!s) return null
  return (
    <div className="glass pointer-events-auto absolute left-2 right-2 top-2 z-10 flex items-center gap-2 px-3 py-2 lg:hidden">
      <span aria-hidden className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: catVar(s.categoria) }} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-label font-semibold">
          {s.id} · {s.nombre}
        </div>
        <div className="num truncate text-caption text-ink-secondary">
          {fmt(s.area, 1)} m² · {s.puestos} puestos · {s.nCuarto} personas
        </div>
      </div>
      <button
        onClick={() => document.getElementById('panel-lateral')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        className="pressable shrink-0 rounded-control bg-ink px-2.5 py-1 text-caption font-medium text-on-ink"
      >
        Ficha
      </button>
      <button onClick={() => set({ seleccion: null })} aria-label="Quitar selección" className="pressable grid h-[28px] w-[28px] shrink-0 place-items-center rounded-pill hover:bg-hover">
        <Icon name="close" size={12} />
      </button>
    </div>
  )
}

/** Controles propios del 3D (abajo a la izquierda de su panel). */
export function Controles3D() {
  const separar = useApp((s) => s.separar)
  const ocultar = useApp((s) => s.ocultar)
  const set = useApp((s) => s.set)
  const { vis, pr } = useVista()
  return (
        <div className="glass pointer-events-auto absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-7.5rem)] flex-wrap sm:max-w-[calc(100%-1.5rem)] items-center gap-x-3 gap-y-1 px-3 py-2">
          <label className="flex items-center gap-2 text-caption">
            <span className="eyebrow">
              Separar<span className="hidden sm:inline"> niveles</span>
            </span>
            <input type="range" min={0} max={12} step={0.5} value={separar} onChange={(e) => set({ separar: parseFloat(e.target.value) })} aria-label="Separar niveles (m)" className="w-20 accent-[var(--ink)] sm:w-28" />
            <span className="num w-9 text-right">{separar} m</span>
          </label>
          <label className="flex items-center gap-1.5 text-caption">
            <input type="checkbox" checked={ocultar} onChange={(e) => set({ ocultar: e.target.checked })} className="h-4 w-4 accent-[var(--ink)]" />
            Ocultar<span className="hidden sm:inline"> no filtrados</span>
          </label>
          <span className="num hidden text-caption text-ink-secondary sm:inline">
            {vis.length}/{pr.spaces.length}
          </span>
        </div>
  )
}

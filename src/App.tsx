// Distribución (la de gfit): barra superior, franja de KPIs, visor a la izquierda y panel a la derecha. Sin carpeta
// abierta, la bienvenida; la ventana de datos se abre encima de todo.
import { useEffect, useState } from 'react'
import { CARGA_DE_ENTRADAS, SHAREPOINT, carpetaEmbebida } from './io/embebido.ts'
import { useApp, type Tab } from './state/store.ts'
import { useProyecto } from './state/proyecto.ts'
import { VistaContext, useComputeVista } from './state/derived.ts'
import { KpiStrip } from './views/KpiStrip.tsx'
import { VentanaFiltros, useFiltrosActivos } from './views/Filtros.tsx'
import { Viewport3D } from './views/scene/Viewport3D.tsx'
import { Plan2D } from './views/plan/Plan2D.tsx'
import { BarraVisor, Controles3D, ViewportOverlay } from './views/ViewportOverlay.tsx'
import { EtiquetaFoco, anilloFoco, useFoco } from './views/Foco.tsx'
import { ModeloPanel } from './views/panels/ModeloPanel.tsx'
import { FichaFlotante } from './views/FichaEspacio.tsx'
import { VicerrectoriasPanel } from './views/panels/VicerrectoriasPanel.tsx'
import { EmpleadosPanel, useHayEmpleados } from './views/panels/EmpleadosPanel.tsx'
import { Calculadora } from './views/panels/Calculadora.tsx'
import { RecorridosPanel } from './views/panels/RecorridosPanel.tsx'
import { RecorridosOverlay } from './views/recorridos/RecorridosOverlay.tsx'
import { IndicadorGuardado, PanelCarpeta } from './views/Fuentes.tsx'
import { BotonAvisos } from './views/Avisos.tsx'
import { SelloDatos } from './views/SelloDatos.tsx'
import { Bienvenida, ElegirModelo } from './views/Bienvenida.tsx'
import { PanelEntradas } from './views/Entradas.tsx'
import { VentanaDatos } from './views/datos/VentanaDatos.tsx'
import { NuevaMadre } from './views/datos/NuevaMadre.tsx'
import { Asistente } from './views/liga/Asistente.tsx'
import { BarButton, BotonIcono, Icon, Segmented } from './views/controls.tsx'
import { useTema } from './views/theme.ts'
import { atajoHistorial, enCampoTexto } from './views/atajos.ts'

let devAbierta = false


export function App() {
  const vista = useComputeVista()
  const carga = useApp((s) => s.carga)
  const carpeta = useProyecto((s) => s.carpeta)
  const errorCarpeta = useApp((s) => s.errorCarpeta)
  const [sinCarpeta, setSinCarpeta] = useState(false)

  useEffect(() => {
    // modo de desarrollo: ?carpeta=dev abre la carpeta de CAMPUS_CARPETA sin la bienvenida (no entra al build).
    // Una sola vez aunque StrictMode corra el efecto dos veces.
    if (import.meta.env.DEV && !devAbierta && new URLSearchParams(window.location.search).get('carpeta') === 'dev') {
      devAbierta = true
      void import('./io/carpetaDev.ts').then(({ carpetaDev }) => useApp.getState().usarCarpeta(carpetaDev()))
    }
    // build de un solo archivo: abre la carpeta que va dentro del HTML, sin la bienvenida
    if (SHAREPOINT && !devAbierta) {
      devAbierta = true
      void carpetaEmbebida().then((c) => {
        if (c) return useApp.getState().usarCarpeta(c)
        setSinCarpeta(true)
      }).catch(() => setSinCarpeta(true))
    }
  }, [])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const s = useApp.getState()
      if (s.panelCarpeta) s.set({ panelCarpeta: false })
      else if (s.datos) s.set({ datos: false })
      else if (s.calculadora) s.set({ calculadora: false })
      else if (s.seleccion) s.set({ seleccion: null })
      // nada abierto ni elegido: de regreso al inicio (todo el campus). Lo que se escribe en un campo no cuenta.
      else if (!enCampoTexto()) s.alInicio()
    }
    // Deshacer / rehacer del proyecto: Ctrl+Z (Cmd+Z en Mac), Ctrl+Y o Ctrl+Shift+Z. No se meten con el texto
    // que se está escribiendo, ni con el asistente abierto (que maneja su propio Ctrl+Z).
    const historial = (e: KeyboardEvent) => {
      const atajo = atajoHistorial(e)
      if (!atajo) return
      const s = useProyecto.getState()
      if (s.asistenteAbierto || enCampoTexto()) return
      e.preventDefault()
      if (atajo === 'deshacer') s.deshacer()
      else s.rehacer()
    }
    window.addEventListener('keydown', esc)
    window.addEventListener('keydown', historial)
    return () => {
      window.removeEventListener('keydown', esc)
      window.removeEventListener('keydown', historial)
    }
  }, [])

  if (!carpeta && SHAREPOINT && !sinCarpeta && !errorCarpeta) {
    return <div className="grid h-full place-items-center text-sm text-[var(--ink-secondary)]">Abriendo los datos…</div>
  }

  if (!carpeta) {
    return (
      <div className="flex h-full flex-col overflow-y-auto">
        <Bienvenida />
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:overflow-hidden">
      <TopBar />
      {vista ? (
        <VistaContext.Provider value={vista}>
          <Cuerpo />
        </VistaContext.Provider>
      ) : (
        <Cargando estado={carga?.estado} mensaje={carga?.mensaje} />
      )}
      {CARGA_DE_ENTRADAS && <PanelCarpeta />}
      {CARGA_DE_ENTRADAS && <PanelEntradas />}
      <VentanaDatos />
      <ElegirModelo />
      <NuevaMadre />
      <Asistente />
    </div>
  )
}

function TopBar() {
  const soloVer = useApp((s) => s.soloVerificados)
  const calc = useApp((s) => s.calculadora)
  const set = useApp((s) => s.set)
  const data = useApp((s) => s.data)
  const datos = useApp((s) => s.datos)
  const filtrosAbiertos = useApp((s) => s.filtrosAbiertos)
  const nFiltros = useFiltrosActivos()
  const carpeta = useProyecto((s) => s.carpeta)
  const tema = useTema((s) => s.tema)
  const alternar = useTema((s) => s.alternar)
  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-6 gap-y-2 px-gutter py-2">
      <div className="flex min-w-0 items-baseline gap-2">
        <h1 className="truncate text-headline">
          Campus Explorer
        </h1>
        <span className="hidden text-caption text-ink-secondary xl:inline">Discovery &amp; Analysis · staff y faculty</span>
        <SelloDatos />
      </div>
      {/* tres grupos separados por aire: qué datos se ven (verificados, filtros) · herramientas y carpeta · tema y marca */}
      <div className="ml-auto flex items-center gap-1">
        <Segmented
          label="Espacios verificados"
          size="sm"
          value={soloVer ? 'ver' : 'todos'}
          onChange={(v) => set({ soloVerificados: v === 'ver' })}
          options={[
            { value: 'todos', label: 'Todos' },
            { value: 'ver', label: <><span className="sm:hidden">Verificados</span><span className="hidden sm:inline">Solo verificados</span></>, title: 'Solo espacios con validación completa' },
          ]}
        />
        <BarButton label={nFiltros ? `Filtros: ${nFiltros} ${nFiltros === 1 ? 'activo' : 'activos'}` : 'Filtros'} active={filtrosAbiertos} onClick={() => set({ filtrosAbiertos: !filtrosAbiertos })} disabled={!data}>
          <Icon name="filter" /> <span className="hidden sm:inline">Filtros</span>
          {/* la insignia flota sobre la esquina: que aparezca no ensancha el botón ni mueve la barra */}
          {nFiltros > 0 && (
            <span className="num pointer-events-none absolute -right-1 -top-1 grid h-[16px] min-w-[16px] place-items-center rounded-pill bg-ink px-1 text-[0.6875rem] font-semibold text-on-ink">{nFiltros}</span>
          )}
        </BarButton>
      </div>
      {/* herramientas: solo íconos (el nombre al pasar el puntero) y la carpeta, en gris, con su estado de guardado */}
      <div className="flex items-center gap-0.5 text-ink-secondary">
        <BotonIcono label="Calculadora de KPIs" active={calc} onClick={() => set({ calculadora: !calc })} disabled={!data}>
          <Icon name="calc" />
        </BotonIcono>
        <BotonIcono label="Datos: tablas madre, ramas y sub-ramas" active={datos} onClick={() => set({ datos: !datos })} disabled={!carpeta}>
          <Icon name="table" />
        </BotonIcono>
        {CARGA_DE_ENTRADAS && <BotonAvisos />}
        {CARGA_DE_ENTRADAS && (
          <button
            onClick={() => set({ panelCarpeta: true })}
            aria-label={carpeta ? `Carpeta: ${carpeta.nombre}` : 'Carpeta'}
            title={carpeta ? `Carpeta: ${carpeta.nombre}` : 'Elegir carpeta'}
            className="pressable ml-1 inline-flex h-[28px] items-center gap-1.5 rounded-control px-2 text-caption hover:bg-hover hover:text-ink"
          >
            <Icon name="folder" size={15} />
            <span className="hidden max-w-[9rem] truncate lg:inline">{carpeta?.nombre || 'Carpeta'}</span>
            <IndicadorGuardado compacto />
          </button>
        )}
      </div>
      <div className="flex items-center gap-3">
        <BotonIcono label={tema === 'dark' ? 'Tema claro' : 'Tema oscuro'} onClick={alternar}>
          <Icon name={tema === 'dark' ? 'sun' : 'moon'} />
        </BotonIcono>
        <span className="hidden text-label font-semibold tracking-tight md:inline">Gensler</span>
      </div>
    </header>
  )
}

/**
 * Las cuatro pestañas arriba del panel lateral, a la altura de la barra del visor (Color · Vista · edificios). Cambiar
 * de pestaña cambia también el «Color por» que le corresponde.
 */
function PestanasPanel() {
  const tab = useApp((s) => s.tab)
  const set = useApp((s) => s.set)
  const hayEmpleados = useHayEmpleados()
  const pestanas: { value: Tab; label: string; disabled?: boolean; title?: string }[] = [
    { value: 'modelo', label: 'Modelo' },
    { value: 'vicerrectorias', label: 'Vicerrectorías' },
    {
      value: 'empleados',
      label: 'Empleados',
      disabled: !hayEmpleados,
      title: hayEmpleados
        ? 'Capa Empleados: personas por edificio y nivel'
        : 'Para verla, liga una sub-rama de personas a la capa Empleados: Datos → sub-rama → Ligar… → Varias propiedades (Edificio + Nivel) → Aprobar',
    },
    { value: 'recorridos', label: 'Recorridos', title: 'Minutos caminando desde cada base a estacionamiento, aulas, alimentos, salud y accesos' },
    { value: 'escenarios', label: 'Escenarios', disabled: true, title: 'Pendiente: los tres escenarios de regreso se definen con el cliente' },
  ]
  // Recorridos se lee en planta (lámina de movilidad); el 3D sigue a un clic en la barra del visor
  const ir = (t: Tab) =>
    set(t === 'vicerrectorias' ? { tab: t, colorBy: 'vicerrectoria' } : t === 'empleados' ? { tab: t, colorBy: 'personas' } : t === 'recorridos' ? { tab: t, vista: 'planta' } : { tab: t })
  return (
    <nav aria-label="Pestañas" className="sticky top-0 z-20 box-content flex h-[var(--alto-barra-visor)] shrink-0 border-b border-separator bg-panel-sunken">
      <div role="tablist" aria-label="Pestañas" className="flex min-w-0 flex-1">
        {pestanas.map((p) => {
          const on = p.value === tab
          return (
            <button
              key={p.value}
              role="tab"
              aria-selected={on}
              disabled={p.disabled}
              title={p.title}
              onClick={() => ir(p.value)}
              className={`pressable relative min-w-0 flex-1 truncate px-1 text-label font-medium transition-colors disabled:opacity-40 ${on ? 'text-ink' : 'text-ink-secondary hover:text-ink disabled:hover:text-ink-secondary'}`}
            >
              {p.label}
              {on && <span aria-hidden className="absolute inset-x-2 bottom-0 h-[2px] rounded-pill bg-ink" />}
            </button>
          )
        })}
      </div>
    </nav>
  )
}

function Cuerpo() {
  const tab = useApp((s) => s.tab)
  const vista = useApp((s) => s.vista)
  const foco = useFoco()
  return (
    <>
      <VentanaFiltros />
      <KpiStrip />
      {/* en pantallas angostas el panel baja debajo del visor y se desplaza toda la página */}
      <div className="relative flex shrink-0 flex-col gap-gutter p-gutter lg:min-h-0 lg:flex-1 lg:shrink lg:flex-row lg:overflow-hidden">
        <main
          className={`panel relative flex min-w-0 shrink-0 flex-col overflow-hidden lg:h-auto lg:flex-1 lg:shrink ${vista === 'dividida' ? 'h-[88svh]' : 'h-[70svh]'}`}
          aria-label="Visor"
        >
          <BarraVisor />
          <div className="relative min-h-0 flex-1">
            {vista === 'planta' ? (
              <Plan2D />
            ) : vista === 'dividida' ? (
              // pantalla dividida: plantas a la izquierda (arriba en pantallas angostas), 3D a la derecha
              <div className="flex h-full flex-col lg:flex-row">
                <div className="relative min-h-0 flex-1 border-b border-separator lg:border-b-0 lg:border-r">
                  <Plan2D />
                </div>
                <div className="relative min-h-0 flex-1">
                  <Viewport3D />
                  <Controles3D />
                </div>
              </div>
            ) : (
              <>
                <Viewport3D />
                <Controles3D />
              </>
            )}
            {tab === 'recorridos' ? <RecorridosOverlay /> : <ViewportOverlay />}
            <FichaFlotante />
          </div>
        </main>
        <aside
          id="panel-lateral"
          aria-label={tab === 'vicerrectorias' ? 'Vicerrectorías' : tab === 'empleados' ? 'Empleados' : tab === 'recorridos' ? 'Recorridos' : 'Tablero del modelo'}
          className="panel shrink-0 overflow-x-hidden [scrollbar-gutter:stable] lg:w-[calc((100%-var(--gutter))/4)] lg:overflow-y-auto"
          style={anilloFoco(foco)}
        >
          <PestanasPanel />
          {tab !== 'recorridos' && <EtiquetaFoco variante="barra" />}
          {tab === 'vicerrectorias' ? <VicerrectoriasPanel /> : tab === 'empleados' ? <EmpleadosPanel /> : tab === 'recorridos' ? <RecorridosPanel /> : <ModeloPanel />}
        </aside>
        <Calculadora />
      </div>
    </>
  )
}

function Cargando({ estado, mensaje }: { estado?: string; mensaje?: string }) {
  const set = useApp((s) => s.set)
  const preguntando = useApp((s) => !!s.preguntaModelo)
  return (
    <div className="grid flex-1 place-items-center p-8">
      <div className="panel max-w-md px-8 py-7 text-center">
        {estado === 'error' ? (
          <>
            <h2 className="text-headline">No se pudo leer el modelo</h2>
            <p className="mt-2 text-body text-ink-secondary">{mensaje}</p>
          </>
        ) : estado === 'cargando' ? (
          <>
            <div className="mx-auto mb-4 h-1 w-40 overflow-hidden rounded-pill bg-fill">
              <div className="h-full w-1/3 animate-[carga_1.2s_ease-in-out_infinite] rounded-pill bg-ink" />
            </div>
            <h2 className="text-headline">Leyendo el modelo del campus…</h2>
            {mensaje && <p className="mt-2 text-caption text-ink-secondary">{mensaje}</p>}
          </>
        ) : (
          <>
            <h2 className="text-headline">{preguntando ? 'Elige el modelo' : 'Abriendo la carpeta…'}</h2>
          </>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {CARGA_DE_ENTRADAS && (
            <button onClick={() => set({ panelCarpeta: true })} className="pressable rounded-control bg-fill px-4 py-2 text-label font-medium hover:bg-hover">
              Carpeta…
            </button>
          )}
          <button onClick={() => set({ datos: true })} className="pressable rounded-control bg-ink px-4 py-2 text-label font-medium text-on-ink">
            Abrir datos
          </button>
        </div>
      </div>
    </div>
  )
}

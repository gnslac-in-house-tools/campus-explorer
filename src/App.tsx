// Distribución (la de gfit): barra superior, franja de KPIs, visor a la izquierda y panel a la derecha.
import { useEffect } from 'react'
import { useApp, type Tab } from './state/store.ts'
import { useProyecto } from './state/proyecto.ts'
import { VistaContext, useComputeVista } from './state/derived.ts'
import { KpiStrip } from './views/KpiStrip.tsx'
import { BarraFiltros } from './views/Filtros.tsx'
import { Viewport3D } from './views/scene/Viewport3D.tsx'
import { Plan2D } from './views/plan/Plan2D.tsx'
import { BarraVisor, Controles3D, ViewportOverlay } from './views/ViewportOverlay.tsx'
import { EtiquetaFoco, anilloFoco, useFoco } from './views/Foco.tsx'
import { ModeloPanel } from './views/panels/ModeloPanel.tsx'
import { FichaFlotante } from './views/FichaEspacio.tsx'
import { VicerrectoriasPanel } from './views/panels/VicerrectoriasPanel.tsx'
import { Calculadora } from './views/panels/Calculadora.tsx'
import { Fuentes, SoltarArchivos } from './views/Fuentes.tsx'
import { BarButton, Icon, Segmented } from './views/controls.tsx'
import { useTema } from './views/theme.ts'

export function App() {
  const vista = useComputeVista()
  const cargas = useApp((s) => s.cargas)
  const cargarEntrada = useApp((s) => s.cargarEntrada)

  useEffect(() => {
    void cargarEntrada()
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const s = useApp.getState()
      if (s.fuentes) s.set({ fuentes: false })
      else if (s.calculadora) s.set({ calculadora: false })
      else s.set({ seleccion: null })
    }
    // Deshacer / rehacer del proyecto: Ctrl+Z (Cmd+Z en Mac), Ctrl+Y o Ctrl+Shift+Z. No se meten con el texto
    // que se está escribiendo, ni con el asistente abierto (que maneja su propio Ctrl+Z).
    const historial = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const k = e.key.toLowerCase()
      const deshacer = k === 'z' && !e.shiftKey
      const rehacer = k === 'y' || (k === 'z' && e.shiftKey)
      if (!deshacer && !rehacer) return
      const s = useProyecto.getState()
      if (s.asistenteAbierto) return
      const el = document.activeElement
      if (el instanceof HTMLElement && (el.matches('input, textarea, select, [contenteditable]') || el.isContentEditable)) return
      e.preventDefault()
      if (deshacer) s.deshacer()
      else s.rehacer()
    }
    window.addEventListener('keydown', esc)
    window.addEventListener('keydown', historial)
    return () => {
      window.removeEventListener('keydown', esc)
      window.removeEventListener('keydown', historial)
    }
  }, [cargarEntrada])

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:overflow-hidden">
      <TopBar />
      {vista ? (
        <VistaContext.Provider value={vista}>
          <Cuerpo />
        </VistaContext.Provider>
      ) : (
        <Cargando estado={cargas.modelo?.estado} mensaje={cargas.modelo?.mensaje} />
      )}
      <Fuentes />
      <SoltarArchivos />
    </div>
  )
}

function TopBar() {
  const tab = useApp((s) => s.tab)
  const soloVer = useApp((s) => s.soloVerificados)
  const calc = useApp((s) => s.calculadora)
  const set = useApp((s) => s.set)
  const data = useApp((s) => s.data)
  const tema = useTema((s) => s.tema)
  const alternar = useTema((s) => s.alternar)
  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-gutter py-2">
      <div className="flex min-w-0 items-baseline gap-2">
        <h1 className="truncate text-headline">
          Campus Explorer
        </h1>
        <span className="hidden text-caption text-ink-secondary xl:inline">Discovery &amp; Analysis · staff y faculty</span>
      </div>
      <nav className="order-last w-full overflow-x-auto no-scrollbar sm:order-none sm:mx-auto sm:w-auto" aria-label="Pestañas">
        <Segmented<Tab>
          label="Pestañas"
          value={tab}
          onChange={(t) => set(t === 'vicerrectorias' ? { tab: t, colorBy: 'vicerrectoria' } : { tab: t })}
          options={[
            { value: 'modelo', label: 'Modelo' },
            { value: 'vicerrectorias', label: 'Vicerrectorías' },
            { value: 'escenarios', label: 'Escenarios', disabled: true, title: 'Pendiente: los tres escenarios de regreso se definen con el cliente' },
          ]}
        />
      </nav>
      <div className="ml-auto flex items-center gap-1 sm:ml-0">
        <Segmented
          label="Datos"
          size="sm"
          value={soloVer ? 'ver' : 'todos'}
          onChange={(v) => set({ soloVerificados: v === 'ver' })}
          options={[
            { value: 'todos', label: 'Todos' },
            { value: 'ver', label: <><span className="sm:hidden">Verificados</span><span className="hidden sm:inline">Solo verificados</span></>, title: 'Solo espacios con validación completa' },
          ]}
        />
        <BarButton label="Calculadora de KPIs" active={calc} onClick={() => set({ calculadora: !calc })} disabled={!data}>
          <Icon name="calc" /> <span className="hidden lg:inline">Calculadora</span>
        </BarButton>
        <BarButton label="Fuentes de datos" onClick={() => set({ fuentes: true })}>
          <Icon name="upload" /> <span className="hidden lg:inline">Fuentes</span>
        </BarButton>
        <BarButton label={tema === 'dark' ? 'Tema claro' : 'Tema oscuro'} onClick={alternar}>
          <Icon name={tema === 'dark' ? 'sun' : 'moon'} />
        </BarButton>
        <span className="ml-2 hidden text-label font-semibold tracking-tight md:inline">Gensler</span>
      </div>
    </header>
  )
}

function Cuerpo() {
  const tab = useApp((s) => s.tab)
  const vista = useApp((s) => s.vista)
  const foco = useFoco()
  return (
    <>
      <BarraFiltros />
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
            <ViewportOverlay />
            <FichaFlotante />
          </div>
        </main>
        <aside
          id="panel-lateral"
          aria-label={tab === 'modelo' ? 'Tablero del modelo' : 'Vicerrectorías'}
          className={`panel shrink-0 overflow-x-hidden lg:overflow-y-auto ${tab === 'vicerrectorias' ? 'lg:w-[min(44rem,48%)]' : 'lg:w-side-panel'}`}
          style={anilloFoco(foco)}
        >
          <EtiquetaFoco variante="barra" />
          {tab === 'vicerrectorias' ? <VicerrectoriasPanel /> : <ModeloPanel />}
        </aside>
        <Calculadora />
      </div>
    </>
  )
}

function Cargando({ estado, mensaje }: { estado?: string; mensaje?: string }) {
  const set = useApp((s) => s.set)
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
          </>
        ) : (
          <>
            <h2 className="text-headline">Sin datos cargados</h2>
            <p className="mt-2 text-body text-ink-secondary">Carga el modelo (.3dm), las bases de edificios y los colaboradores para empezar.</p>
          </>
        )}
        <button onClick={() => set({ fuentes: true })} className="pressable mt-5 rounded-control bg-ink px-4 py-2 text-label font-medium text-on-ink">
          Cargar archivos…
        </button>
      </div>
    </div>
  )
}

// Casilleros: los archivos de entrada que viven fuera de la carpeta del proyecto (el modelo, el Excel de personas,
// el modelo de distancias), cada uno con su ruta. El navegador no abre una ruta escrita: «Elegir» la copia y abre el
// diálogo, donde se pega con Ctrl+V. El archivo elegido se recuerda; la próxima vez basta «Dar permiso».
import { useState } from 'react'
import { useApp, resolverCasillero } from '../state/store.ts'
import { useProyecto } from '../state/proyecto.ts'
import { ENTRADAS, type DefEntrada } from '../io/entradas.ts'
import { elegirEntrada, hayAccesoArchivos, reconectarEntrada, type EstadoEntrada } from '../io/entradasNavegador.ts'
import { ARCHIVO_PROYECTO } from '../io/carpeta.ts'
import { limpiarRuta } from '../engine/datos/proyecto.ts'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, Dialogo } from './Dialogo.tsx'
import { Icon } from './controls.tsx'

const MB = (b: number) => `${(b / 1048576).toLocaleString('es-MX', { maximumFractionDigits: 1 })} MB`
const dia = (t: number) => new Date(t).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })

function Estado({ e, opcional }: { e: EstadoEntrada; opcional: boolean }) {
  const [tono, icono, texto] =
    e.estado === 'ok'
      ? (['bg-status-within-soft text-status-within', 'check', `${e.archivo.nombre} · ${MB(e.archivo.tamano)} · ${dia(e.archivo.fecha)}`] as const)
      : e.estado === 'permiso'
        ? (['bg-fill text-ink-secondary', 'folder', 'Recordado: falta dar permiso'] as const)
        : e.estado === 'error'
          ? (['bg-earth-soft text-status-over', 'alert', e.mensaje] as const)
          : e.estado === 'elegir'
            ? (['bg-fill text-ink-secondary', 'close', 'Sin conectar'] as const)
            : (['bg-fill text-ink-tertiary', 'minus', opcional ? 'Opcional: sin ruta' : 'Sin ruta'] as const)
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-caption">
      <span className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-pill ${tono}`} aria-hidden>
        <Icon name={icono} size={11} />
      </span>
      <span className={`truncate ${e.estado === 'error' ? 'text-status-over' : 'text-ink-secondary'}`} title={texto}>
        {texto}
      </span>
    </div>
  )
}

function Casillero({ d, opcional }: { d: DefEntrada; opcional: boolean }) {
  const base = useApp((s) => s.carpetaBase)
  const ruta = useApp((s) => s.rutas[d.rol] ?? '')
  const e = useApp((s) => s.entradas[d.rol])
  const [ocupado, setOcupado] = useState(false)
  const st = useApp.getState
  const poner = (x: EstadoEntrada) => st().set({ entradas: { ...st().entradas, [d.rol]: x } })
  const ponerRuta = (r: string) => st().set({ rutas: { ...st().rutas, [d.rol]: r } })

  const revisar = async (r: string) => {
    if (base) poner(await resolverCasillero(base, d.rol, r))
  }
  // los tres caminos deben correr dentro del clic (el navegador lo exige para el diálogo y el permiso)
  const accion = async () => {
    if (!base) return
    setOcupado(true)
    try {
      if (base.abrirRuta) return await revisar(ruta)
      if (e.estado === 'permiso') return poner(await reconectarEntrada(ruta, e.handle))
      const r = await elegirEntrada(d, ruta)
      if (!r) return
      poner(r)
      // sin ruta escrita, al menos se anota el nombre (la ruta completa no la da el navegador)
      if (!limpiarRuta(ruta) && r.estado === 'ok') ponerRuta(r.archivo.nombre)
    } finally {
      setOcupado(false)
    }
  }
  const etiqueta = base?.abrirRuta ? 'Leer ruta' : e.estado === 'permiso' ? 'Dar permiso' : e.estado === 'ok' ? 'Cambiar…' : 'Elegir…'
  const puede = !!base?.abrirRuta || hayAccesoArchivos

  return (
    <li className="space-y-1.5 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-label font-semibold">{d.titulo}</span>
        <span className="text-caption text-ink-tertiary">{opcional ? `${d.extension} · opcional` : d.extension}</span>
      </div>
      <p className="text-caption text-ink-secondary">{d.uso}</p>
      <div className="flex gap-2">
        <input
          value={ruta}
          onChange={(ev) => ponerRuta(ev.target.value)}
          onBlur={(ev) => void revisar(ev.target.value)}
          spellCheck={false}
          placeholder={`\\\\servidor\\carpeta\\archivo${d.extension}`}
          aria-label={`Ruta de ${d.titulo}`}
          className="min-w-0 flex-1 rounded-control border border-separator bg-panel px-2 py-1.5 font-mono text-caption placeholder:text-ink-tertiary"
        />
        <button onClick={() => void accion()} disabled={ocupado || !puede} className={`${BOTON_SECUNDARIO} w-[7.5rem] shrink-0`}>
          {ocupado ? 'Abriendo…' : etiqueta}
        </button>
      </div>
      <div className="flex min-h-[18px] items-center gap-3">
        <Estado e={e} opcional={opcional} />
        {e.estado === 'ok' && e.aviso && <span className="shrink-0 text-caption text-earth">{e.aviso}</span>}
      </div>
    </li>
  )
}

export function PanelEntradas() {
  const abierto = useApp((s) => s.panelEntradas)
  const base = useApp((s) => s.carpetaBase)
  const entradas = useApp((s) => s.entradas)
  const modelosCarpeta = useApp((s) => s.modelosCarpeta)
  const abriendo = useApp((s) => s.abriendo)
  const continuar = useApp((s) => s.continuarEntradas)
  const set = useApp((s) => s.set)
  const abierta = useProyecto((s) => s.carpeta)
  const hayProyecto = useApp((s) => s.hayProyecto)
  if (!abierto || !base) return null

  const faltaModelo = entradas.modelo.estado !== 'ok' && modelosCarpeta === 0
  const pendientes = ENTRADAS.filter((d) => entradas[d.rol].estado === 'permiso')
  const darTodos = async () => {
    // en el mismo clic, uno tras otro
    for (const d of pendientes) {
      const e = useApp.getState().entradas[d.rol]
      if (e.estado !== 'permiso') continue
      const x = await reconectarEntrada(useApp.getState().rutas[d.rol] ?? '', e.handle)
      useApp.getState().set({ entradas: { ...useApp.getState().entradas, [d.rol]: x } })
    }
  }

  return (
    <Dialogo
      titulo="Archivos de entrada"
      ancho="44rem"
      z="z-40"
      onCerrar={() => set({ panelEntradas: false })}
      pie={
        <>
          {!base.abrirRuta && pendientes.length > 1 && (
            <button onClick={() => void darTodos()} className={`${BOTON_SECUNDARIO} mr-auto`}>
              Dar permiso a todos
            </button>
          )}
          <button onClick={() => set({ panelEntradas: false })} className={BOTON_SECUNDARIO}>
            {abierta ? 'Cerrar' : 'Cancelar'}
          </button>
          <button
            onClick={() => void continuar()}
            disabled={faltaModelo || abriendo}
            title={faltaModelo ? 'Falta el modelo 3D: conéctalo o pon un .3dm en la carpeta del proyecto' : undefined}
            className={BOTON_PRIMARIO}
          >
            {abriendo ? 'Abriendo…' : abierta ? 'Volver a cargar' : 'Continuar'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-caption text-ink-secondary">
          Cada archivo puede vivir en otra ruta (en la red del equipo, por ejemplo). El navegador no abre una ruta escrita: «Elegir…» la copia y
          abre el diálogo; ahí pegas con <kbd className="font-mono">Ctrl+V</kbd> y das Enter. El archivo queda recordado en este navegador, y las rutas
          se guardan en el archivo del proyecto para todo el equipo.
        </p>
        <ul className="divide-y divide-separator border-y border-separator">
          <li className="space-y-1 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-label font-semibold">Proyecto</span>
              <span className="text-caption text-ink-tertiary">.json · en la carpeta</span>
            </div>
            <div className="flex items-center gap-1.5 text-caption text-ink-secondary">
              <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-pill bg-status-within-soft text-status-within" aria-hidden>
                <Icon name="check" size={11} />
              </span>
              <span className="truncate">
                {ARCHIVO_PROYECTO} en «{base.nombre}»{hayProyecto || abierta ? '' : ' · todavía no existe: se crea con el primer cambio'}
              </span>
            </div>
          </li>
          {ENTRADAS.map((d) => (
            <Casillero key={d.rol} d={d} opcional={d.rol !== 'modelo' || modelosCarpeta > 0} />
          ))}
        </ul>
      </div>
    </Dialogo>
  )
}

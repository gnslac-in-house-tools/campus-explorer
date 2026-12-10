// Sin carpeta abierta: qué es la app y cómo empezar. Los datos nunca salen de la computadora de quien la usa.
import { useEffect, useState } from 'react'
import { useApp } from '../state/store.ts'
import { hayAccesoCarpeta, nombreCarpetaGuardada, reabrirCarpeta } from '../io/carpetaNavegador.ts'
import { ARCHIVO_PROYECTO } from '../io/carpeta.ts'
import { CARGA_DE_ENTRADAS } from '../io/embebido.ts'
import { BOTON_SECUNDARIO, Dialogo } from './Dialogo.tsx'
import { BotonesCarpeta } from './Fuentes.tsx'
import { PanelEntradas } from './Entradas.tsx'
import { guardarRutaCarpeta, rutaCarpetaGuardada } from '../state/guardado.ts'

export function Bienvenida() {
  const usar = useApp((s) => s.usarCarpeta)
  const abriendo = useApp((s) => s.abriendo)
  const error = useApp((s) => s.errorCarpeta)
  const set = useApp((s) => s.set)
  const [guardada, setGuardada] = useState<string | null>(null)
  const [ruta, setRuta] = useState(rutaCarpetaGuardada)

  useEffect(() => {
    if (!hayAccesoCarpeta || !CARGA_DE_ENTRADAS) return
    let vivo = true
    void nombreCarpetaGuardada().then((n) => vivo && setGuardada(n))
    return () => {
      vivo = false
    }
  }, [])

  const reabrir = async () => {
    // requestPermission exige este clic
    const c = await reabrirCarpeta()
    if (c) await usar(c)
    else set({ errorCarpeta: `No se pudo reabrir «${guardada}»: ya no existe o no diste permiso. Elige la carpeta otra vez.` })
  }

  if (!CARGA_DE_ENTRADAS) {
    // temporal: la app solo se comparte con los datos dentro (SharePoint); aquí no se ofrece cargar nada
    return (
      <div className="grid flex-1 place-items-center overflow-y-auto p-8">
        <div className="panel w-[min(34rem,100%)] px-8 py-7">
          <h2 className="text-title">Campus Explorer</h2>
          <p className="mt-2 text-body text-ink-secondary">
            Esta versión no trae datos. Ábrela desde el archivo compartido en SharePoint, que ya los lleva dentro.
          </p>
          {error && (
            <p role="alert" className="mt-3 rounded-control bg-earth-soft px-3 py-2 text-caption text-status-over">
              {error}
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="grid flex-1 place-items-center overflow-y-auto p-8">
      <div className="panel w-[min(34rem,100%)] px-8 py-7">
        <h2 className="text-title">Campus Explorer</h2>
        <p className="mt-2 text-body text-ink-secondary">
          Abre la carpeta del proyecto: ahí vive «{ARCHIVO_PROYECTO}» (tablas, ligas, parámetros y las rutas del modelo y del Excel) y, si los
          tienes, plantas.json, contexto.json y las bases de edificios. El modelo y el Excel pueden estar en otra ruta: la app los pide después.
        </p>
        <label className="mt-4 block">
          <span className="text-label font-semibold">Ruta de la carpeta del proyecto</span>
          <input
            value={ruta}
            onChange={(e) => {
              setRuta(e.target.value)
              guardarRutaCarpeta(e.target.value)
            }}
            spellCheck={false}
            placeholder={String.raw`\\servidor\proyecto\Campus Explorer`}
            className="mt-1 w-full rounded-control border border-separator bg-panel px-2 py-1.5 font-mono text-caption placeholder:text-ink-tertiary"
          />
          <span className="mt-1 block text-caption text-ink-tertiary">
            Al abrir, la ruta queda copiada: en el diálogo pégala con Ctrl+V y da Enter. Se recuerda en este navegador.
          </span>
        </label>
        <p className="mt-2 text-body font-medium">Los archivos no salen de esta computadora: la app los lee aquí mismo, sin subirlos a ningún lado.</p>
        {!hayAccesoCarpeta && (
          <p className="mt-3 rounded-control bg-panel-sunken px-3 py-2 text-caption">
            Este navegador no deja escribir en una carpeta: podrás revisar todo, pero no se guardará nada. Para guardar, usa Chrome o Edge.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-control bg-earth-soft px-3 py-2 text-caption text-status-over">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {abriendo ? (
            <span className="text-label text-ink-secondary">Abriendo la carpeta…</span>
          ) : (
            <>
              <BotonesCarpeta texto={error ? 'Elegir otra carpeta' : undefined} ruta={ruta} />
              {guardada && !error && (
                <button onClick={() => void reabrir()} className={BOTON_SECUNDARIO}>
                  Reabrir {guardada}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <PanelEntradas />
    </div>
  )
}

/** Varios .3dm en la carpeta y ninguno guardado en el proyecto: cuál usar (se guarda en el proyecto). */
export function ElegirModelo() {
  const opciones = useApp((s) => s.preguntaModelo)
  const elegir = useApp((s) => s.elegirModelo)
  if (!opciones) return null
  return (
    <Dialogo titulo="¿Qué modelo uso?">
      <p className="mb-3 text-body text-ink-secondary">La carpeta tiene varios modelos (.3dm). El que elijas queda guardado en el archivo de proyecto.</p>
      <ul className="space-y-1">
        {opciones.map((m) => (
          <li key={m}>
            <button onClick={() => void elegir(m)} className="pressable w-full truncate rounded-control border border-separator px-3 py-2 text-left text-label font-medium hover:bg-hover">
              {m}
            </button>
          </li>
        ))}
      </ul>
    </Dialogo>
  )
}

// Lo que flota en el visor con la pestaña «Recorridos»: qué se está viendo (isócrona calculada con la red, referencia u
// oportunidad hipotética), la leyenda de minutos y el detalle del servicio elegido (su ruta está en el mapa).
import { useEscenaRecorridos, useSelRecorrido } from '../../state/recorridos.ts'
import { CAT, esFila, filasDe } from '../../engine/accesibilidad.ts'
import { Icon } from '../controls.tsx'
import { nombreSitio } from '../../state/recorridos.ts'
import { BANDA, BANDAS, ChipMin, GRIS, metros, min2 } from './estilo.tsx'

const ETIQUETA = { calc: 'CALCULADO CON LA RED', ref: 'RED ACTUALIZADA', hyp: 'OPORTUNIDAD ESPACIAL PRELIMINAR' }

export function RecorridosOverlay() {
  const esc = useEscenaRecorridos()
  const sel = useSelRecorrido()
  if (!esc) return null
  const { modo } = esc
  const f = sel.sel && esc.u && sel.vista !== 'opp' ? filasDe(esc.a, esc.u).find((x) => x.destino.id === sel.sel) : null
  return (
    <>
      {modo.titulo && (
        <div className="glass pointer-events-auto absolute left-14 top-3 z-10 max-w-[min(460px,calc(100%-5rem))] px-3 py-1.5 text-caption">
          <span
            className={`mr-1.5 inline-block rounded-[4px] border px-1.5 text-[10.5px] font-semibold ${modo.tipo === 'calc' ? 'border-ink bg-ink text-on-ink' : modo.tipo === 'hyp' ? 'border-dashed border-ink' : 'border-separator'}`}
          >
            {ETIQUETA[modo.tipo]}
          </span>
          <b className="font-semibold">{modo.titulo}</b> {modo.texto}
        </div>
      )}
      <div className="glass pointer-events-auto absolute bottom-3 right-3 z-10 px-3 py-2 text-caption">
        <div className="eyebrow mb-1">Minutos a pie</div>
        {BANDAS.map((b) => (
          <div key={b.k} className={`whitespace-nowrap ${b.k > esc.lim ? 'opacity-35' : ''}`}>
            <i className="mr-1.5 inline-block h-[5px] w-5 rounded-[2px] align-middle" style={{ background: BANDA[b.k] }} />
            {b.etiqueta}
          </div>
        ))}
        {esc.lim < 5 && (
          <div className="whitespace-nowrap">
            <i className="mr-1.5 inline-block h-[5px] w-5 rounded-[2px] align-middle" style={{ background: GRIS }} />
            Fuera del umbral
          </div>
        )}
        {esc.nota && <div className="mt-1 hidden max-w-[230px] text-ink-secondary sm:block">{esc.nota}</div>}
      </div>
      {f && esFila(f) && esc.u && (
        <div className="glass pointer-events-auto absolute right-3 top-3 z-10 w-[min(300px,calc(100%-1.5rem))] px-3 py-2.5 text-caption shadow-glass" aria-live="polite">
          <button onClick={() => sel.set({ sel: null })} aria-label="Cerrar" className="pressable absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-pill hover:bg-hover">
            <Icon name="close" size={12} />
          </button>
          <div className="pr-6 text-label font-semibold">{f.destino.nombre}</div>
          <div className="text-ink-secondary">
            {CAT[f.cat].nombre} · {nombreSitio(esc.a, f.destino.edificio)} · desde {esc.u.nombre}
          </div>
          <div className="my-1.5 flex items-center gap-2">
            <span className="text-[15px]">
              <ChipMin t={f.tot} enSitio={f.enSitio} />
            </span>
            <span className="text-ink-secondary">{min2(f.tot)} sin redondear</span>
          </div>
          <div>{f.enSitio ? 'En el mismo edificio: solo cambio de nivel' : `${metros(f.dist)} m por la red`}</div>
          <p className="mt-1 text-ink-secondary">
            {f.enSitio ? `${min2(f.vd)} min de cambio de nivel` : `Caminata ${min2(f.h)} + bajar en origen ${min2(f.vo)} + subir en destino ${min2(f.vd)} min`}
            {f.desdeAcceso ? ' · Tiempo desde acceso: sin nivel de trabajo registrado.' : ''}
          </p>
          {f.partes && (
            <p className="mt-1 text-ink-secondary">
              Promedio simple.{' '}
              {f.partes
                .map((p, i) => `${esc.a.res.bases.find((b) => b.id === esc.u!.ids[i])?.nombre ?? esc.u!.ids[i]}: ${min2(p.tot)} min · ${metros(p.dist)} m`)
                .join(' · ')}
            </p>
          )}
        </div>
      )}
    </>
  )
}

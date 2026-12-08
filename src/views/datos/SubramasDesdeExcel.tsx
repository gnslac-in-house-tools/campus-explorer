// «Desde Excel…» de una rama: lista las hojas de los Excel de la carpeta que tienen filtros puestos (de tabla o de
// hoja) y crea una sub-rama por hoja marcada, con esos filtros copiados sobre la rama. Solo se copian los filtros: la
// madre sigue completa. Todo es un solo `cambiar`, así que Ctrl+Z lo deshace de una vez.
import { useEffect, useMemo, useState } from 'react'
import { useProyecto } from '../../state/proyecto.ts'
import { useApp } from '../../state/store.ts'
import { nuevoId, type Subrama } from '../../engine/datos/proyecto.ts'
import { aplicarSubrama, vistaDe, type Vista } from '../../engine/datos/recetas.ts'
import { aSubrama, filtrosDeLibro, type HojaConFiltros, type SubramaDeHoja } from '../../engine/datos/filtrosExcel.ts'
import { fmt } from '../../engine/format.ts'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, Dialogo } from '../Dialogo.tsx'
import { nombreNuevo } from './logica.ts'

interface Opcion {
  clave: string
  archivo: string
  hoja: HojaConFiltros
  sub: SubramaDeHoja
  filas: number
}

const resumenValores = (valores: string[], vacias: boolean) => {
  const partes = valores.length === 1 ? [valores[0]] : valores.length ? [`${valores.length} valores`] : []
  if (vacias) partes.push('vacías')
  return partes.join(' + ')
}

export function SubramasDesdeExcel({ rama, onCerrar, onCreadas }: { rama: string; onCerrar: () => void; onCreadas: (ids: string[]) => void }) {
  const carpeta = useProyecto((s) => s.carpeta)
  const p = useProyecto((s) => s.h.presente)
  const tablas = useProyecto((s) => s.tablas)
  const cambiar = useProyecto((s) => s.cambiar)
  const excels = useApp((s) => s.clasificados?.excels ?? [])
  const [libros, setLibros] = useState<{ archivo: string; hojas: HojaConFiltros[]; error?: string }[] | null>(null)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const nombreRama = p.ramas.find((r) => r.id === rama)?.nombre ?? ''

  const clavesExcel = excels.join('\n')
  useEffect(() => {
    if (!carpeta) return
    let vivo = true
    void Promise.all(
      clavesExcel.split('\n').filter(Boolean).map(async (archivo) => {
        try {
          return { archivo, hojas: filtrosDeLibro(await carpeta.leer(archivo)) }
        } catch (e) {
          return { archivo, hojas: [], error: e instanceof Error ? e.message : String(e) }
        }
      }),
    ).then((r) => vivo && setLibros(r))
    return () => {
      vivo = false
    }
  }, [carpeta, clavesExcel])

  const vista = useMemo((): { v: Vista | null; error: string | null } => {
    try {
      return { v: vistaDe(p, tablas, { rama }), error: null }
    } catch (e) {
      return { v: null, error: e instanceof Error ? e.message : String(e) }
    }
  }, [p, tablas, rama])

  const opciones = useMemo((): Opcion[] => {
    if (!libros || !vista.v) return []
    return libros.flatMap((l) =>
      l.hojas.map((h, i) => {
        const sub = aSubrama(h, vista.v!)
        const filas = aplicarSubrama(vista.v!, { id: '', rama, nombre: '', filtros: sub.filtros, filasOcultas: [] }).llaves.length
        return { clave: `${l.archivo}|${h.hoja}|${i}`, archivo: l.archivo, hoja: h, sub, filas }
      }),
    )
  }, [libros, vista.v, rama])

  const alternar = (c: string) =>
    setMarcadas((s) => {
      const n = new Set(s)
      if (n.has(c)) n.delete(c)
      else n.add(c)
      return n
    })

  const crear = () => {
    const elegidas = opciones.filter((o) => marcadas.has(o.clave))
    if (!elegidas.length) return
    const usados = p.subramas.filter((s) => s.rama === rama).map((s) => s.nombre)
    const nuevas: Subrama[] = elegidas.map((o) => {
      const nombre = nombreNuevo(usados, o.hoja.hoja)
      usados.push(nombre)
      return { id: nuevoId('subrama'), rama, nombre, filtros: o.sub.filtros, filasOcultas: [] }
    })
    cambiar(
      (x) => ({ ...x, subramas: [...x.subramas, ...nuevas] }),
      nuevas.length === 1 ? `Sub-rama «${nuevas[0].nombre}» desde Excel` : `${nuevas.length} sub-ramas desde Excel`,
    )
    onCreadas(nuevas.map((s) => s.id))
  }

  const varios = new Set(opciones.map((o) => o.archivo)).size > 1
  return (
    <Dialogo
      titulo="Sub-ramas desde filtros de Excel"
      onCerrar={onCerrar}
      ancho="44rem"
      pie={
        <>
          <button onClick={onCerrar} className={BOTON_SECUNDARIO}>
            Cancelar
          </button>
          <button onClick={crear} disabled={!marcadas.size} className={BOTON_PRIMARIO}>
            {marcadas.size > 1 ? `Crear ${marcadas.size} sub-ramas` : 'Crear sub-rama'}
          </button>
        </>
      }
    >
      <p className="mb-3 text-caption text-ink-secondary">
        Cada hoja marcada se vuelve una sub-rama de «{nombreRama}» con los mismos filtros que tiene puestos en Excel. Solo se copian los filtros: la madre
        sigue completa y las filas de esas hojas no se usan.
      </p>
      {vista.error && <p className="rounded-control bg-earth-soft px-3 py-2 text-caption text-status-over">No se puede leer la rama: {vista.error}</p>}
      {!libros && !vista.error && <p className="text-caption text-ink-secondary">Leyendo los Excel de la carpeta…</p>}
      {libros?.filter((l) => l.error).map((l) => (
        <p key={l.archivo} className="mb-2 rounded-control bg-earth-soft px-3 py-2 text-caption text-status-over">
          No se pudo leer «{l.archivo}»: {l.error}
        </p>
      ))}
      {libros && vista.v && !opciones.length && <p className="text-caption text-ink-secondary">Ninguna hoja de los Excel de la carpeta tiene filtros puestos.</p>}
      <ul className="divide-y divide-separator">
        {opciones.map((o) => {
          const on = marcadas.has(o.clave)
          const avisos = [
            ...o.sub.sinColumna.map((c) => `«${c}» no es columna de la rama: ese filtro no se copia`),
            ...o.sub.sinCoincidir.map((x) => `${x.columna}: ${x.valores.length === 1 ? `«${x.valores[0]}» no aparece` : `${x.valores.length} valores no aparecen`} en la rama`),
            ...o.sub.noSoportados.map((x) => `${x.columna}: filtro de otro tipo (${x.tipo}), no se copia`),
          ]
          return (
            <li key={o.clave}>
              <label className="flex cursor-pointer items-start gap-3 rounded-control px-2 py-2.5 hover:bg-hover">
                <input type="checkbox" checked={on} onChange={() => alternar(o.clave)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--ink)]" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-label font-semibold">
                      {o.hoja.hoja}
                      {varios && <span className="font-normal text-ink-secondary"> · {o.archivo}</span>}
                    </span>
                    <span className="num shrink-0 text-label">{fmt(o.filas)} filas</span>
                  </span>
                  <span className="block text-caption text-ink-secondary">
                    {o.hoja.filtros.map((f) => `${f.columna}: ${resumenValores(f.valores, f.vacias)}`).join(' · ') || 'Sin filtros de lista'}
                  </span>
                  {avisos.map((a) => (
                    <span key={a} className="block text-caption text-status-over">
                      {a}
                    </span>
                  ))}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </Dialogo>
  )
}

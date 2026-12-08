// Crear una tabla madre: archivo de Excel → hoja → fila de encabezados (con vista de las primeras filas) → columna
// llave de fila (opcional). La madre guarda solo la receta y la huella; el Excel nunca se modifica.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useApp } from '../../state/store.ts'
import { useProyecto } from '../../state/proyecto.ts'
import { filasCrudas, hojasDe, huella, leerTabla, type Tabla } from '../../engine/datos/tabla.ts'
import { MADRE_MODELO, nombreArchivoMadre, nuevoId } from '../../engine/datos/proyecto.ts'
import { exportarUserText } from '../../io/exportarUserText.ts'
import { fmt } from '../../engine/format.ts'
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, Dialogo } from '../Dialogo.tsx'

const FILAS_CRUDAS = 10
const FILAS_VISTA = 5
const SIN_EXCEL: string[] = []

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

function Paso({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-label font-semibold">
        {n}. {titulo}
      </h3>
      {children}
    </section>
  )
}

const SELECT = 'w-full rounded-control border border-separator bg-panel px-2 py-1.5 text-label'

/** Columnas sin vacíos ni repetidos: buenas candidatas a llave de fila. */
function columnasUnicas(t: Tabla): Set<string> {
  const r = new Set<string>()
  t.columnas.forEach((c, i) => {
    const vistos = new Set<string>()
    for (const f of t.filas) {
      if (f[i] === '' || vistos.has(f[i])) return
      vistos.add(f[i])
    }
    if (t.filas.length) r.add(c)
  })
  return r
}

export function NuevaMadre() {
  const abierta = useApp((s) => s.nuevaMadre)
  const cl = useApp((s) => s.clasificados)
  const modelo = useApp((s) => s.partes.modelo)
  const soloExcel = cl?.excels ?? SIN_EXCEL
  // el User Text del modelo abierto también sirve de madre, sin exportarlo a un archivo
  const excels = useMemo(() => (modelo ? [MADRE_MODELO, ...soloExcel] : soloExcel), [modelo, soloExcel])
  const set = useApp((s) => s.set)
  const carpeta = useProyecto((s) => s.carpeta)
  const [archivo, setArchivo] = useState<string>('')
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null)
  const [hojas, setHojas] = useState<string[]>([])
  const [hoja, setHoja] = useState('')
  const [fila, setFila] = useState(1)
  const [llave, setLlave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [leyendo, setLeyendo] = useState(false)

  // al abrir, si hay un solo Excel, ya está elegido
  useEffect(() => {
    if (!abierta) return
    setError(null)
    setArchivo(soloExcel.length === 1 ? soloExcel[0] : '')
    setFila(1)
    setLlave('')
  }, [abierta])

  useEffect(() => {
    setBytes(null)
    setHojas([])
    setHoja('')
    if (!archivo || !carpeta) return
    let vivo = true
    setLeyendo(true)
    setError(null)
    void (async () => {
      try {
        const b = archivo === MADRE_MODELO ? exportarUserText(useApp.getState().partes.modelo?.spaces ?? []) : await carpeta.leer(archivo)
        // leer las hojas parsea el libro: se deja pintar «Leyendo…» primero
        await new Promise((r) => setTimeout(r, 0))
        const hs = hojasDe(b)
        if (!vivo) return
        setBytes(b)
        setHojas(hs)
        setHoja(hs.length === 1 ? hs[0] : '')
      } catch (e) {
        if (vivo) setError(`${archivo}: ${mensaje(e)}`)
      } finally {
        if (vivo) setLeyendo(false)
      }
    })()
    return () => {
      vivo = false
    }
  }, [archivo, carpeta])

  const crudas = useMemo(() => (bytes && hoja ? filasCrudas(bytes, hoja, FILAS_CRUDAS) : []), [bytes, hoja])
  const tabla = useMemo(() => {
    if (!bytes || !hoja) return null
    try {
      return leerTabla(bytes, hoja, fila)
    } catch {
      return null
    }
  }, [bytes, hoja, fila])
  const unicas = useMemo(() => (tabla ? columnasUnicas(tabla) : new Set<string>()), [tabla])
  useEffect(() => {
    if (tabla && llave && !tabla.columnas.includes(llave)) setLlave('')
  }, [tabla, llave])

  if (!abierta) return null
  const cerrar = () => set({ nuevaMadre: false })
  const crear = () => {
    if (!tabla) return
    const id = nuevoId('madre')
    const pr = useProyecto.getState()
    pr.cargarTabla(id, tabla)
    pr.cambiar(
      (p) => ({ ...p, madres: [...p.madres, { id, archivo, hoja, filaEncabezados: fila, llaveFila: llave || null, huella: huella(tabla) }] }),
      'Nueva madre',
    )
    set({ nuevaMadre: false, datos: true, nodoDatos: { tipo: 'madre', id } })
  }
  const anchoCrudo = Math.max(0, ...crudas.map((f) => f.length))

  return (
    <Dialogo
      titulo="Nueva tabla madre"
      onCerrar={cerrar}
      ancho="52rem"
      pie={
        <>
          <button onClick={cerrar} className={BOTON_SECUNDARIO}>
            Cancelar
          </button>
          <button onClick={crear} disabled={!tabla || !tabla.columnas.length} className={BOTON_PRIMARIO}>
            Crear madre
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-caption text-ink-secondary">
          La madre es una hoja de un Excel de la carpeta (o el User Text del modelo), tal cual: nunca se modifica. Sobre ella armas ramas (qué columnas) y sub-ramas (qué filas).
        </p>
        <Paso n={1} titulo="Archivo">
          {excels.length ? (
            <select value={archivo} onChange={(e) => setArchivo(e.target.value)} className={SELECT} aria-label="Archivo de Excel">
              <option value="">Elige un archivo…</option>
              {excels.map((x) => (
                <option key={x} value={x}>
                  {nombreArchivoMadre(x)}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-caption text-status-over">La carpeta no tiene archivos .xlsx.</p>
          )}
          {leyendo && <p className="text-caption text-ink-secondary">Leyendo {nombreArchivoMadre(archivo)}…</p>}
          {error && <p className="text-caption text-status-over">{error}</p>}
        </Paso>
        {hojas.length > 0 && (
          <Paso n={2} titulo="Hoja">
            <select value={hoja} onChange={(e) => setHoja(e.target.value)} className={SELECT} aria-label="Hoja">
              <option value="">Elige una hoja…</option>
              {hojas.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </Paso>
        )}
        {hoja && (
          <Paso n={3} titulo="Fila de encabezados">
            <p className="text-caption text-ink-secondary">Haz clic en la fila que trae los nombres de las columnas.</p>
            <div className="max-h-64 overflow-auto rounded-control border border-separator">
              <table className="w-max min-w-full border-collapse text-caption">
                <tbody>
                  {crudas.map((f, i) => {
                    const on = fila === i + 1
                    return (
                      <tr
                        key={i}
                        onClick={() => setFila(i + 1)}
                        className={`cursor-pointer ${on ? 'bg-ink text-on-ink' : i + 1 > fila && i + 1 <= fila + FILAS_VISTA ? '' : 'text-ink-secondary'} ${on ? '' : 'hover:bg-hover'}`}
                      >
                        <td className="sticky left-0 border-b border-r border-separator bg-panel-sunken px-2 py-1 text-ink-secondary num">
                          <label className="flex items-center gap-1.5">
                            <input type="radio" name="fila-encabezados" checked={on} onChange={() => setFila(i + 1)} className="accent-[var(--ink)]" />
                            {i + 1}
                          </label>
                        </td>
                        {Array.from({ length: anchoCrudo }, (_, j) => (
                          <td key={j} className="max-w-[12rem] truncate border-b border-r border-separator px-2 py-1" title={f[j]}>
                            {f[j] ?? ''}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {tabla && (
              <p className="text-caption text-ink-secondary">
                {fmt(tabla.columnas.length)} columnas y {fmt(tabla.filas.length)} filas de datos (sin contar filas vacías).
              </p>
            )}
          </Paso>
        )}
        {tabla && tabla.columnas.length > 0 && (
          <Paso n={4} titulo="Columna llave de fila (opcional)">
            <p className="text-caption text-ink-secondary">
              Identifica cada fila aunque el Excel cambie de orden: las filas ocultas y las ligas la usan. Sin llave, se usa el número de fila.
            </p>
            <select value={llave} onChange={(e) => setLlave(e.target.value)} className={SELECT} aria-label="Columna llave de fila">
              <option value="">Ninguna (número de fila)</option>
              {tabla.columnas.map((c) => (
                <option key={c} value={c}>
                  {c}
                  {unicas.has(c) ? ' — sin repetidos' : ''}
                </option>
              ))}
            </select>
            {llave && !unicas.has(llave) && (
              <p className="text-caption text-status-over">«{llave}» tiene valores vacíos o repetidos: filas distintas compartirán llave.</p>
            )}
          </Paso>
        )}
      </div>
    </Dialogo>
  )
}

// La base de colaboradores (.xlsx anonimizado, pestaña «Colaboradores») → personas crudas. Solo lectura:
// el Excel es la fuente; el dashboard no lo modifica (reunión 2026-12-02).
import type { RawPerson } from '../engine/types.ts'
import { EDIFICIO_ALIAS } from '../engine/params.ts'

const txt = (v: unknown) => (v == null ? '' : String(v).trim())

export async function readPeople(bytes: ArrayBuffer): Promise<RawPerson[]> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(new Uint8Array(bytes), { type: 'array' })
  const nombre = wb.SheetNames.find((n) => n === 'Colaboradores') ?? wb.SheetNames[0]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[nombre], { defval: null })
  if (!rows.length || !('Persona' in rows[0])) throw new Error('El Excel no tiene la pestaña «Colaboradores» con la columna «Persona»')
  return rows.map((r) => ({
    persona: txt(r['Persona']),
    grupo: txt(r['Grupo']),
    cdDirectivo: txt(r['CD Directivo']),
    vicerrectoria: txt(r['Vicerrectoría']),
    direccion: txt(r['Dirección']),
    departamento: txt(r['Departamento']),
    // anónimo desde la lectura (ver EDIFICIO_ALIAS)
    edificio: EDIFICIO_ALIAS[txt(r['Edificio'])] ?? txt(r['Edificio']),
    nivel: txt(r['Nivel']),
    tipoEspacioBase: txt(r['Tipo de espacio (base)']),
    tipoUso: txt(r['Tipo de uso']),
    alcance: txt(r['Alcance']),
    motivoAlcance: txt(r['Motivo alcance']),
    idEspacio: txt(r['ID espacio']),
    guid: txt(r['GUID espacio']),
    metodo: txt(r['Método de asignación']),
    confianza: txt(r['Confianza']),
    flotante: txt(r['Flotante']) === 'Flotante',
    observacion: txt(r['Observación']),
  }))
}

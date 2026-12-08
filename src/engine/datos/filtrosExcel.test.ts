import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { aSubrama, filtrosDeArchivos, filtrosDeLibro, type HojaConFiltros } from './filtrosExcel.ts'
import { aplicarSubrama, vistaMadre } from './recetas.ts'
import { leerTabla } from './tabla.ts'

const LIBRO = `<workbook><sheets>
  <sheet name="Grupo A" sheetId="1" r:id="rId1"/>
  <sheet name="Sin filtro" sheetId="2" r:id="rId2"/>
  <sheet name="Hoja suelta" sheetId="3" r:id="rId3"/>
</sheets></workbook>`
const REL_LIBRO = `<Relationships>
  <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Target="/xl/worksheets/sheet3.xml"/>
</Relationships>`
const TABLA = `<table displayName="Tabla1" ref="B2:E20"><autoFilter ref="B2:E20">
  <filterColumn colId="1"><filters blank="1"><filter val="Planta"/><filter val="R&amp;D"/></filters></filterColumn>
  <filterColumn colId="2"><filters><filter val=" Campus "/></filters></filterColumn>
  <filterColumn colId="3"><customFilters><customFilter operator="greaterThan" val="3"/></customFilters></filterColumn>
</autoFilter><tableColumns count="4">
  <tableColumn id="1" name="ID"/><tableColumn id="2" name="Tipo"/><tableColumn id="3" name="Centro"/><tableColumn id="4" name="Área"/>
</tableColumns></table>`
const ARCHIVOS: Record<string, string> = {
  'xl/workbook.xml': LIBRO,
  'xl/_rels/workbook.xml.rels': REL_LIBRO,
  'xl/worksheets/sheet1.xml': `<worksheet><sheetData/><tableParts count="1"><tablePart r:id="rId5"/></tableParts></worksheet>`,
  'xl/worksheets/_rels/sheet1.xml.rels': `<Relationships><Relationship Id="rId5" Target="../tables/table1.xml"/></Relationships>`,
  'xl/tables/table1.xml': TABLA,
  'xl/worksheets/sheet2.xml': `<worksheet><sheetData/><autoFilter ref="A1:C9"/></worksheet>`,
  'xl/worksheets/sheet3.xml': `<worksheet><sheetData/><autoFilter ref="C4:F30"><filterColumn colId="2"><filters><filter val="Sí"/></filters></filterColumn><filterColumn colId="0"><dynamicFilter type="today"/></filterColumn></autoFilter></worksheet>`,
}
const leer = (r: string) => ARCHIVOS[r] ?? null
const celda = (hoja: string, fila: number, col: number) => (hoja === 'Hoja suelta' && fila === 3 ? ['Fecha', 'X', 'Reservable', 'Y'][col - 2] ?? '' : '')

describe('filtrosDeArchivos', () => {
  const hojas = filtrosDeArchivos(leer, celda)

  it('lee los filtros de lista de una tabla con el nombre de su columna, vacías y entidades XML', () => {
    const a = hojas.find((h) => h.hoja === 'Grupo A')!
    expect(a.tabla).toBe('Tabla1')
    expect(a.filtros).toEqual([
      { columna: 'Tipo', valores: ['Planta', 'R&D'], vacias: true },
      { columna: 'Centro', valores: ['Campus'], vacias: false },
    ])
  })

  it('separa los filtros que no son de lista (mayor que, fecha dinámica) sin copiarlos', () => {
    expect(hojas.find((h) => h.hoja === 'Grupo A')!.noSoportados).toEqual([{ columna: 'Área', tipo: 'customFilters' }])
    expect(hojas.find((h) => h.hoja === 'Hoja suelta')!.noSoportados).toEqual([{ columna: 'Fecha', tipo: 'dynamicFilter' }])
  })

  it('lee el autofiltro de una hoja con el encabezado de la primera fila de su rango', () => {
    const s = hojas.find((h) => h.hoja === 'Hoja suelta')!
    expect(s.tabla).toBeNull()
    expect(s.filtros).toEqual([{ columna: 'Reservable', valores: ['Sí'], vacias: false }])
  })

  it('no lista hojas cuyo autofiltro no filtra nada', () => {
    expect(hojas.map((h) => h.hoja)).toEqual(['Grupo A', 'Hoja suelta'])
  })

  it('un archivo sin workbook.xml no tiene filtros', () => {
    expect(filtrosDeArchivos(() => null, () => '')).toEqual([])
  })
})

describe('aSubrama', () => {
  const rama = vistaMadre(
    {
      columnas: ['ID', 'Tipo', 'Centro'],
      filas: [
        ['1', 'planta', 'Campus'],
        ['2', 'R&D', 'Campus'],
        ['3', '', 'Campus'],
        ['4', 'Planta', 'Otro'],
        ['5', 'Externo', 'Campus'],
      ],
    },
    'ID',
  )
  const hoja: HojaConFiltros = {
    hoja: 'Grupo A',
    tabla: 'T',
    filtros: [
      { columna: 'tipo', valores: ['Planta', 'R&D', 'Ya no existe'], vacias: true },
      { columna: 'Centro', valores: ['campus'], vacias: false },
      { columna: 'Departamento', valores: ['X'], vacias: false },
    ],
    noSoportados: [{ columna: 'Área', tipo: 'customFilters' }],
  }
  const r = aSubrama(hoja, rama)

  it('empareja columnas y valores sin distinguir mayúsculas y guarda el texto de la rama', () => {
    expect(r.filtros.Tipo).toEqual({ valores: ['planta', 'R&D', 'Ya no existe'], vacias: true })
    expect(r.filtros.Centro).toEqual({ valores: ['Campus'], vacias: false })
  })

  it('avisa las columnas que la rama no tiene, los valores que no aparecen y los filtros no soportados', () => {
    expect(r.sinColumna).toEqual(['Departamento'])
    expect(r.sinCoincidir).toEqual([{ columna: 'Tipo', valores: ['Ya no existe'] }])
    expect(r.noSoportados).toEqual([{ columna: 'Área', tipo: 'customFilters' }])
  })

  it('la sub-rama filtra la rama como la hoja de Excel', () => {
    const v = aplicarSubrama(rama, { id: 's', rama: 'r', nombre: 'Grupo A', filtros: r.filtros, filasOcultas: [] })
    expect(v.llaves).toEqual(['1', '2', '3'])
  })

  it('si ningún valor aparece, el filtro no deja pasar nada (nunca se queda vacío, que dejaría pasar todo)', () => {
    const solo = aSubrama({ ...hoja, filtros: [{ columna: 'Tipo', valores: ['Nada'], vacias: false }] }, rama)
    const v = aplicarSubrama(rama, { id: 's', rama: 'r', nombre: 'x', filtros: solo.filtros, filasOcultas: [] })
    expect(v.llaves).toEqual([])
  })
})

/** Un .xlsx real escrito con SheetJS, con un filtro de autofiltro y una fila oculta metidos en su XML. */
function libroConFiltro(): ArrayBuffer {
  const ws = XLSX.utils.aoa_to_sheet([
    ['ID', 'Tipo'],
    ['1', 'Planta'],
    ['2', 'Externo'],
    ['3', 'Planta'],
  ])
  ws['!autofilter'] = { ref: 'A1:B4' }
  ws['!rows'] = [{}, {}, { hidden: true }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Base')
  const zip = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  const cfb = XLSX.CFB.read(new Uint8Array(zip), { type: 'array' })
  const ruta = cfb.FullPaths.find((p: string) => p.endsWith('xl/worksheets/sheet1.xml'))
  const entrada = cfb.FileIndex[cfb.FullPaths.indexOf(ruta)]
  const xml = new TextDecoder()
    .decode(entrada.content)
    .replace(/<autoFilter ref="A1:B4"\/>/, '<autoFilter ref="A1:B4"><filterColumn colId="1"><filters><filter val="Planta"/></filters></filterColumn></autoFilter>')
  entrada.content = new TextEncoder().encode(xml)
  entrada.size = entrada.content.length
  const out = XLSX.CFB.write(cfb, { fileType: 'zip', type: 'array' }) as number[] | Uint8Array
  return new Uint8Array(out).buffer
}

describe('filtrosDeLibro sobre un .xlsx', () => {
  const bytes = libroConFiltro()

  it('lee el filtro de la hoja desde el archivo', () => {
    expect(filtrosDeLibro(bytes)).toEqual([{ hoja: 'Base', tabla: null, filtros: [{ columna: 'Tipo', valores: ['Planta'], vacias: false }], noSoportados: [] }])
  })

  it('la madre se lee completa: ni el filtro ni las filas ocultas de la hoja la recortan', () => {
    expect(leerTabla(bytes, 'Base', 1).filas.map((f) => f[0])).toEqual(['1', '2', '3'])
  })
})

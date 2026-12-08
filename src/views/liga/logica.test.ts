import { describe, expect, it } from 'vitest'
import { proyectoVacio, type Liga, type Proyecto } from '../../engine/datos/proyecto.ts'
import type { Conflicto, EspacioLiga } from '../../engine/datos/ligaId.ts'
import type { Vista } from '../../engine/datos/recetas.ts'
import { huella } from '../../engine/datos/tabla.ts'
import { ligarPorPropiedades, type EspacioConteo, type FuenteConteo, type ResultadoConteo } from '../../engine/datos/ligaConteo.ts'
import {
  agruparPorCampo, aprobarEnProyecto, asignarRol, clave, coincidencias, columnaPorNombre, decisionesDe, faltantesUnicos, guidsConDatos, ligaAprobada,
  ligaBorrador, ligaConteoAprobada, ligaConteoBorrador, llavesPropuestas, porEdificioYNivel, proponerLlave, proponerRoles,
  limpiarNormalizacion, ROLES_ID, repasarDecisiones, resumenConteo, rolesConteoPropuestos, sinDecidir, textoCambioExcel, tipoPropuesto,
} from './logica.ts'

const conflictos: Conflicto[] = [
  { id: '2', campo: 'Nombre', opciones: [{ valor: 'Oficina', n: 1, origen: 'tabla' }, { valor: 'Sala', n: 0, origen: 'anterior' }] },
  { id: '1', campo: 'Dirección', opciones: [{ valor: 'A', n: 2, origen: 'tabla' }, { valor: 'B', n: 1, origen: 'tabla' }] },
  { id: '1', campo: 'Nombre', opciones: [{ valor: 'Aula', n: 1, origen: 'tabla' }, { valor: 'Bodega', n: 0, origen: 'anterior' }] },
]

describe('roles', () => {
  it('propone el rol de las columnas cuyo nombre es el del campo (sin acentos ni mayúsculas)', () => {
    expect(proponerRoles(['ID', 'nombre', 'Categoria', 'Otra', 'Dirección'])).toEqual({
      id: 'ID', nombre: 'nombre', categoria: 'Categoria', direccion: 'Dirección',
    })
  })
  it('la liga por ID no ofrece ni propone los roles Edificio y Nivel (no se escriben)', () => {
    expect(ROLES_ID).toContain('id')
    expect(ROLES_ID).not.toContain('edificio')
    expect(ROLES_ID).not.toContain('nivel')
    expect(proponerRoles(['ID', 'Edificio', 'Nivel', 'Nombre'], ROLES_ID)).toEqual({ id: 'ID', nombre: 'Nombre' })
  })
  it('asignar un rol a una columna se lo quita a la que lo tenía y le quita su rol previo', () => {
    const r = asignarRol({ id: 'A', nombre: 'B' }, 'B', 'id')
    expect(r).toEqual({ id: 'B' })
    expect(asignarRol({ id: 'A' }, 'A', null)).toEqual({})
  })
})

describe('ligaBorrador', () => {
  it('la columna con rol id es la llave, con su normalización', () => {
    const l = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'Clave', nombre: 'Desc' }, normalizacion: { '3': 'N3' }, decisiones: [] })
    expect(l.tipo).toBe('id')
    expect(l.llaves).toEqual([{ columna: 'Clave', propiedad: 'ID', normalizacion: { '3': 'N3' } }])
    expect(l.aprobada).toBeNull()
    expect(l.id).toMatch(/^liga-/)
  })
  it('descarta pares de normalización con origen o destino vacío', () => {
    const l = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'ID' }, normalizacion: { '3': 'N3', '4': '  ', ' ': 'N5' }, decisiones: [] })
    expect(l.llaves[0].normalizacion).toEqual({ '3': 'N3' })
    expect(limpiarNormalizacion({ a: ' b ', c: '' })).toEqual({ a: 'b' })
  })
  it('una liga por ID nunca lleva asignaciones a varios espacios (aunque la previa sí)', () => {
    const l = ligaBorrador({ id: 'x', multiEspacio: { F1: ['g1'] } } as never, { subrama: 's', capa: 'espacios', roles: { id: 'ID' }, normalizacion: {}, decisiones: [] })
    expect(l.multiEspacio).toEqual({})
  })
  it('conserva el id de la liga que se revisa', () => {
    const previa = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'ID' }, normalizacion: {}, decisiones: [] })
    expect(ligaBorrador(previa, { subrama: 's', capa: 'espacios', roles: { id: 'ID' }, normalizacion: {}, decisiones: [] }).id).toBe(previa.id)
  })
})

describe('conflictos y decisiones', () => {
  it('agrupa por campo (orden alfabético) y cuenta los que faltan por decidir', () => {
    const g = agruparPorCampo(conflictos)
    expect(g.map((x) => [x.campo, x.conflictos.length])).toEqual([['Dirección', 1], ['Nombre', 2]])
    expect(sinDecidir(conflictos, { [clave('1', 'Dirección')]: 'A' })).toBe(2)
  })
  it('decisionesDe solo incluye las de conflictos vigentes con un valor de sus opciones', () => {
    const d = decisionesDe(conflictos, { [clave('1', 'Dirección')]: 'B', [clave('2', 'Nombre')]: 'Otro', [clave('9', 'X')]: 'Y' })
    expect(d).toEqual([{ id: '1', campo: 'Dirección', valor: 'B' }])
  })
  it('repasarDecisiones separa las previas vigentes de las que hay que revisar', () => {
    const r = repasarDecisiones(
      [
        { id: '1', campo: 'Dirección', valor: 'B' },
        { id: '2', campo: 'Nombre', valor: 'Otro' },
        { id: '9', campo: 'Nombre', valor: 'X' },
      ],
      conflictos,
    )
    expect(r.vigentes).toEqual({ [clave('1', 'Dirección')]: 'B' })
    expect(r.revisar).toEqual([
      { decision: { id: '2', campo: 'Nombre', valor: 'Otro' }, motivo: 'sinOpcion' },
      { decision: { id: '9', campo: 'Nombre', valor: 'X' }, motivo: 'sinConflicto' },
    ])
  })
})

describe('aprobar', () => {
  const vista: Vista = {
    tabla: { columnas: ['ID', 'Nombre'], filas: [['1', 'Oficina'], ['1', 'Sala'], ['2', 'Aula']] },
    llaves: ['F1', 'F2', 'F3'],
    faltantes: [],
  }
  const espacios: EspacioLiga[] = [{ guid: 'g1', id: '1', anterior: {} }, { guid: 'g2', id: '2', anterior: {} }]
  const borrador = ligaBorrador(null, { subrama: 's', capa: 'espacios', roles: { id: 'ID', nombre: 'Nombre' }, normalizacion: {}, decisiones: [{ id: '1', campo: 'Nombre', valor: 'Sala' }] })

  it('ligaAprobada guarda fecha, autor, huella, llaves de fila y el resultado con las decisiones', () => {
    const l = ligaAprobada(borrador, vista, espacios, 'hm', 'Ana', '2026-01-01T00:00:00.000Z')
    expect(l.aprobada).toMatchObject({ fecha: '2026-01-01T00:00:00.000Z', autor: 'Ana', huellaDatos: huella(vista.tabla) + 'hm', llavesFilas: ['F1', 'F2', 'F3'] })
    expect(l.aprobada?.resultado).toMatchObject({ asignados: { g1: { Nombre: 'Sala' }, g2: { Nombre: 'Aula' } }, conflictos: [] })
  })

  it('aprobarEnProyecto agrega la liga o reemplaza la del mismo id, sin tocar lo demás', () => {
    const p: Proyecto = proyectoVacio()
    const l = ligaAprobada(borrador, vista, espacios, 'hm', 'Ana', 'f')
    const p1 = aprobarEnProyecto(p, l)
    expect(p1.ligas).toEqual([l])
    expect(p.ligas).toEqual([])
    const l2: Liga = { ...l, decisiones: [] }
    const p2 = aprobarEnProyecto(p1, l2)
    expect(p2.ligas).toHaveLength(1)
    expect(p2.ligas[0].decisiones).toEqual([])
    expect(p2.capas).toBe(p.capas)
  })
})

describe('textoCambioExcel', () => {
  it('filas nuevas y que ya no están; sin diferencias de filas lo dice de otra forma', () => {
    expect(textoCambioExcel({ nuevas: ['a', 'b'], idas: ['c'] })).toBe('El Excel cambió: 2 filas nuevas, 1 que ya no está')
    expect(textoCambioExcel({ nuevas: ['a'], idas: [] })).toBe('El Excel cambió: 1 fila nueva, 0 que ya no están')
    expect(textoCambioExcel({ nuevas: [], idas: [] })).toBe('Cambiaron los valores del Excel o el modelo')
  })
})

describe('liga de conteo (por propiedades)', () => {
  const COLS = ['Clave', 'edificio', 'NIVEL', 'Num', 'Tipo de uso', 'Vicerrectoria']
  const vista: Vista = {
    tabla: {
      columnas: COLS,
      filas: [
        ['F1', 'Edificio T', '1', 'T-101', 'Asignado', 'VR 1'],
        ['F2', 'Edificio T', '1', '', 'Flotante', 'VR 1'],
        ['F3', 'T', '', '', 'Asignado', ''],
        ['F4', 'Q', '1', '', 'Asignado', ''],
        ['F5', 'T', '2', '', 'Asignado', ''],
      ],
    },
    llaves: ['F1', 'F2', 'F3', 'F4', 'F5'],
    faltantes: [],
  }
  const espacios: EspacioConteo[] = [
    { guid: 'g1', id: 'T-101', props: { Edificio: 'T', Nivel: 'N1', ID: 'T-101' } },
    { guid: 'g2', id: 'T-102', props: { Edificio: 'T', Nivel: 'N1', ID: 'T-102' } },
    { guid: 'g3', id: 'T-301', props: { Edificio: 'T', Nivel: 'N3', ID: 'T-301' } },
    { guid: 'g4', id: 'Q-201', props: { Edificio: 'Q', Nivel: 'N2', ID: 'Q-201' } },
  ]

  it('columnaPorNombre: la columna cuyo nombre coincide sin acentos ni mayúsculas', () => {
    expect(columnaPorNombre(COLS, 'Edificio')).toBe('edificio')
    expect(columnaPorNombre(COLS, 'Vicerrectoría')).toBe('Vicerrectoria')
    expect(columnaPorNombre(COLS, 'Otra')).toBeUndefined()
  })
  it('coincidencias: valores distintos no vacíos de la columna que, normalizados, están en el modelo', () => {
    expect(coincidencias(vista, 'NIVEL', { '1': 'N1' }, new Set(['N1', 'N2']))).toEqual({ coinciden: 1, total: 2 })
    expect(coincidencias(vista, 'NIVEL', { '1': 'N1', '2': 'N2' }, new Set(['N1', 'N2']))).toEqual({ coinciden: 2, total: 2 })
  })
  it('tipo propuesto: por ID si hay columna «ID»; por propiedades si hay Edificio y Nivel sin ID', () => {
    expect(tipoPropuesto(COLS)).toBe('propiedades')
    expect(tipoPropuesto(['ID', 'Edificio', 'Nivel'])).toBe('id')
    expect(tipoPropuesto(['Otra'])).toBe('id')
  })
  it('roles de conteo propuestos: tipo de uso, vicerrectoría y dirección', () => {
    expect(rolesConteoPropuestos(COLS)).toEqual({ tipoUso: 'Tipo de uso', vicerrectoria: 'Vicerrectoria' })
  })
  it('llaves por defecto: Edificio y Nivel con la columna del mismo nombre y la normalización propuesta', () => {
    expect(llavesPropuestas(vista, espacios)).toEqual([
      { columna: 'edificio', propiedad: 'Edificio', normalizacion: { 'Edificio T': 'T' } },
      { columna: 'NIVEL', propiedad: 'Nivel', normalizacion: { '1': 'N1', '2': 'N2' } },
    ])
    expect(llavesPropuestas({ ...vista, tabla: { columnas: ['X'], filas: [] } }, espacios)).toEqual([
      { columna: '', propiedad: 'Edificio', normalizacion: {} },
      { columna: '', propiedad: 'Nivel', normalizacion: {} },
    ])
    expect(proponerLlave(vista, 'Num', espacios, 'ID')).toEqual({ columna: 'Num', propiedad: 'ID', normalizacion: {} })
  })
  it('ligaConteoBorrador: tipo propiedades, llaves completas y limpias, flotante solo con rol tipo de uso', () => {
    const l = ligaConteoBorrador({ id: 'l9' }, {
      subrama: 's', capa: 'empleados',
      llaves: [{ columna: 'edificio', propiedad: 'Edificio', normalizacion: { 'Edificio T': 'T', x: ' ' } }, { columna: '', propiedad: 'Nivel', normalizacion: {} }],
      granular: { columna: 'Num', propiedad: 'ID', normalizacion: {} },
      roles: { tipoUso: 'Tipo de uso', direccion: '' },
      valorFlotante: 'Flotante',
      multiEspacio: { F1: ['g1', 'g2'], F2: [] },
    })
    expect(l).toMatchObject({
      id: 'l9', tipo: 'propiedades', capa: 'empleados', decisiones: [], aprobada: null,
      llaves: [{ columna: 'edificio', propiedad: 'Edificio', normalizacion: { 'Edificio T': 'T' } }],
      llaveGranular: { columna: 'Num', propiedad: 'ID', normalizacion: {} },
      roles: { tipoUso: 'Tipo de uso' }, valorFlotante: 'Flotante', multiEspacio: { F1: ['g1', 'g2'], F2: [] },
    })
    const sinRol = ligaConteoBorrador(null, { subrama: 's', capa: 'empleados', llaves: [], granular: { columna: '', propiedad: 'ID', normalizacion: {} }, roles: {}, valorFlotante: 'Flotante', multiEspacio: {} })
    expect(sinRol).toMatchObject({ valorFlotante: null, llaveGranular: null })
    expect(sinRol.id).toMatch(/^liga-/)
  })
  it('porEdificioYNivel: las personas del tablero solo se ligan si las llaves incluyen Edificio y Nivel', () => {
    expect(porEdificioYNivel(llavesPropuestas(vista, espacios))).toBe(true)
    expect(porEdificioYNivel([{ columna: 'a', propiedad: 'Edificio', normalizacion: {} }, { columna: 'b', propiedad: 'Zona', normalizacion: {} }])).toBe(false)
  })

  const borrador = ligaConteoBorrador({ id: 'l1' }, {
    subrama: 's1', capa: 'empleados', llaves: llavesPropuestas(vista, espacios),
    granular: { columna: 'Num', propiedad: 'ID', normalizacion: {} },
    roles: { tipoUso: 'Tipo de uso' }, valorFlotante: 'Flotante', multiEspacio: {},
  })
  const fuente: FuenteConteo = { subrama: 's1', nombre: 'Uno', vista, liga: borrador }
  const r = ligarPorPropiedades([fuente], espacios)

  it('una fila asignada a mano a ningún espacio queda sin espacio (no vuelve a su granular)', () => {
    const b = ligaConteoBorrador({ id: 'l1' }, {
      subrama: 's1', capa: 'empleados', llaves: llavesPropuestas(vista, espacios),
      granular: { columna: 'Num', propiedad: 'ID', normalizacion: {} },
      roles: { tipoUso: 'Tipo de uso' }, valorFlotante: 'Flotante', multiEspacio: { F1: [] },
    })
    const res = ligarPorPropiedades([{ ...fuente, liga: b }], espacios)
    expect(res.filas.F1.espacios).toEqual([])
    expect(resumenConteo(res).conGranular).toBe(0)
  })
  it('asignarRol en conteo: una columna tiene un solo rol', () => {
    expect(asignarRol({ tipoUso: 'A', vicerrectoria: 'B' }, 'A', 'vicerrectoria')).toEqual({ vicerrectoria: 'A' })
  })
  it('resumenConteo: ligadas + cada motivo = total de filas; flotantes y con granular', () => {
    // F1, F2 → T|N1 (F2 flotante, F1 granular); F3 sin nivel; F4 → Q|N1 no existe; F5 → N2 existe pero no en T
    expect(resumenConteo(r)).toEqual({ filas: 5, ligadas: 2, flotantes: 1, conGranular: 1, sinValor: 1, sinNormalizar: 0, nivelSinGeometria: 2 })
  })
  it('resumenConteo cuenta una vez una fila que falla en dos fuentes (con el primer motivo)', () => {
    const dos = ligarPorPropiedades([fuente, { ...fuente, subrama: 's2', nombre: 'Dos', liga: { ...borrador, subrama: 's2' } }], espacios)
    expect(resumenConteo(dos)).toMatchObject({ filas: 5, ligadas: 2, sinValor: 1, nivelSinGeometria: 2 })
  })
  it('faltantesUnicos: una entrada por fila sin nivel en ninguna fuente, con su primera falla', () => {
    const dos = ligarPorPropiedades([fuente, { ...fuente, subrama: 's2', nombre: 'Dos', liga: { ...borrador, subrama: 's2' } }], espacios)
    expect(faltantesUnicos(dos)).toEqual([
      { llave: 'F3', subrama: 's1', motivo: 'sinValor' },
      { llave: 'F4', subrama: 's1', motivo: 'nivelSinGeometria' },
      { llave: 'F5', subrama: 's1', motivo: 'nivelSinGeometria' },
    ])
  })
  it('guidsConDatos: los espacios de los niveles con filas (aunque la clave use otros nombres de propiedad)', () => {
    expect([...guidsConDatos(r, espacios)].sort()).toEqual(['g1', 'g2'])
    const otro: ResultadoConteo = { ...r, niveles: { 'Q|N2': { ...r.niveles['T|N1'], clave: 'Q|N2', valores: { Edificio: 'Q', Nivel: 'N2' } } } }
    expect([...guidsConDatos(otro, espacios)]).toEqual(['g4'])
  })
  it('ligaConteoAprobada: el resultado es el de TODAS las fuentes; huella y llaves de fila de esta vista', () => {
    const otraVista: Vista = { tabla: { columnas: COLS, filas: [['G1', 'T', 'N3', '', 'Asignado', '']] }, llaves: ['G1'], faltantes: [] }
    const otra: FuenteConteo = { subrama: 's0', nombre: 'Cero', vista: otraVista, liga: { ...borrador, id: 'l0', subrama: 's0' } }
    const l = ligaConteoAprobada(borrador, [otra, fuente], vista, espacios, 'hm', 'Ana', '2026-01-01T00:00:00.000Z')
    expect(l.aprobada).toMatchObject({ autor: 'Ana', huellaDatos: huella(vista.tabla) + 'hm', llavesFilas: ['F1', 'F2', 'F3', 'F4', 'F5'] })
    const res = l.aprobada!.resultado as ResultadoConteo
    expect(Object.keys(res.niveles).sort()).toEqual(['T|N1', 'T|N3'])
    expect(res.filas.G1.subramas).toEqual(['s0'])
  })
})

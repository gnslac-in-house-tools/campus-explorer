import { describe, expect, it } from 'vitest'
import { boundaryEdges, footprint, pointInPolygon, trisArea } from './geometry.ts'
import { muestrear } from '../io/readDrawing.ts'
import { DEFAULTS, cloneParams, ordenEdificios } from './params.ts'
import { edificioDe, nivelOrden, prepare, puestosDe } from './prepare.ts'
import { agregados, edificioNivel, porEquipo } from './metrics.ts'
import { arbol } from './jerarquia.ts'
import type { Dataset, RawPerson, RawSpace } from './types.ts'

/** Una caja de 2 × 3 × 3.5 como malla triangulada (12 triángulos). */
function caja(x = 0, y = 0, z = 0, w = 2, d = 3, h = 3.5) {
  const v = [
    [x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z],
    [x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h],
  ]
  // normales hacia afuera (abajo: horario visto desde arriba)
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]
  return { pos: v.flat(), idx: f.flat() }
}

describe('geometría', () => {
  it('el área es la de la cara inferior, no la de todas las caras', () => {
    const { pos, idx } = caja()
    const fp = footprint(pos, idx)
    expect(fp.area).toBeCloseTo(6, 6)
    // 2·(2·3) + 2·(2·3.5) + 2·(3·3.5) = 12 + 14 + 21 = 47
    expect(fp.areaCaras).toBeCloseTo(47, 6)
    expect(fp.z1 - fp.z0).toBeCloseTo(3.5, 6)
    expect(trisArea(fp.tris)).toBeCloseTo(6, 6)
  })
  it('el contorno de la huella son 4 aristas', () => {
    const { pos, idx } = caja()
    expect(boundaryEdges(footprint(pos, idx).tris).length / 4).toBe(4)
  })
  it('punto en polígono', () => {
    const sq = [0, 0, 10, 0, 10, 10, 0, 10]
    expect(pointInPolygon(5, 5, sq)).toBe(true)
    expect(pointInPolygon(15, 5, sq)).toBe(false)
  })
  it('un bulge de 1 es medio círculo antihorario', () => {
    const pts = muestrear([{ x: 0, y: 0, bulge: 1 }, { x: 2, y: 0 }], false, 4)
    // el punto medio del arco está debajo de la cuerda, en (1, -1)
    expect(pts[4]).toBeCloseTo(1, 6)
    expect(pts[5]).toBeCloseTo(-1, 6)
  })
})

describe('reglas de puestos', () => {
  it('sigue la regla por Nombre', () => {
    expect(puestosDe('Oficina individual', '3', DEFAULTS).n).toBe(1)
    expect(puestosDe('Espacio abierto', '12', DEFAULTS).n).toBe(12)
    expect(puestosDe('Recepción', '0', DEFAULTS).n).toBe(1)
    expect(puestosDe('Espacio abierto', 'Por validar', DEFAULTS)).toEqual({ n: 0, porValidar: true })
    expect(puestosDe('Sala de juntas', '10', DEFAULTS).n).toBe(0)
  })
  it('un cambio de regla en la calculadora cambia los puestos', () => {
    const p = cloneParams(DEFAULTS)
    p.reglaPuesto['Sala de juntas'] = 'asientos'
    expect(puestosDe('Sala de juntas', '10', p).n).toBe(10)
  })
})

describe('parámetros', () => {
  it('ordenEdificios ordena natural: 2 < 10 < A', () => {
    expect(['10', 'A', '2'].sort(ordenEdificios)).toEqual(['2', '10', 'A'])
  })

  it('nivelOrden usa el orden genérico de códigos y sus etiquetas', () => {
    expect(nivelOrden('X', 'NSO')[0]).toBeLessThan(nivelOrden('X', 'N1')[0])
    expect(nivelOrden('X', 'NA')[1]).toBe('Planta baja')
    expect(nivelOrden('X', 'NC')[1]).toBe('Nivel −2')
    expect(nivelOrden('X', 'NC')[0]).toBeLessThan(nivelOrden('X', 'NB')[0])
    expect(nivelOrden('X', 'N2')).toEqual([nivelOrden('X', 'N2')[0], 'N2'])
    expect(nivelOrden('X', 'N8')[0]).toBeLessThan(nivelOrden('X', 'N9')[0])
    expect(nivelOrden('X', 'N9')[0]).toBeLessThan(99)
    expect(nivelOrden('X', 'zzz')[0]).toBe(99)
  })

  it('edificioDe: el User Text «Edificio» manda; si no, la capa padre', () => {
    const r = (layer: string, attrs: Record<string, string>) => ({ guid: 'g', layer, attrs, tris: [], outline: [] }) as unknown as RawSpace
    expect(edificioDe(r('E5::N2', { Edificio: ' Torre Norte ' }))).toBe('Torre Norte')
    expect(edificioDe(r('E5::N2', {}))).toBe('5')
    expect(edificioDe(r('B::N2', {}))).toBe('B')
  })
})

/* ---------------- personas por nivel (capa «Empleados») ---------------- */

const espacio = (guid: string, edificio: string, nivel: string, extra: Record<string, string> = {}): RawSpace => ({
  guid, layer: '', attrs: { ID: guid, Edificio: edificio, Nivel: nivel, Nombre: 'Oficina individual', Categoría: 'Trabajo individual', ...extra },
  tris: [], edges: [], area: 10, areaCaras: 10, z0: 0, h: 3, sinGeometria: false,
})
const persona = (llave: string, nivelClave: string, espacios: string[], extra: Partial<RawPerson> = {}): RawPerson => {
  const [edificio, nivel] = nivelClave.split('|')
  return { llave, grupo: 'Grupo A', edificio, nivel, nivelClave, flotante: espacios.length === 0, tipoUso: '', vicerrectoria: '', direccion: '', espacios, ...extra }
}
const datos = (spaces: RawSpace[], people: RawPerson[]): Dataset =>
  ({ spaces, people, outlines: [], plantas: [], origin: [0, 0], fuentes: {}, avisos: [] }) as Dataset

describe('personas contadas por nivel', () => {
  // un nivel con 2 espacios y 5 personas: 2 ubicadas en un espacio (granulares) y 3 flotantes
  const d = datos(
    [espacio('g1', 'T', 'N1'), espacio('g2', 'T', 'N1'), espacio('g3', 'T', 'N2')],
    [
      persona('p1', 'T|N1', ['g1']),
      persona('p2', 'T|N1', ['g2'], { grupo: 'Grupo B' }),
      persona('p3', 'T|N1', []),
      persona('p4', 'T|N1', []),
      persona('p5', 'T|N1', []),
    ],
  )
  const pr = prepare(d, DEFAULTS)
  const [s1, s2, s3] = pr.spaces

  it('con los dos espacios del nivel visibles cuentan las 5 (incluye flotantes)', () => {
    expect(agregados([s1, s2, s3], pr.people, DEFAULTS).personas).toHaveLength(5)
    expect(agregados([s1, s2], pr.people, DEFAULTS).flotantes).toBe(3)
  })
  it('ocultar un espacio del nivel deja las 5; ocultar los dos, 0', () => {
    expect(agregados([s1], pr.people, DEFAULTS).personas).toHaveLength(5)
    expect(agregados([s3], pr.people, DEFAULTS).personas).toHaveLength(0)
    expect(agregados([], pr.people, DEFAULTS).personas).toHaveLength(0)
  })
  it('el filtro de grupo limita las personas', () => {
    expect(agregados([s1, s2], pr.people, DEFAULTS, new Set(['Grupo B'])).personas.map((x) => x.llave)).toEqual(['p2'])
  })
  it('los espacios conocen su nivel y los grupos de su nivel; nCuarto son las granulares', () => {
    expect(s1.nivelClave).toBe('T|N1')
    expect(s1.gruposNivel).toEqual(['Grupo A', 'Grupo B'])
    expect(s3.gruposNivel).toEqual([])
    expect([s1.nCuarto, s2.nCuarto, s3.nCuarto]).toEqual([1, 1, 0])
    expect(s1.gente.map((x) => x.llave)).toEqual(['p1'])
    expect('nAM' in s1).toBe(false)
  })
  it('sp es el primer espacio que existe', () => {
    const q = prepare(datos([espacio('g1', 'T', 'N1')], [persona('p', 'T|N1', ['no-existe', 'g1'])]), DEFAULTS)
    expect(q.people[0].sp?.guid).toBe('g1')
    expect(q.people[0].sp).toBe(q.spaces[0])
  })
  it('una persona en dos espacios cuenta en ambos nCuarto y una sola vez en los totales', () => {
    const q = prepare(datos([espacio('g1', 'T', 'N1'), espacio('g2', 'T', 'N1')], [persona('p', 'T|N1', ['g1', 'g2'])]), DEFAULTS)
    expect(q.spaces.map((s) => s.nCuarto)).toEqual([1, 1])
    expect(agregados(q.spaces, q.people, DEFAULTS).personas).toHaveLength(1)
  })
  it('sobrecupo: más personas granulares que puestos', () => {
    const q = prepare(
      datos([espacio('g1', 'T', 'N1')], [persona('a', 'T|N1', ['g1']), persona('b', 'T|N1', ['g1'])]),
      DEFAULTS,
    )
    expect(q.spaces[0].puestos).toBe(1)
    expect(agregados(q.spaces, q.people, DEFAULTS).sobrecupos.map((s) => s.guid)).toEqual(['g1'])
  })
  it('edificio × nivel y el árbol cuentan las personas del nivel', () => {
    const { G } = edificioNivel([s1], pr.people, DEFAULTS)
    expect(G.get('T|N1')?.personas).toBe(5)
    expect(G.get('T|N1')?.flotantes).toBe(3)
    const nodos = arbol('edificio', [s1, s2, s3], pr.people)
    expect(nodos.find((n) => n.nombre === 'T')?.hijos.find((h) => h.nombre === 'N1')?.personas).toBe(5)
  })
  it('el comparador cuenta a cada persona en su vicerrectoría, por grupo', () => {
    const q = prepare(
      datos([espacio('g1', 'T', 'N1')], [
        persona('a', 'T|N1', [], { vicerrectoria: 'VR 1', grupo: 'Grupo A' }),
        persona('b', 'T|N1', [], { vicerrectoria: 'VR 1', grupo: 'Grupo B' }),
        persona('c', 'T|N2', [], { vicerrectoria: 'VR 1' }),
      ]),
      DEFAULTS,
    )
    const [f] = porEquipo(q.spaces, q.people, DEFAULTS)
    expect(f.equipo).toBe('VR 1')
    expect(f.personas).toBe(2)
    expect(f.flotantes).toBe(2)
    expect(f.grupos).toEqual({ 'Grupo A': 1, 'Grupo B': 1 })
  })
  it('los parámetros ya no traen alcance ni liga por ID', () => {
    expect('alcanceIncluido' in DEFAULTS).toBe(false)
    expect('ligarPorId' in DEFAULTS).toBe(false)
    expect('ligas' in pr).toBe(false)
  })
})

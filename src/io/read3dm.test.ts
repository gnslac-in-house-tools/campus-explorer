import { describe, expect, it } from 'vitest'
import { read3dm } from './read3dm.ts'
import { loadRhino3dm } from './rhino.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Un .3dm en memoria (metros) con capas y objetos: curvas cerradas de área útil y un espacio con User Text. */
async function modelo(): Promise<Uint8Array> {
  const rh = await loadRhino3dm()
  const doc = new rh.File3dm()
  doc.settings().modelUnitSystem = rh.UnitSystem.Meters
  const capa = (nombre: string, padre?: string) => {
    const l = new rh.Layer()
    l.name = nombre
    if (padre) l.parentLayerId = padre
    return doc.layers().add(l)
  }
  const iUtil = capa('Área útil')
  const iDefault = capa('Default')
  const iA = capa('A')
  const idA = doc.layers().get(iA).id
  const iA1 = capa('N1', idA)
  const rect = (x: number, y: number, w: number, h: number) =>
    new rh.PolylineCurve([[x, y, 0], [x + w, y, 0], [x + w, y + h, 0], [x, y + h, 0], [x, y, 0]])
  const curva = (g: any, layerIndex: number, ut: Record<string, string>) => {
    const at = new rh.ObjectAttributes()
    at.layerIndex = layerIndex
    for (const [k, v] of Object.entries(ut)) at.setUserString(k, v)
    return doc.objects().add(g, at)
  }
  curva(rect(0, 0, 10, 5), iUtil, { Tipo: 'Área útil', Edificio: 'A', Nivel: 'N1', Area: '%<Area("x")>%' })
  curva(rect(20, 0, 2, 3), iUtil, { Edificio: 'A', Nivel: 'N1' })
  // en otra capa, pero con Tipo «Área útil»
  curva(rect(0, 20, 4, 4), iDefault, { Tipo: 'Área útil', Edificio: 'A', Nivel: 'N2' })
  // abierta: no cuenta
  curva(new rh.PolylineCurve([[0, 0, 0], [1, 0, 0], [1, 1, 0]]), iUtil, { Edificio: 'A', Nivel: 'N3' })
  // un espacio (sin malla: basta para el User Text) cuyo Nivel es el campo de texto con la capa de otro objeto
  const marca = curva(rect(60, 60, 1, 1), iA1, {})
  curva(rect(50, 50, 1, 1), iA1, { ID: 'A-1', Nivel: `%<ObjectLayer("${marca}")>%` })
  return doc.toByteArray()
}

describe('read3dm', () => {
  it('lee el área útil de las curvas cerradas por edificio y nivel, y evalúa ObjectLayer', async () => {
    const m = await read3dm(await modelo())
    expect(m.areaUtil.map((f) => ({ ...f, area: Math.round(f.area * 100) / 100 }))).toEqual([
      { edificio: 'A', nivel: 'N1', area: 56 },
      { edificio: 'A', nivel: 'N2', area: 16 },
    ])
    expect(m.avisos.some((a) => a.includes('curva abierta'))).toBe(true)
    expect(m.spaces).toHaveLength(1)
    expect(m.spaces[0].attrs.Nivel).toBe('N1')
  })
})

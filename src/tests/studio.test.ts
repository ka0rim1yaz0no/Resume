import { readFileSync, readdirSync } from 'node:fs'
import { inks } from '../data/inks'
import { describe, expect, it } from 'vitest'
import { Box3, BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Texture, Vector3 } from 'three'
import { cloneStudioMaterial, studioEdgeFinish } from '../three/studioMaterials'
import { sampleSurface } from '../three/surfaceCloud'
import { dockVisibility } from '../three/contentChoreography'

describe('Consistent studio and surface dissolve', () => {
  it('uses the four interface colors independently of the artwork', () => {
    const swatches = new Set<string>(Object.values(inks))
    expect(swatches).toEqual(new Set(['#ee5001', '#fcffff', '#cbfd03', '#000000']))
    const files = [
      ...readdirSync('src').filter(name => name.endsWith('.css')).map(name => 'src/' + name),
      'src/components/silk-cursor.css', 'public/favicon.svg',
    ]
    for (const file of files) {
      const paint = readFileSync(file, 'utf8').match(/#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{4}|[a-f\d]{3})\b/gi) ?? []
      for (const color of paint) expect(swatches.has(color.toLowerCase()), file + ' contains ' + color).toBe(true)
    }
  })
  it('preserves authored colour and cached material maps while making an owned satin clone', () => {
    const colour = new Texture(), packed = new Texture()
    const source = new MeshStandardMaterial({ map: colour, roughnessMap: packed, metalnessMap: packed, roughness: 0.2, metalness: 1 })
    const owned = cloneStudioMaterial(source) as MeshStandardMaterial
    expect(owned).not.toBe(source)
    expect(owned.map).toBe(colour)
    expect(owned.roughnessMap).toBeNull()
    expect(owned.metalnessMap).toBe(packed)
    expect(owned.roughness).toBeGreaterThan(0.85)
    expect(owned.metalness).toBeLessThan(0.4)
    expect(owned.forceSinglePass).toBe(true)
    expect(owned.transparent).toBe(false)
    expect(owned.alphaHash).toBe(true)
    expect(owned.depthWrite).toBe(true)
    expect(source.forceSinglePass).toBe(false)
    expect(source.roughnessMap).toBe(packed)
    expect(source.metalnessMap).toBe(packed)
    expect(source.roughness).toBe(0.2)
    owned.dispose(); source.dispose(); colour.dispose(); packed.dispose()
  })
  it('keeps laptop albedos and display pixels while softening the machined edges', () => {
    const hardware = new MeshStandardMaterial({ color: '#3a5945', name: 'Satin aluminum' })
    const display = new MeshStandardMaterial({ color: '#ddffee', name: 'Display pixels', map: new Texture() })
    const body = cloneStudioMaterial(hardware, 'project-laptop') as MeshStandardMaterial
    const edgeSource = new MeshStandardMaterial({ name: 'Machined edges' })
    const edge = cloneStudioMaterial(edgeSource, 'project-laptop') as MeshStandardMaterial
    const screen = cloneStudioMaterial(display, 'project-laptop') as MeshStandardMaterial
    expect(body.color).toEqual(hardware.color)
    expect(edge.color).toEqual(edgeSource.color)
    expect(edge.roughness).toBe(studioEdgeFinish.roughness)
    expect(screen.toneMapped).toBe(false)
    expect(edge.color.r).toBeGreaterThan(body.color.r)
    expect(hardware.color).toEqual(new Color('#3a5945'))
    expect(screen.color).toEqual(display.color)
    expect(screen.map).toBe(display.map)
    body.dispose(); screen.dispose(); edge.dispose(); edgeSource.dispose(); hardware.dispose(); display.map?.dispose(); display.dispose()
  })
  it('keeps the source albedo, engraving and normal maps of each interactive asset', () => {
    const source = new MeshStandardMaterial({ color: '#3562c8', map: new Texture(), normalMap: new Texture() })
    for (const id of ['systems-sculpture', 'project-laptop', 'workflow-board', 'react-js'] as const) {
      const result = cloneStudioMaterial(source, id) as MeshStandardMaterial
      expect(result.color).toEqual(source.color)
      expect(result.map).toBe(source.map)
      expect(result.normalMap).toBe(source.normalMap)
      expect(result.roughness).toBeGreaterThan(0.9)
      result.dispose()
    }
    source.map?.dispose(); source.normalMap?.dispose(); source.dispose()
  })
  it('samples normalized surfaces independently of the live camera-stage pose', () => {
    const rig = new Group(), normalized = new Group()
    normalized.scale.setScalar(2)
    const mesh = new Mesh(new BoxGeometry(1, 1, 1))
    normalized.add(mesh); rig.add(normalized)
    const first = sampleSurface(rig, mesh).points
    rig.position.set(5, 3, -2); rig.rotation.y = 0.7; rig.scale.setScalar(0.75)
    const second = sampleSurface(rig, mesh).points
    const bounds = new Box3(), point = new Vector3()
    for (let i = 0; i < first.length; i += 3) {
      expect(second[i]).toBeCloseTo(first[i], 5)
      expect(second[i + 1]).toBeCloseTo(first[i + 1], 5)
      expect(second[i + 2]).toBeCloseTo(first[i + 2], 5)
      point.fromArray(first, i); bounds.expandByPoint(point)
      expect(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z))).toBeCloseTo(1, 5)
    }
    expect(bounds.min.x).toBeCloseTo(-1); expect(bounds.max.x).toBeCloseTo(1)
    mesh.geometry.dispose()
  })
  it('fades the skill visual before its geometry cuts through the header', () => {
    const rect = { left: 0, top: 130, width: 400, height: 300 }
    expect(dockVisibility(rect, 100)).toBe(1)
    expect(dockVisibility({ ...rect, top: 70 }, 100)).toBeCloseTo(0.5)
    expect(dockVisibility({ ...rect, top: 40 }, 100)).toBe(0)
    expect(dockVisibility({ ...rect, top: -400 }, 100)).toBe(0)
  })
})

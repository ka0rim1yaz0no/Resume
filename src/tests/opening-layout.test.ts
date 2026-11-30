import { describe, expect, it } from 'vitest'
import { Box3, BufferGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { frameOpeningSculpture, frameStudioCamera, openingSilhouetteBounds, openingViewport } from '../three/openingLayout'
import { openingCamera, stageHandoff } from '../three/choreography'

describe('opening framing', () => {
  const desktop = { frame: { left: 24, top: 24, width: 1232, height: 681 }, hero: { left: 560, top: 205, width: 648, height: 440 } }
  const phone = { frame: { left: 12, top: 12, width: 366, height: 742 }, hero: { left: 24, top: 477, width: 342, height: 398 } }

  it.each([desktop, phone])('matches the assembly and hero viewport edges at both ends of the glide', ({ frame, hero }) => {
    expect(openingViewport(hero, frame, 1)).toEqual(frame)
    expect(openingViewport(hero, frame, 0)).toEqual(hero)
    expect(openingViewport(hero, frame, 0.5)).toEqual(frame)
    const docking = openingViewport(hero, frame, 0.105)
    expect(docking.width).toBeCloseTo((hero.width + frame.width) / 2)
    expect(docking.top).toBeLessThan((hero.top + frame.top) / 2)
    for (const [progress, end] of [[0.0001, hero], [0.2099, frame]] as const) {
      const near = openingViewport(hero, frame, progress)
      for (const axis of ['top', 'left', 'width', 'height'] as const) expect(near[axis]).toBeCloseTo(end[axis], 4)
    }
  })

  it('holds the completed sculpture in the central stage before the hero handoff', () => {
    const { frame: stage, hero } = desktop
    for (const p of [0.35, 0.28, 0.23, 0.21]) expect(openingViewport(hero, stage, p)).toEqual(stage)
    expect(openingViewport(hero, stage, 0.1).left).toBeGreaterThan(stage.left)
    expect(openingCamera(0.28, false).x).toBeGreaterThan(0.5)
    expect(openingCamera(0.28, false).z).toBe(6.7)
  })

  it.each([desktop, phone])('shows the final magnetic tap after framing without changing the scale', ({ frame, hero }) => {
    const camera = new PerspectiveCamera(35, 1, 0.1, 40), rig = new Group()
    rig.position.z = -8.45
    rig.updateMatrixWorld()
    const bounds = [new Box3(new Vector3(-1.4, -1.2, -0.3), new Vector3(1.4, 1.2, 0.3))]
    const sample = (time: number) => {
      frameStudioCamera(camera, frame, hero)
      frameOpeningSculpture(camera, frame, frame, rig, bounds, 1 - time)
      const p = rig.position.clone().project(camera)
      return { x: p.x * frame.width / 2, y: p.y * frame.height / 2, scale: camera.projectionMatrix.elements[5] }
    }
    const still = sample(0.78), tap = sample(0.688), rebound = sample(0.706)
    expect(tap.x - still.x).toBeLessThan(-0.7)
    expect(tap.y - still.y).toBeLessThan(-0.7)
    expect(Math.hypot(tap.x - still.x, tap.y - still.y)).toBeLessThan(frame.width < 400 ? 2.5 : 3.2)
    expect(rebound.x).toBeGreaterThan(still.x)
    expect(tap.scale).toBe(still.scale)
    expect(rebound.scale).toBe(still.scale)
    expect(sample(0.736)).toEqual(still)
  })

  it('frames occupied regions of the visible geometry, including transformed outlying vertices', () => {
    const asset = new Group(), material = new MeshBasicMaterial()
    const body = new Mesh(new BufferGeometry(), material), cap = new Mesh(new BufferGeometry(), material)
    const local = [new Vector3(-2, -1, 0.5), new Vector3(2, -1, 0.5), new Vector3(0, 1.25, -1)]
    body.geometry.setFromPoints(local)
    body.rotation.y = 0.4
    body.position.x = 0.3
    cap.geometry.setFromPoints([new Vector3(9, 9, 9)])
    cap.geometry.userData.assemblyCap = true
    asset.add(body, cap)
    asset.updateMatrixWorld()
    const surface = local.map(p => p.clone().applyMatrix4(body.matrixWorld).multiplyScalar(0.75))
    const cells = openingSilhouetteBounds(asset, 0.75, new Box3().setFromPoints(surface))
    expect(surface.every(point => cells.some(cell => cell.containsPoint(point)))).toBe(true)
    expect(cells.some(cell => cell.containsPoint(new Vector3(0, 0, 0)))).toBe(false)
    expect(cells.some(cell => cell.containsPoint(new Vector3(6.75, 6.75, 6.75)))).toBe(false)
    body.geometry.dispose(); cap.geometry.dispose(); material.dispose()
  })

  it.each([desktop, phone])('fills the opening with the centred assembled model, then eases into its hero framing', ({ frame, hero }) => {
    const camera = new PerspectiveCamera(35, hero.width / hero.height, 0.1, 40)
    const rig = new Group()
    rig.position.set(0.25, -0.14, -8.45)
    rig.rotation.y = 0.35
    rig.updateMatrixWorld()
    const parts = [new Box3(new Vector3(-1.4, -1.2, -0.5), new Vector3(1.4, -0.8, 0.5)),
      new Box3(new Vector3(-0.75, -0.8, -0.2), new Vector3(0.85, 1.3, 0.15))]
    const corners = parts.flatMap(box => Array.from({ length: 8 }, (_, i) => new Vector3(
      i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z,
    ).applyMatrix4(rig.matrixWorld)))
    const measure = (progress: number) => {
      const viewport = openingViewport(hero, frame, progress)
      frameStudioCamera(camera, viewport, hero)
      frameOpeningSculpture(camera, viewport, frame, rig, parts, progress)
      const box = new Box3().setFromPoints(corners.map(p => p.clone().project(camera)))
      const size = box.getSize(new Vector3()).multiplyScalar(0.5)
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.y), Math.abs(box.max.y))).toBeLessThan(0.94)
      return { centre: box.getCenter(new Vector3()), width: size.x * viewport.width, fill: Math.max(size.x, size.y) }
    }
    const stage = measure(1)
    expect(stage.centre.x).toBeCloseTo(0, 6)
    expect(stage.centre.y).toBeCloseTo(0, 6)
    expect(stage.fill).toBeGreaterThanOrEqual(0.85)
    expect(measure(0.21).width).toBeCloseTo(stage.width, 6)
    let prior = stage.width
    for (const progress of [0.18, 0.14, 0.1, 0.06, 0.02, 0]) {
      const { width } = measure(progress)
      expect(width).toBeLessThan(prior)
      prior = width
    }
    expect(prior).toBeLessThan(stage.width * 0.8)
    expect(measure(1).width).toBeCloseTo(stage.width, 6)
    frameStudioCamera(camera, hero, hero)
    const end = camera.projectionMatrix.clone()
    expect(measure(0.00001).width).toBeCloseTo(prior, 5)
    measure(0)
    expect(camera.projectionMatrix.equals(end)).toBe(true)
  })

  it('keeps the same pixels per unit as the viewer widens into the story', () => {
    const from = { left: 330, top: 150, width: 550, height: 360 }
    const to = { left: 80, top: 96, width: 480, height: 580 }
    const reference = { width: 480, height: 360 }, camera = new PerspectiveCamera(35, 1, 0.1, 40)
    const sample = new Vector3(0.75, 1.25, -8)
    const projected = (scroll: number) => {
      const { rect } = stageHandoff(from, to, scroll, 0, 1000)
      frameStudioCamera(camera, rect, reference)
      const p = sample.clone().project(camera)
      return [p.x * rect.width, p.y * rect.height]
    }
    const start = projected(0)
    for (const scroll of [300, 760, 1000, 500, 0]) projected(scroll).forEach((v, i) => expect(v).toBeCloseTo(start[i], 6))
  })

  it('moves from an elevated establishing shot to the exact hero camera without a velocity jump', () => {
    const start = openingCamera(1, false)
    const end = openingCamera(0, false)
    expect(end).toEqual({ x: 0, y: 0.15, z: 6.7, lookX: 0, lookY: 0, fov: 35 })
    expect(start.x).toBeLessThan(-1)
    expect(start.y).toBeGreaterThan(end.y)
    expect(openingCamera(0.5, false).z).toBe(start.z)
    expect(openingCamera(0.5, false).fov).toBe(start.fov)
    expect(Math.abs(openingCamera(0.5, true).x)).toBeLessThan(Math.abs(openingCamera(0.5, false).x))
    for (const endpoint of [0, 1]) {
      const near = openingCamera(endpoint === 0 ? 0.0001 : 0.9999, false)
      const pose = openingCamera(endpoint, false)
      for (const key of ['x', 'y', 'z', 'fov'] as const) expect(Math.abs(near[key] - pose[key])).toBeLessThan(0.000001)
    }
  })
})

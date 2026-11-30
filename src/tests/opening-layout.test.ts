import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { frameStudioCamera, openingViewport } from '../three/openingLayout'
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

  it.each([desktop, phone])('projects the same model size through the opening and hero viewers', ({ frame, hero }) => {
    const camera = new PerspectiveCamera(35, hero.width / hero.height, 0.1, 40)
    const modelCorner = new Vector3(1, 1, -7)
    const heroProjection = modelCorner.clone().project(camera)
    for (const progress of [1, 0.21, 0.105, 0]) {
      const viewport = openingViewport(hero, frame, progress)
      frameStudioCamera(camera, viewport, hero)
      const projection = modelCorner.clone().project(camera)
      expect(projection.x * viewport.width).toBeCloseTo(heroProjection.x * hero.width)
      expect(projection.y * viewport.height).toBeCloseTo(heroProjection.y * hero.height)
    }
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

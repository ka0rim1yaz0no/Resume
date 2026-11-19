import { describe, expect, it } from 'vitest'
import { ribbonPaths, traceTrail, type TrailSample } from '../components/silkTrail'

describe('Desktop silk ribbon', () => {
  it('retains the same tail duration at different display refresh rates', () => {
    for (const hz of [30, 60, 144, 240]) {
      const samples: TrailSample[] = []
      let result = traceTrail(samples, { x: 0, y: 0, time: 0 })
      for (let time = 1000 / hz; time < 500; time += 1000 / hz) {
        result = traceTrail(samples, { x: time * 0.3, y: 0, time })
      }
      expect(result.length).toBeCloseTo(46.2, 5)
    }
  })

  it('bounds path complexity during dense input without truncating the ribbon', () => {
    const samples: TrailSample[] = []
    for (let i = 0; i < 400; i++) traceTrail(samples, { x: i * 0.3, y: 0, time: i / 4 })
    const result = traceTrail(samples, { x: 120, y: 0, time: 100 })
    expect(result.length).toBe(92)
    expect(result.points.length).toBeLessThanOrEqual(25)
    expect(result.points.at(-1)?.distance).toBe(92)
  })

  it('bends around a change of direction instead of connecting the endpoints', () => {
    const samples: TrailSample[] = []
    for (const [x, y, time] of [[0, 0, 0], [10, 0, 10], [20, 0, 20], [20, 10, 30]]) {
      traceTrail(samples, { x, y, time })
    }
    const result = traceTrail(samples, { x: 20, y: 20, time: 40 })
    expect(result.points).toContainEqual({ x: 0, y: -20, distance: 20 })
    expect(ribbonPaths(result.points, result.length).glint).toContain('Q')
  })

  it('retracts completely when movement stops', () => {
    const samples: TrailSample[] = []
    traceTrail(samples, { x: 0, y: 0, time: 0 })
    let previous = traceTrail(samples, { x: 70, y: 0, time: 60 }).length
    for (let time = 76; time <= 300; time += 16) {
      const result = traceTrail(samples, { x: 70, y: 0, time })
      expect(result.length).toBeLessThanOrEqual(previous)
      previous = result.length
    }
    expect(previous).toBe(0)
    expect(ribbonPaths([{ x: 0, y: 0, distance: 0 }], 0)).toEqual({ ribbon: '', glint: '' })
  })

  it('keeps rapid reversals and long pointer jumps inside the local effect layer', () => {
    const samples: TrailSample[] = []
    for (const [x, y, time] of [[0, 0, 0], [400, 30, 16], [100, -90, 32]]) {
      traceTrail(samples, { x, y, time })
    }
    const result = traceTrail(samples, { x: 450, y: 100, time: 48 })
    const paths = ribbonPaths(result.points, result.length)
    expect(result.length).toBe(92)
    expect(result.points.every(point => Math.hypot(point.x, point.y) <= 92.0001)).toBe(true)
    expect(paths.ribbon + paths.glint).not.toMatch(/NaN|Infinity/)
  })
})

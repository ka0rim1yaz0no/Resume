import { describe, expect, it } from 'vitest'
import { createRenderBudget } from '../three/renderBudget'

function sampleFrames(delta: number, pixelRatio: number, mobile = true) {
  const budget = createRenderBudget(mobile)
  let result = null
  for (let frame = 0; frame <= (mobile ? 18 : 36); frame++) result = budget.sample(delta, pixelRatio)
  return result!
}

describe('Adaptive rendering', () => {
  it('responds to slow phone frames above 120ms', () => {
    const result = sampleFrames(0.15, 1)
    expect(result.frameMs).toBeCloseTo(150)
    expect(result.pixelRatio).toBeCloseTo(0.9)
  })

  it('keeps full density when frames are smooth', () => {
    expect(sampleFrames(1 / 60, 1).pixelRatio).toBe(1)
  })

  it('bounds density so slower devices retain clear model silhouettes', () => {
    expect(sampleFrames(0.08, 0.75).pixelRatio).toBe(0.75)
    expect(sampleFrames(0.08, 0.85, false).pixelRatio).toBe(0.85)
  })

  it('excludes idle time when drawing resumes', () => {
    const budget = createRenderBudget(true)
    budget.sample(1 / 60, 1)
    budget.reset()
    expect(budget.sample(8, 1)).toBeNull()
    let result = null
    for (let frame = 0; frame < 18; frame++) result = budget.sample(1 / 60, 1)
    expect(result?.frameMs).toBeCloseTo(1000 / 60)
    expect(result?.pixelRatio).toBe(1)
  })
})

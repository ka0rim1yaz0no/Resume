/** Adapt pixel density from active frames, excluding the first frame after idle. */
export function createRenderBudget(mobile: boolean) {
  let frames = 0
  let seconds = 0
  let warming = true
  const reset = () => {
    frames = 0
    seconds = 0
    warming = true
  }

  return {
    reset,
    sample(delta: number, pixelRatio: number) {
      if (warming) { warming = false; return null }
      if (!Number.isFinite(delta) || delta <= 0) return null
      seconds += Math.min(delta, 0.25)
      frames++
      if (frames < (mobile ? 18 : 36)) return null

      const average = seconds / frames
      const nextRatio = average > 1 / 34 ? Math.max(mobile ? 0.75 : 0.85, pixelRatio - 0.1) : pixelRatio
      frames = 0
      seconds = 0
      return { frameMs: average * 1000, pixelRatio: nextRatio }
    },
  }
}

import type { PerspectiveCamera } from 'three'
import { blend, type StageRect } from './choreography'
import { openingDock } from './sculptureAssembly'

export function openingViewport(hero: StageRect, frame: StageRect, progress: number): StageRect {
  const dock = openingDock(progress)
  const lift = Math.sin(Math.PI * dock) ** 2 * Math.min(32, Math.abs(hero.left - frame.left) * 0.065)
  return { left: blend(hero.left, frame.left, dock), top: blend(hero.top, frame.top, dock) - lift, width: blend(hero.width, frame.width, dock), height: blend(hero.height, frame.height, dock) }
}

/** A larger viewer reveals more of the set at the same pixels per world unit. */
export function frameStudioCamera(camera: PerspectiveCamera, viewport: StageRect, reference: Pick<StageRect, 'width' | 'height'>) {
  const width = Math.min(reference.width, viewport.width)
  const height = Math.min(reference.height, viewport.height)
  const view = camera.view
  if (view?.enabled && camera.aspect === width / height && view.fullWidth === width && view.fullHeight === height && view.width === viewport.width && view.height === viewport.height) return
  camera.setViewOffset(width, height, (width - viewport.width) / 2, (height - viewport.height) / 2, viewport.width, viewport.height)
}

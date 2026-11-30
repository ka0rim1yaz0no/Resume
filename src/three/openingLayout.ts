import { Box3, MathUtils, Matrix4, Mesh, Vector3, type Object3D, type PerspectiveCamera } from 'three'
import { blend, type StageRect } from './choreography'
import { magneticShake, openingDock } from './sculptureAssembly'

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
  const x = (width - viewport.width) / 2, y = (height - viewport.height) / 2
  if (view?.enabled && camera.aspect === width / height && view.fullWidth === width && view.fullHeight === height && view.width === viewport.width && view.height === viewport.height && view.offsetX === x && view.offsetY === y) return
  camera.setViewOffset(width, height, x, y, viewport.width, viewport.height)
}

const transform = new Matrix4(), corner = new Vector3(), projected = new Box3()

/** Cache small occupied regions once at load. A box around a whole assembly
 * part also encloses large empty corners around the circular feet. */
export function openingSilhouetteBounds(asset: Object3D, scale: number, bounds: Box3) {
  const bins = 4
  const size = bounds.getSize(new Vector3())
  const factor = new Vector3(bins / (size.x || 1), bins / (size.y || 1), bins / (size.z || 1))
  const cells: Box3[] = []
  const point = new Vector3()
  asset.traverse(node => {
    if (!(node instanceof Mesh) || node.geometry.userData.assemblyCap) return
    const vertices = node.geometry.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i).applyMatrix4(node.matrixWorld).multiplyScalar(scale)
      const x = MathUtils.clamp(Math.floor((point.x - bounds.min.x) * factor.x), 0, bins - 1)
      const y = MathUtils.clamp(Math.floor((point.y - bounds.min.y) * factor.y), 0, bins - 1)
      const z = MathUtils.clamp(Math.floor((point.z - bounds.min.z) * factor.z), 0, bins - 1)
      const index = (z * bins + y) * bins + x
      const cell = cells[index] ??= new Box3()
      cell.expandByPoint(point)
    }
  })
  return cells.filter(Boolean)
}

/** Compose the full-screen opening around the assembled geometry. Incoming
 * pieces can cross the perimeter without pulling the camera back. At release
 * the optical centre and size ease into the already framed landing shot. */
export function frameOpeningSculpture(camera: PerspectiveCamera, viewport: StageRect, stage: StageRect, rig: Object3D, parts: Box3[], opening: number) {
  const hold = openingDock(opening), view = camera.view
  if (!view?.enabled || hold === 0) return
  transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(rig.matrixWorld)
  projected.makeEmpty()
  for (const box of parts) {
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
      projected.expandByPoint(corner.applyMatrix4(transform))
    }
  }
  if (projected.isEmpty()) return
  const width = (projected.max.x - projected.min.x) * viewport.width / 2
  const height = (projected.max.y - projected.min.y) * viewport.height / 2
  const fit = Math.min(stage.width * 0.91 / Math.max(1, width), stage.height * 0.86 / Math.max(1, height))
  const scale = blend(1, fit, hold)
  const fullWidth = view.fullWidth * scale, fullHeight = view.fullHeight * scale
  const centreX = (projected.min.x + projected.max.x) * viewport.width / 4
  const centreY = (projected.min.y + projected.max.y) * viewport.height / 4
  // Apply the final down-left tap after centring so framing cannot cancel it.
  const tap = magneticShake(opening, Math.min(stage.width, stage.height))
  camera.setViewOffset(fullWidth, fullHeight,
    (fullWidth - viewport.width) / 2 + centreX * scale * hold + tap * 0.64,
    (fullHeight - viewport.height) / 2 - centreY * scale * hold - tap * 0.77,
    viewport.width, viewport.height)
}

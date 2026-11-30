import { MathUtils, Matrix4, Mesh, PerspectiveCamera, Vector2, Vector3, type Box3, type Object3D } from 'three'

const corner = new Vector3()
const viewFromBounds = new Matrix4()
const slopes = new Vector2()

function framingSlopes(camera: PerspectiveCamera, aspect: number, padding: number) {
  const vertical = camera.zoom / (Math.tan(MathUtils.degToRad(camera.fov * 0.5)) * (1 - padding * 2))
  slopes.set(vertical / Math.max(0.1, aspect), vertical)
  // frameStudioCamera enlarges a centered film gate while keeping the lens
  // fixed. Its additional visible area also belongs to the safe frame.
  const view = camera.view
  if (view?.enabled) {
    slopes.x *= view.fullWidth / view.width
    slopes.y *= view.fullHeight / view.height
  }
  return slopes
}
// The scripted hero and story share one working distance for the sculpture,
// its companion and the traveling laptop. Narrower windows need more width.
export function productShotDistance(camera: PerspectiveCamera, aspect: number) {
  const slope = Math.tan(MathUtils.degToRad(camera.fov * 0.5)) * 0.93
  return Math.max(8.45, 0.85 + 2.45 / (slope * Math.max(0.1, aspect)))
}
/** Back away along the existing cinematic shot until every bounds corner fits.
 * This preserves the authored lens, aim and movement, including user rotation. */
export function cameraRetreat(camera: PerspectiveCamera, bounds: Box3, aspect: number, padding = 0.035, world?: Matrix4) {
  camera.updateMatrixWorld()
  const { x, y } = framingSlopes(camera, aspect, padding)
  const transform = world ? viewFromBounds.multiplyMatrices(camera.matrixWorldInverse, world) : camera.matrixWorldInverse
  return boundsRetreat(bounds, transform, x, y)
}

function boundsRetreat(bounds: Box3, transform: Matrix4, invSlopeX: number, invSlopeY: number) {
  if (bounds.isEmpty()) return 0
  let retreat = 0
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z)
    corner.applyMatrix4(transform)
    retreat = Math.max(retreat, Math.abs(corner.x) * invSlopeX + corner.z, Math.abs(corner.y) * invSlopeY + corner.z)
  }
  return retreat
}

export function createSceneFramer() {
  const direction = new Vector3()
  let distance = 0
  return (scene: Object3D, camera: PerspectiveCamera, aspect: number, delta: number, newWindow = false, shotDistance = 0) => {
    camera.updateMatrixWorld()
    const minimum = Math.max(0, shotDistance + camera.matrixWorldInverse.elements[14])
    // The camera and its frustum are common to every visible laptop part.
    const { x: invSlopeX, y: invSlopeY } = framingSlopes(camera, aspect, 0.035)
    let required = 0
    scene.updateMatrixWorld()
    const visit = (object: Object3D) => {
      if (!object.visible || object.userData.screenSpace || object.userData.excludeFromFraming) return
      const authoredBounds = (object.userData.frameBounds || object.userData.openingFrameBounds) as Box3 | Box3[] | undefined
      if (authoredBounds) {
        const transform = viewFromBounds.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld)
        if (Array.isArray(authoredBounds)) {
          for (const part of authoredBounds) required = Math.max(required, boundsRetreat(part, transform, invSlopeX, invSlopeY))
        } else {
          required = Math.max(required, boundsRetreat(authoredBounds, transform, invSlopeX, invSlopeY))
        }
        return
      }
      if (object instanceof Mesh) {
        const geometry = object.geometry
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        // Fit each oriented mesh, avoiding empty corners around compositions.
        if (geometry.boundingBox) {
          const transform = viewFromBounds.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld)
          required = Math.max(required, boundsRetreat(geometry.boundingBox, transform, invSlopeX, invSlopeY))
        }
      }
      object.children.forEach(visit)
    }
    visit(scene)
    // Grow the safe distance immediately; ease back in as the composition
    // becomes smaller. A fast drag can never outrun the frame's safe bounds.
    distance = newWindow ? required : Math.max(required, MathUtils.damp(distance, required, 9, Math.min(delta, 0.05)))
    const retreat = Math.max(minimum, distance)
    camera.getWorldDirection(direction)
    camera.position.addScaledVector(direction, -retreat)
    camera.updateMatrixWorld()
    return retreat
  }
}

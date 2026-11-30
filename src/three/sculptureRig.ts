import { Matrix4, Vector3, type Euler, type Mesh, type Object3D, type PerspectiveCamera } from 'three'
import { assemblyPieceCount, assemblyPose, assemblySettledAt } from './sculptureAssembly'

/** Only owned scene nodes move. Cached GLTF geometry and materials stay shared. */
export function bindSculptureAssembly(root: Object3D) {
  const bound: { object: Object3D; position: Vector3; rotation: Euler; index: number }[] = []
  const caps: Object3D[] = []
  root.traverse(object => {
    if ((object as Mesh).geometry?.userData.assemblyCap) caps.push(object)
    const index = object.userData.assemblyPiece
    if (Number.isInteger(index) && index >= 0 && index < assemblyPieceCount) bound.push({ object, position: object.position.clone(), rotation: object.rotation.clone(), index })
  })
  const localToEye = new Matrix4(), eyeToLocal = new Matrix4(), point = new Vector3()
  let atRest = false
  const reset = () => {
    if (atRest || !bound.length) return
    atRest = true
    for (const cap of caps) cap.visible = false
    for (const piece of bound) {
      piece.object.position.copy(piece.position)
      piece.object.rotation.copy(piece.rotation)
      piece.object.updateMatrix()
      piece.object.updateMatrixWorld(true)
    }
  }
  return {
    count: bound.length, reset,
    update(opening: number, camera: PerspectiveCamera) {
      if (!bound.length) return
      if (1 - opening >= assemblySettledAt) { reset(); return }
      atRest = false
      for (const cap of caps) cap.visible = true
      const projection = camera.projectionMatrix.elements
      for (const piece of bound) {
        const parent = piece.object.parent!
        localToEye.multiplyMatrices(camera.matrixWorldInverse, parent.matrixWorld)
        eyeToLocal.copy(localToEye).invert()
        point.copy(piece.position).applyMatrix4(localToEye)
        const jointDepth = point.z
        point.applyMatrix4(camera.projectionMatrix)
        const pose = assemblyPose(piece.index, opening, point.x, point.y, camera.view)
        const depth = jointDepth + pose.z
        // Intersect the projected flight path with the piece's own depth
        // plane, then put the physical pivot back in its parent's space.
        point.set((pose.x + projection[8]) * -depth / projection[0], (pose.y + projection[9]) * -depth / projection[5], depth)
        piece.object.position.copy(point.applyMatrix4(eyeToLocal))
        piece.object.rotation.set(piece.rotation.x + pose.rx, piece.rotation.y + pose.ry, piece.rotation.z + pose.rz, piece.rotation.order)
        piece.object.updateMatrix()
        piece.object.updateMatrixWorld(true)
      }
    },
  }
}

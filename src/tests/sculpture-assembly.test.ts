import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { assemblyPieceCount, assemblyPose, assemblyTurn, magneticShake, openingCompanion, openingContacts, openingPhase } from '../three/sculptureAssembly'
import { bindSculptureAssembly } from '../three/sculptureRig'
import { openingCamera } from '../three/choreography'
import { createSceneFramer } from '../three/cameraFraming'
import mobileModels from '../data/mobileModels.json'
import { bindProjectAssembly } from '../three/projectAssembly'

describe('Sculpture assembly', () => {
  it('leaves another modelâ€™s cut surfaces under their own rigâ€™s control', () => {
    const root = new Group(), geometry = new BoxGeometry(), material = new MeshBasicMaterial(), cap = new Mesh(geometry, material)
    geometry.userData.assemblyCap = true; root.add(cap)
    bindSculptureAssembly(root).reset()
    bindProjectAssembly(root).update(0, false)
    expect(cap.visible).toBe(true)
    geometry.dispose(); material.dispose()
  })
  it('ships seven independently pivoted cuts in both asset profiles', () => {
    for (const file of ['public/models/systems-sculpture.glb', `public/models/mobile/${mobileModels['systems-sculpture']}`]) {
      const glb = readFileSync(file)
      const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
      const pieces = json.nodes.filter((node: { extras?: { assemblyPiece?: number } }) => node.extras?.assemblyPiece !== undefined)
      expect(pieces.map((node: { extras: { assemblyPiece: number } }) => node.extras.assemblyPiece).sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
      expect(pieces.every((node: { mesh?: number; translation?: number[] }) => node.mesh !== undefined && node.translation?.length === 3)).toBe(true)
    }
  })

  it('locks the base before the display and returns every cut to its exact original pose', () => {
    expect(assemblyPose(0, 0.6).assembled).toBe(1)
    expect(assemblyPose(6, 0.6).assembled).toBeLessThan(0.82)
    for (let index = 0; index < assemblyPieceCount; index++) {
      expect(assemblyPose(index, 0)).toEqual({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, assembled: 1 })
      let prior = 0
      for (let step = 0; step <= 100; step++) {
        const pose = assemblyPose(index, 1 - step / 100)
        expect(Object.values(pose).every(Number.isFinite)).toBe(true)
        expect(pose.assembled).toBeGreaterThanOrEqual(prior)
        prior = pose.assembled
      }
    }
    expect(assemblyTurn(0)).toEqual({ rx: 0, ry: 0, rz: 0 })
    expect(openingCompanion(1)).toBe(0)
    expect(openingCompanion(0.3)).toBe(0)
    expect(openingCompanion(0)).toBe(1)
  })

  it.each([[366, 742], [1384, 778], [820, 320]])('flies the actual pivots from seven screen edges and corners at %i Ã— %i', (width, height) => {
    const original = new Group()
    for (let index = 0; index < assemblyPieceCount; index++) {
      const piece = new Group(); piece.userData.assemblyPiece = index; piece.position.set(index * 0.1, index * 0.2, 0)
      piece.rotation.set(0.15, index * 0.07, 0.02)
      original.add(piece)
    }
    const clone = original.clone(true), rig = bindSculptureAssembly(clone)
    const restRotations = clone.children.map(piece => piece.rotation.clone())
    clone.position.set(-0.4, 0.6, -0.2)
    clone.scale.setScalar(1.35)
    clone.rotation.set(0.12, 0.45, -0.08)
    clone.updateMatrixWorld()
    const camera = new PerspectiveCamera(35, width / height, 0.1, 40)
    camera.position.set(-0.6, 0.3, 8.45)
    camera.lookAt(0.2, 0.1, 0)
    camera.setViewOffset(width * 1.4, height * 1.4, width * 0.16, height * 0.24, width, height)
    camera.updateMatrixWorld()
    expect(rig.count).toBe(7)
    const edges = [[0.08, -1.04], [-1.03, 0.19], [-0.15, 1.04], [1.03, -0.13], [-1.01, 0.92], [0.96, -1.02], [0.94, 1.03]]
    for (const progress of [1, 0.5, 0.8, 1]) {
      rig.update(progress, camera)
      if (progress === 1) clone.children.forEach((piece, i) => {
        const centre = piece.getWorldPosition(new Vector3()).project(camera)
        expect(centre.x).toBeCloseTo(edges[i][0], 6)
        expect(centre.y).toBeCloseTo(edges[i][1], 6)
      })
    }
    rig.update(0.2, camera)
    rig.reset()
    clone.children.forEach((piece, i) => {
      expect(piece.position.equals(original.children[i].position)).toBe(true)
      expect(piece.rotation.equals(restRotations[i])).toBe(true)
    })
    expect(original.children[6].position.y).toBeCloseTo(1.2)
  })

  it('keeps the display moving through the catch and settles it after the final contact', () => {
    const approach = assemblyPose(6, 0.5)
    const caught = assemblyPose(6, 0.42)
    expect(approach.assembled).toBeGreaterThan(0.74)
    expect(caught.assembled).toBeGreaterThan(approach.assembled)
    expect(caught.assembled).toBeLessThan(0.91)
    expect(assemblyPose(6, 0.39).assembled).toBeGreaterThan(caught.assembled)
    expect(assemblyPose(6, 1 - openingContacts.at(-1)!).assembled).toBe(1)
    expect(assemblyPose(6, 0.25)).toEqual({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, assembled: 1 })
  })

  it('settles the magnetic impact before docking', () => {
    for (const p of [0, 0.1, 0.22, 0.4, 0.8, 1]) expect(magneticShake(p, false)).toEqual({ x: 0, y: 0 })
    expect(Math.abs(magneticShake(0.308, false).x)).toBeGreaterThan(0.01)
    for (let step = 0; step <= 100; step++) {
      const shake = magneticShake(step / 100, false)
      expect(Math.hypot(shake.x, shake.y)).toBeLessThan(0.028)
    }
  })

  it('finishes all magnetic connections before the camera and viewport leave the centre', () => {
    for (const compact of [false, true]) {
      for (let index = 0; index < assemblyPieceCount; index++) {
        expect(assemblyPose(index, 0.25, 0.3, -0.2)).toEqual({ x: 0.3, y: -0.2, z: 0, rx: 0, ry: 0, rz: 0, assembled: 1 })
      }
      expect(magneticShake(0.23, compact)).toEqual({ x: 0, y: 0 })
    }
    expect(openingPhase(0.8)).toBe('gathering')
    expect(openingPhase(0.35)).toBe('magnetizing')
    expect(openingPhase(0.25)).toBe('assembled')
    expect(openingPhase(0.1)).toBe('landing')
  })

  it('fits the complete sculpture after the impact and throughout its hero handoff', () => {
    const root = new Group(), material = new MeshBasicMaterial(), geometry = new BoxGeometry(0.9, 0.38, 1.3)
    for (let index = 0; index < assemblyPieceCount; index++) {
      const piece = new Mesh(geometry, material); piece.userData.assemblyPiece = index
      piece.position.set(index > 3 ? 0 : (index - 1.5) * 0.6, -1.2 + index * 0.37, 0); root.add(piece)
    }
    const rig = bindSculptureAssembly(root), fit = createSceneFramer()
    for (const aspect of [0.75, 960 / 760, 1.6]) {
      const camera = new PerspectiveCamera(35, aspect, 0.1, 40)
      for (let step = 0; step <= 30; step++) {
        const opening = 0.23 * (1 - step / 30), shot = openingCamera(opening, aspect < 1)
        camera.position.set(shot.x, shot.y, shot.z); camera.fov = shot.fov; camera.lookAt(shot.lookX, shot.lookY, 0); camera.updateProjectionMatrix()
        fit(root, camera, aspect, 1 / 60)
        rig.update(opening, camera)
        for (const piece of root.children) for (let corner = 0; corner < 8; corner++) {
          const box = geometry.boundingBox!
          const p = new Vector3(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z).applyMatrix4(piece.matrixWorld).project(camera)
          expect(Math.abs(p.x)).toBeLessThanOrEqual(0.931)
          expect(Math.abs(p.y)).toBeLessThanOrEqual(0.931)
        }
      }
    }
    geometry.dispose(); material.dispose()
  })
})

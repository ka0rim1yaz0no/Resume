import type { Euler, Mesh, Object3D, Vector3 } from 'three'
import { blend, clamp, magneticPull, magneticRebound } from './choreography'
import { contentWeight, type ContentStage } from './contentChoreography'

const ease = (value: number) => { const t = clamp(value); return t ** 3 * (t * (t * 6 - 15) + 10) }
const inspectionLift = 0.16
const paths = [
  // Reserve the display's lift inside the original fully-open silhouette.
  { offset: [-0.10, 0.95 - inspectionLift, -0.36], rotation: [-0.12, -0.08, -0.02], delay: 0, contact: 0.62 },
  { offset: [0.10, 0.32, 0.28], rotation: [0.10, 0.035, 0.015], delay: 0.08, contact: 0.53 },
  { offset: [-0.06, -0.33, 0.06], rotation: [0.025, -0.025, -0.01], delay: 0.14, contact: 0.44 },
] as const

const separation = (index: number, expansion: number) => ease((expansion - paths[index].delay) / (1 - paths[index].delay))
const reboundDuration = 0.20
const finalContact = Math.max(...paths.map(path => path.contact))
const recoilWeights = paths.map(path => 0.047 / Math.hypot(...path.offset))
const releaseTension = 0.10
const releaseGlide = 0.54
const releaseDuration = releaseTension + releaseGlide + finalContact - Math.min(...paths.map(path => path.contact))

// Release the last joint to seat first. A small outward flex loads the joint,
// then the magnetic grip gives way into a longer, eased flight.
function releaseProgress(index: number, elapsed: number) {
  const local = elapsed - (finalContact - paths[index].contact)
  const travel = local - releaseTension
  const flex = recoilWeights[index] * 0.45 * ease(local / releaseTension)
  const lift = 1 - magneticPull(1 - travel / 0.14)
  return blend(flex, 1, 0.10 * lift + 0.90 * ease(travel / releaseGlide))
}

/** A click or Escape starts from the current physical pose, including when a
 * visitor reverses mid-flight. Scrolling controls the viewer's presence separately. */
export function createProjectMotion() {
  const origins = [0, 0, 0]
  const grip = [1, 1, 1]
  const liftVelocity = [0, 0, 0]
  let liftedPart = -1
  let target = false, elapsed = 0, startAmount = 0, startImpact = 0
  const motion = {
    weights: [0, 0, 0], amount: 0, impact: 0, active: false,
    lifts: [0, 0, 0], lifting: false,
    updateLift(selected: number, animate: boolean, delta: number) {
      if (selected === liftedPart && !motion.lifting) return
      // Preserve position and velocity on a new selection, including a tap
      // that wakes an idle canvas. Each pivot follows a critically damped spring.
      const dt = selected === liftedPart ? clamp(delta, 0, 0.05) : 0
      liftedPart = selected
      const rate = 17, decay = Math.exp(-rate * dt)
      motion.lifting = false
      for (let i = 0; i < paths.length; i++) {
        const goal = Number(i === selected)
        const offset = motion.lifts[i] - goal
        const speed = liftVelocity[i]
        if (!animate || (Math.abs(offset) < 0.0005 && Math.abs(speed) < 0.005)) {
          motion.lifts[i] = goal
          liftVelocity[i] = 0
          continue
        }
        motion.lifting = true
        if (dt === 0) continue
        const impulse = speed + rate * offset
        motion.lifts[i] = goal + (offset + impulse * dt) * decay
        liftVelocity[i] = (speed - rate * impulse * dt) * decay
      }
    },
    update(expanded: boolean, animate: boolean, delta: number) {
      if (expanded !== target) {
        target = expanded
        elapsed = 0
        startAmount = motion.amount
        startImpact = motion.impact
        for (let i = 0; i < paths.length; i++) {
          origins[i] = motion.weights[i]
          // A part already clear of its joint can resume its glide immediately.
          grip[i] = 1 - ease(origins[i] / 0.18)
        }
        motion.active = true
      } else if (motion.active) {
        elapsed += Math.max(0, delta)
      } else {
        return
      }
      // The first demand frame can include seconds of idle time. The clock
      // starts at the toggle, then uses frame deltas only while in flight.
      const done = elapsed >= (expanded ? releaseDuration : finalContact + reboundDuration)
      if (!animate || done) {
        motion.amount = Number(expanded)
        motion.weights.fill(motion.amount)
        motion.impact = 0
        motion.active = false
        return
      }
      const residual = startImpact * (1 - ease(elapsed / reboundDuration))
      if (expanded) {
        motion.amount = blend(startAmount, 1, ease(elapsed / releaseDuration))
        const freeGlide = ease(elapsed / releaseGlide)
        for (let i = 0; i < paths.length; i++) {
          const progress = blend(freeGlide, releaseProgress(i, elapsed), grip[i])
          motion.weights[i] = blend(origins[i], 1, progress)
        }
        motion.impact = residual - 0.56 * grip[0] * magneticRebound((elapsed - releaseTension) / reboundDuration)
        return
      }
      motion.amount = startAmount * (1 - ease(elapsed / finalContact))
      for (let i = 0; i < paths.length; i++) {
        const contact = paths[i].contact
        const glide = ease(elapsed / (contact - 0.095))
        const pull = magneticPull(1 + (elapsed - contact) / 0.14)
        const recoil = magneticRebound((elapsed - contact) / reboundDuration)
        motion.weights[i] = origins[i] * (1 - (0.90 * glide + 0.10 * pull) - recoil * recoilWeights[i])
      }
      motion.impact = residual + Math.max(0, origins[0]) * magneticRebound((elapsed - finalContact) / reboundDuration)
    },
  }
  return motion
}

export function projectPartPose(index: number, expansion: number, compact: boolean, weight = 1, focus = 0) {
  const path = paths[index], progress = separation(index, expansion) * weight, travel = compact ? 0.88 : 1
  const liftY = inspectionLift * clamp(progress) * focus * travel
  if (progress === 0) return { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, liftY: 0 }
  return { x: path.offset[0] * progress * travel, y: path.offset[1] * progress * travel + liftY, z: path.offset[2] * progress * travel, liftY,
    rx: path.rotation[0] * progress, ry: path.rotation[1] * progress, rz: path.rotation[2] * progress }
}

export function projectPresence(from: ContentStage, to: ContentStage, mix: number, amount: number) {
  return contentWeight(from, to, mix, 'project') * amount
}

export function bindProjectAssembly(root: Object3D) {
  const parts: { object: Object3D; position: Vector3; rotation: Euler; anchor: Vector3; index: number; liftY: number }[] = [], caps: Object3D[] = []
  root.traverse(object => {
    if ((object as Mesh).geometry?.userData.assemblyCap) caps.push(object)
    const index = object.userData.projectPiece
    if (Number.isInteger(index) && index >= 0 && index < paths.length) {
      const anchor = object.position.clone().set(0, 0, 0)
      if (Array.isArray(object.userData.projectAnchor)) anchor.fromArray(object.userData.projectAnchor)
      parts.push({ object, position: object.position.clone(), rotation: object.rotation.clone(), anchor, index, liftY: 0 })
    }
  })
  let previous = -1, previousCompact = false
  const full = [1, 1, 1], neutral = [0, 0, 0], previousWeights = [...full], previousLifts = [...neutral]
  return {
    parts,
    update(expansion: number, compact: boolean, weights: readonly number[] = full, lifts: readonly number[] = neutral) {
      if (!parts.length) return
      if (expansion === previous && compact === previousCompact && weights.every((weight, i) => weight === previousWeights[i] && lifts[i] === previousLifts[i])) return
      previous = expansion; previousCompact = compact
      caps.forEach(cap => { cap.visible = expansion > 0.001 && weights.some(weight => Math.abs(weight) > 0.001) })
      for (const part of parts) {
        previousWeights[part.index] = weights[part.index]
        previousLifts[part.index] = lifts[part.index]
        const pose = projectPartPose(part.index, expansion, compact, weights[part.index], lifts[part.index])
        part.liftY = pose.liftY
        part.object.position.set(part.position.x + pose.x, part.position.y + pose.y, part.position.z + pose.z)
        part.object.rotation.set(part.rotation.x + pose.rx, part.rotation.y + pose.ry, part.rotation.z + pose.rz)
        part.object.updateMatrix()
      }
    },
  }
}

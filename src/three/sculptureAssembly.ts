import { blend, clamp } from './choreography'

const ease = (start: number, end: number, value: number) => {
  const t = clamp((value - start) / (end - start))
  return clamp(t * t * t * (t * (t * 6 - 15) + 10))
}

// Starting pivots and bends are in normalized screen coordinates. The
// foundation enters below, the three data modules come from left, top and
// right, and the core, bridge and display approach from separate corners.
const pieces = [
  { edge: [0.08, -1.04], rotation: [0.38, -0.36, -0.16], bend: [0.08, 0.02], depth: -0.45, start: 0, end: 0.38 },
  { edge: [-1.03, 0.19], rotation: [0.50, -0.95, -0.32], bend: [-0.03, 0.13], depth: 0.52, start: 0.03, end: 0.47 },
  { edge: [-0.15, 1.04], rotation: [-0.48, 0.65, 0.22], bend: [-0.11, 0.02], depth: -0.36, start: 0.08, end: 0.53 },
  { edge: [1.03, -0.13], rotation: [-0.46, 0.90, 0.32], bend: [0.03, -0.11], depth: -0.40, start: 0.05, end: 0.49 },
  { edge: [-1.01, 0.92], rotation: [0.40, -0.75, -0.42], bend: [0.11, 0.05], depth: -0.62, start: 0.12, end: 0.58 },
  { edge: [0.96, -1.02], rotation: [-0.40, 0.75, 0.36], bend: [-0.08, -0.07], depth: 0.36, start: 0.16, end: 0.63 },
  { edge: [0.94, 1.03], rotation: [0.50, -0.65, -0.28], bend: [-0.14, 0.04], depth: -0.72, start: 0.20, end: 0.68 },
] as const

export const assemblyPieceCount = pieces.length
export const openingContacts = pieces.map(piece => piece.end).sort((a, b) => a - b)
const finalContact = Math.max(...openingContacts)
const reboundDuration = 0.06
export const assemblySettledAt = finalContact + reboundDuration
export const openingDockStart = 0.79
export const openingDuration = (compact: boolean) => compact ? 4.2 : 4.8
export const openingPhase = (opening: number) => {
  const t = 1 - clamp(opening)
  return t < 0.5 ? 'gathering' : t < finalContact ? 'magnetizing' : t < openingDockStart ? 'assembled' : 'landing'
}

export function assemblyPose(index: number, opening: number, jointX = 0, jointY = 0) {
  const piece = pieces[index]
  const t = 1 - clamp(opening)
  // Overlap the long approach with the short magnetic pull so a piece slows
  // near its joint without stopping. Recoil follows the piece's approach.
  const approach = ease(piece.start, piece.end - 0.085, t)
  const lock = ease(piece.end - 0.125, piece.end, t)
  const arrive = 0.86 * approach + 0.14 * lock
  const contact = (t - piece.end) / reboundDuration
  const recoil = contact > 0 && contact < 1 ? -Math.sin(contact * Math.PI * 2.5) * (1 - contact) ** 3 * 0.008 : 0
  const remaining = 1 - arrive + recoil
  if (remaining === 0) return { x: jointX, y: jointY, z: 0, rx: 0, ry: 0, rz: 0, assembled: 1 }
  const arc = Math.sin(approach * Math.PI) * (1 - lock)
  return {
    x: blend(jointX, piece.edge[0], remaining) + arc * piece.bend[0],
    y: blend(jointY, piece.edge[1], remaining) + arc * piece.bend[1],
    z: piece.depth * remaining + arc * 0.36,
    rx: piece.rotation[0] * remaining, ry: piece.rotation[1] * remaining, rz: piece.rotation[2] * remaining,
    assembled: arrive,
  }
}

/** A short damped impact follows the last connection, before the hero handoff. */
export function magneticShake(opening: number, compact: boolean) {
  const impact = (1 - clamp(opening) - finalContact) / 0.085
  if (impact <= 0 || impact >= 1) return { x: 0, y: 0 }
  const amplitude = (compact ? 0.014 : 0.022) * (1 - impact) ** 2
  return { x: Math.sin(impact * Math.PI * 5) * amplitude, y: Math.sin(impact * Math.PI * 4) * amplitude * 0.55 }
}

export function assemblyTurn(opening: number) {
  if (opening <= 0) return { rx: 0, ry: 0, rz: 0 }
  const t = 1 - clamp(opening)
  const swing = ease(0, finalContact, t), centered = openingDock(opening)
  return { rx: blend(-0.16, 0.035, swing) * centered, ry: blend(-0.32, 0.32, swing) * centered, rz: -0.055 * (1 - swing) }
}

/** Keep the stage steady for the assembly, then carry it into the hero. */
export const openingDock = (opening: number) => 1 - ease(openingDockStart, 1, 1 - clamp(opening))
export const openingCompanion = (opening: number) => ease(0.87, 1, 1 - clamp(opening))

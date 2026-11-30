import { blend, clamp, type StageRect } from './choreography'
import { openingContacts, openingDockStart } from './sculptureAssembly'

const smooth = (start: number, end: number, value: number) => {
  const t = clamp((value - start) / (end - start))
  return t * t * (3 - 2 * t)
}

const lastContact = openingContacts[openingContacts.length - 1]
const openingLandingGlow = 0.56
export const silkRest = 0.29

export function openingWave(opening: number) {
  const time = 1 - clamp(opening)
  const rise = smooth(0.015, 0.2, time)
  const contact = smooth(lastContact - 0.14, lastContact, time) * (1 - smooth(lastContact + 0.02, openingDockStart, time))
  return blend(0.11 + rise * 0.29 + contact * 0.61, openingLandingGlow, smooth(openingDockStart, 1, time))
}

export function openingSilkHandoff(opening: number) {
  return smooth(openingDockStart, 0.935, 1 - opening)
}

export function landingWave(energy: number, seconds: number) {
  return blend(clamp(energy, silkRest, openingLandingGlow), silkRest, smooth(0.48, 2.2, seconds))
}

export function heroScrollWave(glow: number, departure: number, progress: number) {
  const leaving = blend(glow, openingLandingGlow, departure)
  const traveling = blend(leaving, 0.64, smooth(0, 0.42, progress))
  return blend(traveling, silkRest, smooth(0.6, 1, progress))
}

export function openingDust(opening: number) {
  const time = 1 - opening
  return smooth(0.06, 0.28, time) * (1 - smooth(lastContact + 0.01, openingDockStart, time)) * 0.47
}

export const transferEnergy = (progress: number) => progress > 0 && progress < 1 ? Math.sin(progress * Math.PI) ** 2 : 0

// A single clock survives the opening, landing and section cuts. Large scroll
// jumps add only a small gust, so anchor navigation cannot jerk the folds.
export function advanceSilkPhase(phase: number, delta: number, scrollTravel: number) {
  const step = clamp(delta, 0, 0.05)
  return phase + step * 0.92 + clamp(scrollTravel * 0.0027, -step * 1.35, step * 1.55)
}

export function silkCrossfade(mix: number) {
  const arrive = smooth(0.17, 0.83, mix)
  const level = silkRest + transferEnergy(mix) * 0.46
  return [level * (1 - arrive), silkRest * arrive + 0.65 * silkArrival(mix)] as const
}

export function silkArrival(progress: number) {
  return smooth(0.48, 0.7, progress) * (1 - smooth(0.86, 1, progress))
}

export function silkVisibility(rect: StageRect, header: number, height: number) {
  const available = Math.min(rect.height, height - header)
  if (rect.width <= 0 || available <= 0) return 0
  const visible = Math.min(height, rect.top + rect.height) - Math.max(header, rect.top)
  return smooth(0.12, 0.84, visible / available)
}

// The two hems bow around the subject. Dust follows these same paths, in
// viewer coordinates, independently of the model or camera transform.
export const silkHeight = /* glsl */ `
  float silkHeight(float x, float phase, float band, float aspect) {
    float side = 2.0 * x - 1.0;
    float bow = side * side;
    float hem = mix(0.18 + 0.21 * bow, 0.84 - 0.23 * bow, band);
    float span = mix(0.64, 1.0, smoothstep(0.44, 1.4, aspect));
    float billow = sin(x * 5.9 - phase * 0.74 + 1.7 * band);
    float turn = sin(x * 9.1 + phase * 0.39 - band);
    return hem + span * (0.11 * side + 0.085 * billow + 0.027 * turn);
  }
`

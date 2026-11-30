import { Color, Material, MeshStandardMaterial } from 'three'
import { inks } from '../data/inks'
import { printSurface } from './printInks'
import type { ModelId } from '../data/assets'

export const studioFinish = { roughness: 0.86, metalness: 0.3, envMapIntensity: 0.5, normalStrength: 0.2 }
export const studioEdgeFinish = { roughness: 0.68, metalness: 0.42, envMapIntensity: 0.65 }
export const studioLighting = { environment: 0.75, ambient: 0.3, key: 3, fill: 0.94, rim: 2.95 }
export const studioLightColors = { key: inks.white, fill: inks.white, rim: inks.white }
export const studioFade = {
  transparent: false, alphaHash: true, depthWrite: true,
  onBeforeCompile: printSurface,
  customProgramCacheKey: () => 'three-ink-print-v1',
}
export const studioPalette = { alloy: inks.tangerine, edge: inks.white, body: inks.tangerine, pearl: inks.white, dust: inks.tangerine, signal: inks.lime }

// A deeper reflectance keeps raised lettering orange under the key light.
export const reliefInk = new Color(inks.tangerine).multiplyScalar(0.24)

/** Carry the source mark's lightness into the studio lighting calculation. */
export function studioEnamelColor(source: Color) {
  return new Color().setScalar(source.r * 0.2126 + source.g * 0.7152 + source.b * 0.0722)
}

const laptopColors: Record<string, string> = {
  'Satin aluminum': inks.tangerine, 'Machined edges': inks.white, 'Graphite bezel': inks.tangerine,
  'Glass trackpad': inks.white, 'Copper connections': inks.lime, Fasteners: inks.white, 'Indicator glass': inks.white,
}

// Customize owned clones. Packed-map channels must not multiply the satin
// roughness back down. Authored colour maps and cached materials stay intact.
export function cloneStudioMaterial(source: Material, asset?: ModelId) {
  const material = source.clone()
  Object.assign(material, studioFade)
  if (material instanceof MeshStandardMaterial) {
    // These solid assets only fade during dust handoffs. Rendering both sides
    // in one pass preserves their surfaces without drawing every triangle twice.
    material.forceSinglePass = true
    material.roughnessMap = null
    material.metalnessMap = null
    material.roughness = studioFinish.roughness
    material.metalness = studioFinish.metalness
    material.envMapIntensity = studioFinish.envMapIntensity
    material.normalScale.setScalar(studioFinish.normalStrength)
    if (asset === 'project-laptop') {
      // The display and key legends stay authored and readable.
      if (laptopColors[source.name]) material.color.set(laptopColors[source.name])
      if (source.name === 'Machined edges' || source.name === 'Fasteners') Object.assign(material, studioEdgeFinish)
    }
  }
  return material
}

import { Material, MeshStandardMaterial } from 'three'
import type { ModelId } from '../data/assets'

export const studioFinish = { roughness: 0.93, metalness: 0.22, envMapIntensity: 0.48, normalStrength: 0.46 }
export const studioEdgeFinish = { roughness: 0.81, metalness: 0.39, envMapIntensity: 0.54 }
export const studioLighting = { environment: 0.78, ambient: 0.46, key: 2.65, fill: 0.85, rim: 1.9 }
export const studioLightColors = { key: '#ffffff', fill: '#ffffff', rim: '#ffffff' }
export const studioFade = { transparent: false, alphaHash: true, depthWrite: true }
export const studioPalette = { alloy: '#aab0b6', edge: '#ccd1d4', body: '#343a40', pearl: '#eef0ef' }

// A fine, dry surface fixed to the mesh. The pixel footprint removes grain
// below screen resolution as the part turns or moves through a smaller viewer.
const grainFinish: Material['onBeforeCompile'] = shader => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec2 p = vec2(dot(vGrain, vec3(67., 41., 27.)), dot(vGrain, vec3(-29., 53., 71.)));
      float footprint = max(fwidth(p.x), fwidth(p.y));
      float grain = sin(p.x) * sin(p.y) * (1. - smoothstep(1.2, 3.0, footprint));
      roughnessFactor = clamp(roughness + grain * 0.035, 0.76, 1.0);
      diffuseColor.rgb *= 1.0 + grain * 0.035;`)
}

const grain = { onBeforeCompile: grainFinish, customProgramCacheKey: () => 'matte-surface-grain-v1' }
export const matteEnamel = {
  ...studioFade, ...grain, roughness: studioFinish.roughness, metalness: studioFinish.metalness,
  envMapIntensity: studioFinish.envMapIntensity,
}

// Own only the material instance. Base colors, vertex colors, printed maps,
// normals and ambient occlusion all come directly from the supplied asset.
export function cloneStudioMaterial(source: Material, asset?: ModelId) {
  const material = source.clone()
  Object.assign(material, studioFade)
  if (asset === 'project-laptop' && (source.name === 'Display pixels' || source.name === 'Key legends')) material.toneMapped = false
  if (material instanceof MeshStandardMaterial) {
    material.forceSinglePass = true
    material.roughnessMap = null
    material.roughness = studioFinish.roughness
    material.metalness = Math.min(material.metalness, 0.30)
    material.envMapIntensity = studioFinish.envMapIntensity
    material.normalScale.multiplyScalar(asset === 'systems-sculpture' ? 0.62 : studioFinish.normalStrength)
    if (source.name === 'Machined edges' || source.name === 'Fasteners') Object.assign(material, studioEdgeFinish)
    Object.assign(material, grain)
  }
  return material
}

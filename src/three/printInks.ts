import { inks } from '../data/inks'

// These values go directly to the sRGB framebuffer after lighting and tone mapping.
const srgb = (hex: string) => 'vec3(' + [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(8)).join(', ') + ')'

export const printInkColors = /* glsl */ `
  const vec3 inkBlack = ${srgb(inks.black)};
  const vec3 inkOrange = ${srgb(inks.tangerine)};
  const vec3 inkPaper = ${srgb(inks.white)};
  const vec3 inkLime = ${srgb(inks.lime)};
`

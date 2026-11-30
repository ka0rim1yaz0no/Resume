import { inks } from '../data/inks'

// These values go directly to the sRGB framebuffer after lighting and tone mapping.
const srgb = (hex: string) => 'vec3(' + [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(8)).join(', ') + ')'

export const inkFunctions = /* glsl */ `
  const vec3 inkOrange = ${srgb(inks.tangerine)};
  const vec3 inkPaper = ${srgb(inks.white)};
  const vec3 inkLime = ${srgb(inks.lime)};
  float inkThreshold() {
    ivec2 p = ivec2(gl_FragCoord.xy) & 3;
    const float cell[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
    return (cell[p.x + 4 * p.y] + 0.5) / 16.0;
  }
`

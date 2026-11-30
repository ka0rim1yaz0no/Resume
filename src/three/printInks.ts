import type { Material } from 'three'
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

// Vary ink coverage like a printed halftone. The stock shader supplies the
// original texture detail, surface normals, lighting and animated dissolves.
export const printSurface: Material['onBeforeCompile'] = function (this: Material, shader) {
  const contour = 'roughness' in this
    ? 'light *= mix(0.48, 1.0, smoothstep(0.035, 0.26, abs(dot(normal, normalize(vViewPosition)))));'
    : ''
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\n' + inkFunctions)
    .replace('#include <colorspace_fragment>', /* glsl */ `#include <colorspace_fragment>
      float light = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      ${contour}
      float cell = inkThreshold();
      // Restrict the screen to the edges of a band. Broad faces stay a solid ink.
      float shade = light + (cell - 0.5) * 0.046;
      gl_FragColor.rgb = shade < 0.57 ? inkOrange : (shade < 0.72 ? inkLime : inkPaper);
      #ifdef STANDARD
        if (totalEmissiveRadiance.g - totalEmissiveRadiance.r > 0.045 + cell * 0.13) gl_FragColor.rgb = inkLime;
      #endif
    `)
}

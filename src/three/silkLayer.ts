import { Camera, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Scene, ShaderMaterial, Vector2, Vector4, type WebGLRenderer } from 'three'
import type { StageRect } from './choreography'
import { printInkColors } from './printInks'
import { silkHeight } from './waveMotion'

function silkGeometry(mobile: boolean) {
  const columns = mobile ? 36 : 52
  const rows = 3
  const vertices: number[] = [], triangles: number[] = []
  for (let band = 0; band < 2; band++) {
    const start = vertices.length / 3
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= columns; col++) {
        vertices.push(col / columns, 2 * row / rows - 1, band)
        if (row === rows || col === columns) continue
        const a = start + row * (columns + 1) + col
        const b = a + columns + 1
        triangles.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('aViewer', new InstancedBufferAttribute(new Float32Array([0, 1]), 1))
  geometry.setIndex(triangles)
  geometry.instanceCount = 1
  return geometry
}

type SilkWindow = { rect: StageRect; energy: number }

/** Both ribbons and both ends of a handoff share one draw behind the artwork. */
export function createSilkLayer(mobile: boolean) {
  const geometry = silkGeometry(mobile)
  const uniforms = {
    uPhase: { value: 0 }, uPassage: { value: 0 }, uEnergy: { value: new Vector2() }, uCanvasSize: { value: new Vector2() },
    uFirst: { value: new Vector4() }, uNext: { value: new Vector4() },
  }
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, forceSinglePass: true, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute float aViewer;
      uniform float uPhase, uPassage;
      uniform vec4 uFirst, uNext;
      uniform vec2 uEnergy, uCanvasSize;
      varying vec4 vFabric;
      varying vec2 vWindow;
      varying float vEnergy;
      ${silkHeight}
      void main() {
        vec4 viewer = mix(uFirst, uNext, aViewer);
        vEnergy = mix(uEnergy.x, uEnergy.y, aViewer);
        if (vEnergy < 0.003) {
          vFabric = vec4(0.0);
          vWindow = vec2(0.0);
          gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
          return;
        }
        vec2 size = max(vec2(1.0), uCanvasSize * viewer.zw);
        float aspect = size.x / size.y;
        float band = position.z;
        float along = position.x;
        float across = position.y;
        float x = along * 1.14 - 0.07;
        float fold = sin(x * 6.8 - uPhase * 0.72 + band * 1.6);
        // Follow the actual assembly or scroll cut, including reverse travel.
        // The accent leaves the frame at both endpoints, without a clock reset.
        float travel = mix(along, 1.0 - along, band) - mix(-0.28, 1.28, uPassage);
        float crest = 1.0 - smoothstep(0.03, 0.27, abs(travel));
        float energy = min(vEnergy, 1.0);
        float halfWidth = clamp(size.y * (0.007 + 0.029 * energy * energy), 1.8, 18.0);
        halfWidth *= mix(1.0, 0.50, band) * (0.68 + 0.31 * fold + 0.36 * crest);
        float y = silkHeight(x, uPhase, band, aspect) + across * halfWidth / size.y;
        x += across * halfWidth / size.x * (0.52 * fold);
        vFabric = vec4(across, band, fold, crest);
        vWindow = vec2(x, y);
        gl_Position = vec4((viewer.xy + vWindow * viewer.zw) * 2.0 - 1.0, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${printInkColors}
      varying vec4 vFabric;
      varying vec2 vWindow;
      varying float vEnergy;
      void main() {
        vec2 edge = min(vWindow, 1.0 - vWindow);
        if (min(edge.x, edge.y) <= 0.0) discard;
        float across = vFabric.x, band = vFabric.y, fold = vFabric.z, crest = vFabric.w;
        float aa = clamp(fwidth(across) * 0.55, 0.012, 0.55);
        float edgeAlpha = 1.0 - smoothstep(1.0 - aa, 1.0, abs(across));
        float unfurl = smoothstep(0.22, 0.86, vEnergy);
        float separator = mix(0.94, 0.16 + 0.18 * fold - 0.27 * crest, unfurl);
        vec3 face = mix(inkOrange, inkLime, band);
        vec3 reverse = mix(inkLime, inkOrange, band);
        vec3 ink = mix(inkBlack, face, smoothstep(-0.73 - aa, -0.73 + aa, across));
        ink = mix(ink, inkPaper, smoothstep(separator - aa, separator + aa, across));
        ink = mix(ink, reverse, smoothstep(separator + 0.27 - aa, separator + 0.27 + aa, across));
        ink = mix(ink, inkBlack, smoothstep(0.83 - aa, 0.83 + aa, across));
        float margin = smoothstep(0.0, 0.065, edge.x) * smoothstep(0.0, 0.05, edge.y);
        // At rest only the ends of the hems show. Open their length and
        // thickness during a cut so the ink stays crisp on a white stage.
        float reach = mix(0.18, 0.61, unfurl);
        float exposed = 1.0 - smoothstep(reach - 0.09, reach, edge.x);
        float opacity = smoothstep(0.0, 0.36, vEnergy) * exposed;
        gl_FragColor = vec4(ink, edgeAlpha * margin * opacity);
      }
    `,
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  const scene = new Scene()
  const camera = new Camera()
  scene.add(mesh)
  const place = (uniform: Vector4, rect: StageRect, canvas: StageRect) => uniform.set(
    (rect.left - canvas.left) / canvas.width, 1 - (rect.top - canvas.top + rect.height) / canvas.height,
    rect.width / canvas.width, rect.height / canvas.height,
  )
  return {
    scene, camera,
    draw(gl: WebGLRenderer, canvas: StageRect, phase: number, passage: number, first: SilkWindow, next: SilkWindow) {
      if (Math.max(first.energy, next.energy) <= 0.003 || canvas.width <= 0 || canvas.height <= 0) return
      uniforms.uCanvasSize.value.set(canvas.width, canvas.height)
      uniforms.uPhase.value = phase
      uniforms.uPassage.value = passage
      uniforms.uEnergy.value.set(first.energy, next.energy)
      place(uniforms.uFirst.value, first.rect, canvas)
      place(uniforms.uNext.value, next.rect, canvas)
      geometry.instanceCount = next.energy > 0.003 ? 2 : 1
      gl.render(scene, camera)
    },
    dispose() { geometry.dispose(); material.dispose() },
  }
}

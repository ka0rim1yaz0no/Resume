import { useMemo, type Ref } from 'react'
import type { Box3, Mesh, PlaneGeometry, ShaderMaterial } from 'three'

export type ProductShadowMesh = Mesh<PlaneGeometry, ShaderMaterial>

const vertex = /* glsl */ `
  varying vec2 vFloor;
  void main() {
    vFloor = (uv * 2.0 - 1.0) * vec2(1.30, -1.30);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragment = /* glsl */ `
  uniform float uVisibility;
  varying vec2 vFloor;
  void main() {
    vec2 p = vFloor - vec2(0.06, -0.06);
    #ifdef LAPTOP_FOOTPRINT
      vec2 q = abs(p - vec2(0.0, 0.10)) - vec2(0.77, 0.65);
      float distanceToFoot = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.16;
    #else
      // The central plinth and the five cylindrical feet of the supplied sculpture.
      float distanceToFoot = length((p - vec2(0.03, 0.0)) * vec2(1.0, 0.92)) - 0.34;
      distanceToFoot = min(distanceToFoot, length(p - vec2(-0.80, -0.12)) - 0.20);
      distanceToFoot = min(distanceToFoot, length(p - vec2(0.41, -0.82)) - 0.19);
      distanceToFoot = min(distanceToFoot, length(p - vec2(0.80, 0.24)) - 0.20);
      distanceToFoot = min(distanceToFoot, length(p - vec2(-0.26, 0.81)) - 0.19);
      distanceToFoot = min(distanceToFoot, length(p - vec2(0.45, 0.81)) - 0.19);
    #endif
    float contact = 1.0 - smoothstep(-0.06, 0.11, distanceToFoot);
    float penumbra = 1.0 - smoothstep(-0.04, 0.34, distanceToFoot);
    if (penumbra < 0.005) discard;
    gl_FragColor = vec4(vec3(0.0), (0.22 * contact + 0.10 * penumbra) * uVisibility);
  }
`

/** One two-triangle receiver. Its footprint lives in model space and never
 * changes the framing, picking or surface samples of the physical parts. */
export function ProductShadow({ id, bounds, ref }: { id: 'systems-sculpture' | 'project-laptop'; bounds: Box3; ref?: Ref<ProductShadowMesh> }) {
  const uniforms = useMemo(() => ({ uVisibility: { value: 1 } }), [])
  const defines = useMemo(() => id === 'project-laptop' ? { LAPTOP_FOOTPRINT: 1 } : {}, [id])
  return <mesh ref={ref} position={[0, bounds.min.y - 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}
    scale={[(bounds.max.x - bounds.min.x) * 1.3, (bounds.max.z - bounds.min.z) * 1.3, 1]}
    userData={{ excludeFromFraming: true }} renderOrder={-1}>
    <planeGeometry args={[1, 1]} />
    <shaderMaterial uniforms={uniforms} defines={defines} vertexShader={vertex} fragmentShader={fragment} transparent depthWrite={false} toneMapped={false} />
  </mesh>
}

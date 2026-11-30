import { studioLightColors, studioLighting } from './studioMaterials'

export function StudioLights() {
  return <>
    <ambientLight intensity={studioLighting.ambient} />
    <directionalLight position={[4.5, 5, 4]} intensity={studioLighting.key} color={studioLightColors.key} />
    <directionalLight position={[-4, 2, 4]} intensity={studioLighting.fill} color={studioLightColors.fill} />
    <directionalLight position={[-3.5, 2.5, -3]} intensity={studioLighting.rim} color={studioLightColors.rim} />
  </>
}

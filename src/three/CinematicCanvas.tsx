import { inks } from '../data/inks'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { PerspectiveCamera, useGLTF } from '@react-three/drei'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { ACESFilmicToneMapping, Box3, BufferGeometry, Group, Line, LineBasicMaterial, Material, MathUtils, Mesh, PMREMGenerator, Texture, Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { modelIds, modelRegistry, modelUrl, type ModelId } from '../data/assets'
import { useMediaQuery } from '../hooks/usePreferences'
import { blend, studioCameraZ, chapterPose, cinematicCamera, journeyPose, openingCamera, reactCompanionPose, stageHandoff, type StageRect } from './choreography'
import { contentCamera, contentDust, contentLock, contentPose, contentRoute, contentVisibility, handoffVisibility, viewportVisibility, type ContentDocks, type ContentRoute, type Dock } from './contentChoreography'
import { TravelParticles } from './TravelParticles'
import { createSilkLayer } from './silkLayer'
import { advanceSilkPhase, heroScrollWave, landingWave, openingSilkHandoff, openingWave, silkArrival, silkCrossfade, silkRest, silkVisibility } from './waveMotion'
import { SkillToken } from './SkillToken'
import { cloneStudioMaterial, studioLighting } from './studioMaterials'
import { StudioLights } from './StudioLights'
import { ProductShadow, type ProductShadowMesh } from './ProductShadow'
import { sampleSurface, type SurfaceTargets } from './surfaceCloud'
import { frameOpeningSculpture, frameStudioCamera, openingSilhouetteBounds, openingViewport } from './openingLayout'
import { advanceSkillTransition, createSkillTransition, skillDissolve } from './skillTransition'
import { technologyIcon } from '../data/technologies'
import { ExperienceIdentities, type IdentityScore } from './ExperienceIdentities'
import { organizationChapter } from './experienceChoreography'
import { createSceneFramer, productShotDistance } from './cameraFraming'
import { skillFrameBounds } from './skillFraming'
import { EducationIdentities, type EducationScore } from './EducationIdentities'
import { educationChapter, educationEntryProgress, schoolSurfaceIndex } from './educationChoreography'
import { assemblyTurn, openingCompanion, openingDock, openingPhase } from './sculptureAssembly'
import { bindSculptureAssembly } from './sculptureRig'
import { createRenderBudget } from './renderBudget'
import { bindProjectAssembly, createProjectMotion, projectPresence } from './projectAssembly'
import { bindProjectHighlight } from './projectHighlight'
import { createProjectPicker } from './projectPicking'
import { projectCardInView, projectPickRequest, projectPickSelected, type ProjectPickPoint } from './projectInteraction'

// Buffer decompression must not compete with touch scrolling on the main thread.
const startDecoderWorkers = MeshoptDecoder.useWorkers
if (typeof Worker !== 'undefined') {
  try { startDecoderWorkers(1) } catch { /* Synchronous decoder remains available. */ }
}

type Anchors = { hero: HTMLElement; openingStage: HTMLElement; journey: HTMLElement; frame: HTMLElement; section: HTMLElement; project: HTMLElement; experience: HTMLElement; skills: HTMLElement; education: HTMLElement }
type OpeningSculpture = { object: Group; bounds: Box3[]; assembly: ReturnType<typeof bindSculptureAssembly> }
type Score = EducationScore & { openingSculpture?: OpeningSculpture; progress: number; handoff: number; heroScroll: number; opening: number; projectMotion: ReturnType<typeof createProjectMotion>; projectExplosion: number; elapsed: number; wavePhase: number; inkPassage: number; active: boolean; turn: number; pointerX: number; pointerY: number; weights: number[]; viewport: StageRect; content: ContentRoute; flux: number; dockDissolve: number; dissolve: number; particleFrom: number; particleTo: number; particleMix: number; skillFlux: number; skillMix: number; skillFrom: number; skillTo: number; organizationFocus: number; organizationFlux: number; organizationDissolve: number; organizationFrom: number; organizationTo: number; organizationMix: number; organizationExploration: IdentityScore['organizationExploration']; exitOpacity: number; exploreYaw: number; explorePitch: number; exploreZoom: number }
type OwnedMaterial = { material: Material; opacity: number }
const framedDocks = ['project', 'experience', 'skills', 'education'] as const
const projectCallouts = [[14, 15], [84, 53], [17, 87]] as const
const canvasResize = { scroll: false, debounce: { scroll: 0, resize: 120 } }

function documentTop(element: HTMLElement) {
  let top = 0
  for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop + (node.offsetParent?.clientTop || 0)
  return top
}

function measureDock(element: HTMLElement, header: number, height?: number): Dock {
  const rect = element.getBoundingClientRect()
  const top = documentTop(element)
  const section = element.closest('section')
  const sectionArrival = section ? documentTop(section) - header - 10 : Infinity
  // Leave room for an in-view arrival after the complete model window enters.
  const visibleTop = height === undefined ? null : Math.max(header, height - rect.height - Math.min(120, height * 0.16))
  // The laptop's open action aligns its card near the header. Keep that
  // position in the native project window so raycasting remains available.
  const releaseRoom = height === undefined ? 0 : Math.min(element.dataset.scene === 'project' ? 36 : 96, height * 0.14)
  let pin: HTMLElement | null = element
  while (pin && pin.tagName !== 'SECTION' && getComputedStyle(pin).position !== 'sticky') pin = pin.parentElement
  if (pin && getComputedStyle(pin).position === 'sticky') {
    let container = pin.parentElement
    while (container && getComputedStyle(container).display === 'contents') container = container.parentElement
    // offsetTop on a stuck element includes its sticky displacement. All
    // content pins are the first flow item in their row, so derive the fixed
    // timeline position from that row rather than chasing the moving pin.
    const containerStyle = container ? getComputedStyle(container) : null
    const pinStyle = getComputedStyle(pin)
    const naturalTop = container ? documentTop(container) + container.clientTop + (parseFloat(containerStyle?.paddingTop || '0') || 0) + (parseFloat(pinStyle.marginTop) || 0) : top
    const pinnedTop = parseFloat(pinStyle.top) || header
    const pinnedAt = naturalTop - pinnedTop
    const inset = top - documentTop(pin)
    const sceneTop = naturalTop + inset
    const distance = Math.max(0, (container?.offsetHeight || 0) - pin.offsetHeight)
    if (visibleTop === null) return { rect, arrive: Math.min(pinnedAt, sectionArrival), leave: pinnedAt + Math.max(100, distance - 100) }
    const arrive = sceneTop - Math.max(pinnedTop + inset, visibleTop)
    const leave = distance > 0 ? pinnedAt + Math.max(0, distance - releaseRoom) : sceneTop - header - releaseRoom
    return { rect, arrive, leave: Math.max(arrive + 1, leave) }
  }
  if (visibleTop !== null) {
    const arrive = top - visibleTop
    return { rect, arrive, leave: Math.max(arrive + 1, top - header - releaseRoom) }
  }
  const arrive = top - header - 40
  return { rect, arrive: Math.min(arrive, sectionArrival), leave: arrive + Math.max(100, rect.height * 0.4) }
}

function useModelAsset(id: ModelId) {
  const entry = modelRegistry[id]
  // Optimized exports preserve the authored assembly pivots at every viewport.
  const { scene } = useGLTF(modelUrl(id, true), false, false, loader => loader.setMeshoptDecoder(MeshoptDecoder))
  const normalized = useMemo(() => {
    const clone = scene.clone(true)
    const box = new Box3().setFromObject(clone)
    const center = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    clone.position.sub(center)
    const materials: OwnedMaterial[] = []
    const materialCopies = new Map<Material, Material>()
    clone.traverse(object => {
      // Only the owned assembly pivots move, and they update their own matrices.
      object.updateMatrix()
      object.matrixAutoUpdate = false
      if (!(object instanceof Mesh)) return
      const copy = (source: Material) => {
        // Laptop layers keep separate materials for part selection highlights.
        const existing = id === 'project-laptop' ? undefined : materialCopies.get(source)
        if (existing) return existing
        const material = cloneStudioMaterial(source, id)
        materials.push({ material, opacity: source.opacity })
        materialCopies.set(source, material)
        return material
      }
      object.material = Array.isArray(object.material) ? object.material.map(copy) : copy(object.material)
    })
    const scale = entry.scale / Math.max(size.x, size.y, size.z)
    const bounds = new Box3(size.clone().multiplyScalar(-0.5 * scale), size.clone().multiplyScalar(0.5 * scale))
    // Frame the assembled silhouette. A single box includes empty space
    // above the sculpture's feet and behind the laptop's display.
    const parts: Box3[] = []
    clone.updateMatrixWorld(true)
    clone.traverse(node => {
      if (!Number.isInteger(node.userData.assemblyPiece) && !Number.isInteger(node.userData.projectPiece)) return
      const part = new Box3().setFromObject(node)
      if (part.isEmpty()) return
      part.min.multiplyScalar(scale)
      part.max.multiplyScalar(scale)
      parts.push(part)
    })
    const openingBounds = id === 'systems-sculpture' ? openingSilhouetteBounds(clone, scale, bounds) : undefined
    return { clone, materials, scale, bounds, restingBounds: parts.length ? parts : bounds, openingBounds }
  }, [scene, entry.scale, id])
  useEffect(() => () => normalized.materials.forEach(({ material }) => material.dispose()), [normalized])
  return normalized
}

function ObjectRig({ id, index, score, targets, motion, compact, projectAnchor, onLoaded }: { id: ModelId; index: number; score: Score; targets: SurfaceTargets; motion: boolean; compact: boolean; projectAnchor: HTMLElement; onLoaded: (id: ModelId) => void }) {
  const entry = modelRegistry[id]
  const normalized = useModelAsset(id)
  const assembly = useMemo(() => id === 'systems-sculpture' ? bindSculptureAssembly(normalized.clone) : null, [id, normalized])
  const projectAssembly = useMemo(() => bindProjectAssembly(normalized.clone), [normalized])
  const chassis = projectAssembly.parts.find(part => part.index === 2)
  const shadow = useRef<ProductShadowMesh>(null)
  const projectHighlight = useMemo(() => id === 'project-laptop' ? bindProjectHighlight(normalized.clone) : null, [id, normalized])
  const projectPicker = useMemo(() => id === 'project-laptop' ? createProjectPicker(projectAssembly.parts) : null, [id, projectAssembly])
  const annotation = useMemo(() => {
    const panel = projectAnchor.closest('.resume-project')?.querySelector<HTMLElement>('.project-annotations')
    return { panel, leaders: [...(panel?.querySelectorAll<SVGPathElement>('[data-project-leader]') || [])], dots: [...(panel?.querySelectorAll<SVGCircleElement>('[data-project-dot]') || [])], point: new Vector3(), rect: '' }
  }, [projectAnchor])
  const group = useRef<Group>(null)
  const { gl, camera } = useThree()
  useEffect(() => {
    if (!projectPicker) return
    const pick = (event: Event) => {
      const point = (event as CustomEvent<ProjectPickPoint>).detail
      const route = score.content
      const presence = projectPresence(route.from, route.to, route.mix, route.amount)
      if (!point || !score.active || score.exitOpacity < 0.95 || score.projectExplosion < 0.98 || presence < 0.999 || projectAnchor.dataset.sceneReady !== 'true') return
      const index = projectPicker(point, score.viewport, camera)
      gl.domElement.dataset.projectPickResult = index === null ? 'miss' : String(index)
      if (index !== null) projectAnchor.dispatchEvent(new CustomEvent(projectPickSelected, { detail: index, bubbles: true }))
    }
    projectAnchor.addEventListener(projectPickRequest, pick)
    return () => projectAnchor.removeEventListener(projectPickRequest, pick)
  }, [projectPicker, projectAnchor, score, camera, gl])
  useEffect(() => {
    // Dust samples describe the complete sculpture, never its opening pose.
    assembly?.reset()
    projectAssembly.update(0, compact)
    if (group.current) {
      targets.set(index, sampleSurface(group.current, normalized.clone, targets.pointCount))
      if (assembly && normalized.openingBounds) score.openingSculpture = { object: group.current, bounds: normalized.openingBounds, assembly }
    }
    onLoaded(id)
    return () => {
      targets.delete(index)
      if (assembly && score.openingSculpture?.assembly === assembly) delete score.openingSculpture
    }
  }, [id, index, normalized, assembly, projectAssembly, compact, targets, onLoaded, score])
  useFrame((_, delta) => {
    if (!group.current || !score.active) return
    const film = journeyPose(score.progress, index, compact)
    const hero = chapterPose(score.heroScroll, true, compact)
    const t = score.handoff
    let weight = blend(score.weights[index], film.weight, t)
    const opening = motion ? score.opening : 0
    const heroPose = motion ? 1 - openingDock(opening) : 0
    const turn = assemblyTurn(id === 'systems-sculpture' ? opening : 0)
    const movingLaptop = id === 'project-laptop' && (score.projectExplosion > 0 || score.projectMotion.active)
    group.current.userData.frameBounds = opening === 0 && !movingLaptop ? normalized.restingBounds : undefined
    group.current.userData.openingFrameBounds = assembly && opening > 0 ? normalized.restingBounds : undefined
    if (assembly) {
      gl.domElement.dataset.assemblyPieces = String(assembly.count)
      gl.domElement.dataset.assemblyProgress = (1 - opening).toFixed(3)
      gl.domElement.dataset.openingPhase = opening > 0 ? openingPhase(opening) : 'complete'
    }
    const idle = Math.sin(score.elapsed * 0.32) * 0.018 * heroPose
    // Update hidden poses too: the incoming object is already in place when
    // its weight rises. The scroll score alone controls both pose and opacity.
    group.current.position.set(blend(hero.x * heroPose, film.x, t), blend(hero.y * heroPose, film.y, t) + idle, blend(hero.z * heroPose, film.z, t))
    group.current.rotation.set(
      entry.rotation[0] + blend(hero.rx * heroPose + turn.rx, film.rx, t) - score.pointerY * 0.025 * heroPose + score.explorePitch * (1 - t),
      entry.rotation[1] + blend(hero.ry * heroPose + turn.ry + score.turn, film.ry, t) + score.pointerX * 0.045 * heroPose + score.exploreYaw * (1 - t),
      blend(hero.rz * heroPose + turn.rz, film.rz, t),
    )
    group.current.scale.setScalar(blend(motion ? hero.scale : 1, film.scale, t))
    const amount = score.content.amount
    if (amount > 0) {
      const target = contentPose(score.content, index, compact, score.progress)
      const filmWeight = score.content.from === 'film' && id === 'workflow-board' ? target.weight : 0
      const object = group.current
      object.position.set(blend(object.position.x, target.x, amount), blend(object.position.y, target.y + idle * filmWeight, amount), blend(object.position.z, target.z, amount))
      object.rotation.set(blend(object.rotation.x, entry.rotation[0] + target.rx - score.pointerY * 0.025 * filmWeight, amount), blend(object.rotation.y, entry.rotation[1] + target.ry + score.pointerX * 0.045 * filmWeight, amount), blend(object.rotation.z, target.rz, amount))
      object.scale.setScalar(blend(object.scale.x, target.scale, amount))
      weight = blend(weight, target.weight, amount)
    }
    if (id === 'project-laptop') {
      const presence = projectPresence(score.content.from, score.content.to, score.content.mix, score.content.amount)
      projectAssembly.update(presence, compact, score.projectMotion.weights, score.projectMotion.lifts)
      const selected = MathUtils.clamp(Number(projectAnchor.parentElement?.dataset.projectSelected || 0), 0, 2)
      projectHighlight?.update(selected, score.projectExplosion * presence, delta, motion && presence > 0.001)
      const tap = score.projectMotion.impact * presence
      group.current.position.x -= tap * 0.014
      group.current.position.y -= tap * 0.036
      group.current.rotation.z -= tap * 0.004
      gl.domElement.dataset.projectExplosion = score.projectExplosion.toFixed(3)
      gl.domElement.dataset.projectPieces = String(projectAssembly.parts.length)
      gl.domElement.dataset.projectSelected = String(selected)
      gl.domElement.dataset.projectFocus = projectHighlight?.weights.map(value => value.toFixed(3)).join(',') || ''
    }
    group.current.visible = weight > 0.001
    const solid = weight * (1 - score.dissolve) * score.exitOpacity
    if (shadow.current) {
      const contact = id === 'systems-sculpture' ? MathUtils.smoothstep(1 - opening, 0.38, 0.7) : 1
      shadow.current.visible = solid * contact > 0.01
      shadow.current.material.uniforms.uVisibility.value = solid * contact
      if (chassis) {
        shadow.current.position.subVectors(chassis.object.position, chassis.position).multiplyScalar(normalized.scale)
        // The inspection lift raises the tray above its existing contact shadow.
        shadow.current.position.y += normalized.bounds.min.y - 0.025 - chassis.liftY * normalized.scale
      }
    }
    normalized.materials.forEach(({ material, opacity }) => { material.opacity = opacity * solid })
  })
  // Project the physical pivots after the camera and part transforms are final.
  useFrame(({ camera }) => {
    if (id !== 'project-laptop' || !annotation.panel) return
    const showing = score.active && !annotation.panel.hidden && projectPresence(score.content.from, score.content.to, score.content.mix, score.content.amount) > 0.98
    const visibility = showing ? 'visible' : 'hidden'
    if (annotation.panel.style.visibility !== visibility) annotation.panel.style.visibility = visibility
    if (!showing) return
    const { left, top, width, height } = score.viewport
    const rectKey = `${left},${top},${width},${height}`
    if (rectKey !== annotation.rect) {
      Object.assign(annotation.panel.style, { left: '0px', top: '0px', transform: `translate3d(${left}px, ${top}px, 0)`, width: `${width}px`, height: `${height}px` })
      annotation.rect = rectKey
    }
    const showLeaders = annotation.panel.getAttribute('aria-hidden') !== 'true'
    for (const part of projectAssembly.parts) {
      const point = part.object.localToWorld(annotation.point.copy(part.anchor)).project(camera)
      const x = (point.x + 1) * 50, y = (1 - point.y) * 50
      if (showLeaders) {
        const [endX, endY] = projectCallouts[part.index]
        annotation.leaders[part.index]?.setAttribute('d', `M ${x.toFixed(2)} ${y.toFixed(2)} L ${endX + (part.index === 1 ? -7 : 7)} ${endY} L ${endX} ${endY}`)
      }
      annotation.dots[part.index]?.setAttribute('cx', x.toFixed(2)); annotation.dots[part.index]?.setAttribute('cy', y.toFixed(2))
    }
  }, 1.5)
  return <group ref={group} name={id} rotation={entry.rotation}>
    {(id === 'systems-sculpture' || id === 'project-laptop') && <ProductShadow ref={shadow} id={id} bounds={normalized.bounds} />}
    <group scale={normalized.scale}><primitive object={normalized.clone} dispose={null} /></group>
  </group>
}

function ReactCompanion({ score, targets, motion, compact, technology, onLoaded }: { score: Score; targets: SurfaceTargets; motion: boolean; compact: boolean; technology: string; onLoaded: (id: ModelId) => void }) {
  const normalized = useModelAsset('react-js')
  const skillBounds = useMemo(() => skillFrameBounds(normalized.bounds), [normalized])
  const root = useRef<Group>(null)
  const tile = useRef<Group>(null)
  const original = useRef<Group>(null)
  const transition = useRef(createSkillTransition(technology))
  const emblems = useRef(new Set<string>())
  const [displayedTechnology, setDisplayedTechnology] = useState(technology)
  const [visibility] = useState(() => ({ weight: 0 }))
  const wire = useMemo(() => new BufferGeometry().setFromPoints([new Vector3(0.9, 0.65, 0.04), new Vector3(1.23, 0.65, 0.04), new Vector3(1.42, 1.23, 0.04)]), [])
  const connector = useMemo(() => new Line(wire, new LineBasicMaterial({ color: inks.tangerine, toneMapped: false, transparent: true, opacity: 0.4, depthWrite: false })), [wire])
  const { gl, invalidate } = useThree()
  const emblemReady = useCallback((name: string, ready: boolean) => { if (ready) emblems.current.add(name); else emblems.current.delete(name); invalidate() }, [invalidate])
  useEffect(() => { useLoader.preload(SVGLoader, technologyIcon(technology)); invalidate(3) }, [technology, invalidate])
  useEffect(() => {
    if (tile.current) targets.set(3, sampleSurface(tile.current, normalized.clone, targets.pointCount))
    onLoaded('react-js')
    return () => { targets.delete(3); wire.dispose(); connector.material.dispose() }
  }, [onLoaded, wire, connector, normalized, targets])
  useFrame((_, delta) => {
    // Focus can scroll a button a few pixels above the exact dock arrival.
    // Treat that near-complete handoff as the same visible skills stage.
    const settled = score.content.to === 'skills' && (score.content.from === 'skills' || score.content.mix > 0.995) && score.content.amount > 0.995
    const state = transition.current
    if ((state.phase === 'idle' || state.phase === 'in') && technology !== state.displayed && targets.has(4)) targets.set(6, targets.get(4)!)
    const geometryIsReady = state.displayed === 'React.js' || emblems.current.has(state.displayed)
    const preparing = state.phase === 'idle' && technology !== state.displayed && technology !== 'React.js' && !emblems.current.has(technology)
    if (!preparing || !motion || !score.active || !settled) advanceSkillTransition(state, technology, delta, motion && score.active && settled, geometryIsReady)
    if (state.displayed !== displayedTechnology) setDisplayedTechnology(state.displayed)
    score.skillFlux = settled ? skillDissolve(state) : 0
    score.skillMix = state.progress
    score.skillFrom = state.from === 'React.js' ? 3 : 6
    score.skillTo = state.to === 'React.js' ? 3 : 5
    gl.domElement.dataset.skillPhase = preparing ? 'preparing' : state.phase
    gl.domElement.dataset.skillProgress = state.progress.toFixed(3)
    gl.domElement.dataset.skillDissolve = score.skillFlux.toFixed(3)
    gl.domElement.dataset.requestedTechnology = technology
    gl.domElement.dataset.skillAnimation = `${motion}:${score.active}:${settled}`
  }, -2.5)
  useFrame(() => {
    if (!root.current || !tile.current || !score.active) return
    const film = journeyPose(score.progress, 0, compact)
    const hero = chapterPose(score.heroScroll, true, compact)
    let weight = blend(score.weights[0], film.weight, score.handoff)
    const opening = motion ? score.opening : 0
    const heroPose = motion ? 1 - openingDock(opening) : 0
    weight *= openingCompanion(opening)
    const pose = reactCompanionPose(score.progress, compact, opening)
    const idle = Math.sin(score.elapsed * 0.32) * 0.018 * heroPose
    root.current.position.set(blend(hero.x * heroPose, film.x, score.handoff), blend(hero.y * heroPose, film.y, score.handoff) + idle, blend(hero.z * heroPose, film.z, score.handoff))
    root.current.rotation.set(score.explorePitch * (1 - score.handoff), score.exploreYaw * (1 - score.handoff), 0)
    tile.current.position.set(pose.x, pose.y, pose.z)
    tile.current.rotation.set(pose.rx - score.pointerY * 0.025, pose.ry + score.pointerX * 0.045, pose.rz)
    tile.current.scale.setScalar(pose.scale * 1.15 / modelRegistry['react-js'].scale)
    const amount = score.content.amount
    if (amount > 0) {
      const target = contentPose(score.content, 3, compact)
      const object = root.current
      object.position.set(blend(object.position.x + pose.x, target.x, amount), blend(object.position.y + pose.y, target.y, amount), blend(object.position.z + pose.z, target.z, amount))
      tile.current.position.set(0, 0, 0)
      tile.current.rotation.set(blend(tile.current.rotation.x, target.rx, amount), blend(tile.current.rotation.y, target.ry, amount), blend(tile.current.rotation.z, target.rz, amount))
      tile.current.scale.setScalar(blend(tile.current.scale.x, target.scale, amount))
      weight = blend(weight, target.weight, amount)
    }
    root.current.visible = weight > 0.001
    const skillStage = score.content.from === 'skills' || score.content.to === 'skills'
    tile.current.userData.frameBounds = skillStage ? skillBounds : normalized.bounds
    const alternate = skillStage && transition.current.displayed !== 'React.js' ? 1 : 0
    const solid = weight * (1 - score.dissolve) * score.exitOpacity
    visibility.weight = solid * alternate
    const reactWeight = solid * (1 - alternate)
    if (original.current) original.current.visible = reactWeight > 0.001
    normalized.materials.forEach(({ material, opacity }) => { material.opacity = opacity * reactWeight })
    connector.material.opacity = amount > 0 ? 0 : weight * 0.4
    gl.domElement.dataset.companion = 'react-js'
    gl.domElement.dataset.companionWeight = weight.toFixed(3)
    const shownTechnology = skillStage ? transition.current.displayed : 'React.js'
    if (gl.domElement.dataset.technology !== shownTechnology) gl.domElement.dataset.technology = shownTechnology
    gl.domElement.dataset.reactWeight = reactWeight.toFixed(3)
    gl.domElement.dataset.emblemWeight = visibility.weight.toFixed(3)
  }, -0.25)
  return <group ref={root}>
    <group ref={tile}>
      <group ref={original} scale={normalized.scale}><primitive object={normalized.clone} dispose={null} /></group>
      <SkillToken technology={displayedTechnology} requestedTechnology={technology} motion={motion} visibility={visibility} targets={targets} onEmblemReady={emblemReady} />
    </group>
    <primitive object={connector} dispose={null} />
  </group>
}

function Ensemble({ score, model, motion, compact, mobile, warm, identities, technology, environment, projectAnchor, onReady, onError }: { score: Score; model: ModelId; motion: boolean; compact: boolean; mobile: boolean; warm: boolean; identities: { experience: boolean; education: boolean }; technology: string; environment: Texture; projectAnchor: HTMLElement; onReady: (ids: Set<ModelId>) => void; onError: () => void }) {
  const { scene, gl, camera, invalidate } = useThree()
  const [loaded, setLoaded] = useState<Set<ModelId>>(new Set())
  const targets = useMemo<SurfaceTargets>(() => Object.assign(new Map(), { pointCount: mobile ? 900 : 2300 }), [mobile])
  const markLoaded = useCallback((id: ModelId) => setLoaded(previous => new Set(previous).add(id)), [])
  useEffect(() => {
    const automaticWorldUpdates = scene.matrixWorldAutoUpdate
    // The framing pass updates the complete graph before drawing it.
    scene.matrixWorldAutoUpdate = false
    scene.environment = environment; scene.environmentIntensity = studioLighting.environment
    gl.domElement.dataset.assetProfile = 'optimized'
    gl.domElement.dataset.studioFinish = 'original-color-matte'
    return () => { scene.environment = null; scene.matrixWorldAutoUpdate = automaticWorldUpdates }
  }, [scene, environment, mobile, gl])
  useEffect(() => {
    if (!loaded.has(model) || !loaded.has('react-js')) return
    let disposed = false
    // Prepare shader programs before the first visible draw, so the opening
    // does not begin on a synchronous shader-compilation stall.
    gl.domElement.dataset.loadedModels = [...loaded].join(',')
    void gl.compileAsync(scene, camera).then(() => { if (!disposed) { onReady(loaded); invalidate() } }).catch(() => { if (!disposed) onError() })
    return () => { disposed = true }
  }, [loaded, model, gl, scene, camera, invalidate, onReady, onError])
  useFrame(state => {
    if (!score.active) return
    const film = cinematicCamera(score.progress, compact)
    const hero = chapterPose(score.heroScroll, true, compact)
    const t = score.handoff
    const opening = motion ? score.opening : 0
    const shot = openingCamera(opening, compact)
    state.camera.position.set(blend(shot.x, film.x, t), blend(shot.y, film.y, t), blend((motion ? hero.cameraZ : studioCameraZ) + shot.z - studioCameraZ, film.z, t))
    let lookX = blend(shot.lookX, film.lookX, t), lookY = blend(shot.lookY, film.lookY, t)
    const lens = state.camera as import('three').PerspectiveCamera
    let fov = blend(shot.fov, film.fov, t)
    const cameraMix = score.content.amount
    if (cameraMix > 0) {
      const target = contentCamera(score.content, compact, score.progress), q = cameraMix
      const p = state.camera.position
      p.set(blend(p.x, target.x, q), blend(p.y, target.y, q), blend(p.z, target.z, q))
      lookX = blend(lookX, target.lookX, q); lookY = blend(lookY, target.lookY, q)
      fov = blend(fov, target.fov, q)
    }
    state.camera.position.z -= Math.max(0, score.exploreZoom) * (1 - score.handoff) * (1 - score.content.amount)
    state.camera.lookAt(lookX, lookY, 0)
    if (Math.abs(lens.fov - fov) > 0.001) { lens.fov = fov; lens.updateProjectionMatrix() }
    gl.domElement.dataset.camera = state.camera.position.toArray().map(value => value.toFixed(3)).join(',')
  }, -1)
  return <>
    <PerspectiveCamera makeDefault manual position={[0, 0.15, studioCameraZ]} fov={35} near={0.1} far={40} />
    <StudioLights />
    {modelIds.map((id, index) => (warm || id === model || id === 'systems-sculpture') && <Suspense key={id} fallback={null}><ObjectRig id={id} index={index} score={score} targets={targets} motion={motion} compact={compact} projectAnchor={projectAnchor} onLoaded={markLoaded} /></Suspense>)}
    <Suspense fallback={null}><ReactCompanion score={score} targets={targets} motion={motion} compact={compact} technology={technology} onLoaded={markLoaded} /></Suspense>
    {identities.experience && <ExperienceIdentities score={score} targets={targets} motion={motion} compact={compact} />}
    {identities.education && <Suspense fallback={null}><EducationIdentities score={score} targets={targets} motion={motion} compact={compact} /></Suspense>}
    <TravelParticles score={score} targets={targets} motion={motion} />
  </>
}

function Director({ anchors, score, model, turn, reset, motion, reduced, running, ready, mobile, pointer, onError, onRendered, onQualityChange, children }: { anchors: Anchors; score: Score; model: ModelId; turn: number; reset: number; motion: boolean; reduced: boolean; running: boolean; ready: boolean; mobile: boolean; pointer: RefObject<{ x: number; y: number }>; onError: () => void; onRendered: () => void; onQualityChange: (ratio: number) => void; children: (environment: Texture) => React.ReactNode }) {
  const { gl, invalidate } = useThree()
  const [environment, setEnvironment] = useState<Texture | null>(null)
  const dirty = useRef(true)
  const measurements = useRef<{ scroll: number; hero: DOMRect; establishing: DOMRect; journey: DOMRect; frame: DOMRect; section: DOMRect; heroSection: DOMRect; project: DOMRect; experience: DOMRect; skills: DOMRect; education: DOMRect } | null>(null)
  const thresholds = useRef<{ film: number; project: Dock; experience: Dock; skills: Dock; education: Dock } | null>(null)
  const fitScene = useMemo(createSceneFramer, [])
  const silk = useMemo(() => createSilkLayer(mobile), [mobile])
  const silkWindows = useRef({ first: { rect: score.viewport, energy: 0 }, next: { rect: score.viewport, energy: 0 }, accent: 0 })
  const openingGlow = useRef({ energy: silkRest, time: 0 })
  const framedWindow = useRef<ContentRoute['to'] | 'hero' | 'journey'>('film')
  const nodes = useMemo(() => ({ hero: anchors.hero.parentElement?.querySelector<HTMLElement>('.model-explorer'), project: anchors.project.parentElement, companies: [...(anchors.experience.parentElement?.querySelectorAll<HTMLElement>('[data-organization-explorer]') || [])], schools: [...(anchors.education.parentElement?.querySelectorAll<HTMLElement>('[data-school-explorer]') || [])] }), [anchors])
  const diagnostics = useRef({ frames: 0, next: 0, started: 0 })
  const renderBudget = useMemo(() => createRenderBudget(mobile), [mobile])
  const previousScroll = useRef<number | null>(null)
  const lastInput = useRef(0)
  useEffect(() => {
    const generator = new PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = generator.fromScene(room, 0.04)
    setEnvironment(target.texture)
    const canvas = gl.domElement
    canvas.setAttribute('aria-hidden', 'true')
    canvas.dataset.scrollZoom = 'off'
    canvas.dataset.dustPalette = 'black-tangerine-white-lime'
    canvas.dataset.scrollSync = 'page'
    canvas.dataset.pixelRatioCap = mobile ? '1' : '1.2'
    canvas.addEventListener('webglcontextlost', onError)
    // A short render burst lets the resized canvas and the browser's new
    // layout commit before returning to a still frame in demand mode.
    const wake = () => {
      lastInput.current = performance.now()
      canvas.dataset.renderState = 'active'
      // Coalesce high-frequency mouse and wheel input into one pending frame.
      invalidate()
    }
    const wakeFromPointer = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.model-explorer, .company-explorer, .school-explorer, .model-controls, .model-selector, .skill-buttons, .project-part-picker, .project-model-toggle')) wake()
    }
    const remeasure = () => { dirty.current = true; wake() }
    const observer = new ResizeObserver(remeasure)
    for (const anchor of [anchors.hero, anchors.openingStage, anchors.journey, anchors.project, anchors.experience, anchors.skills, anchors.education, anchors.hero.closest('.personal-resume')!]) observer.observe(anchor)
    window.addEventListener('scroll', wake, { passive: true })
    window.addEventListener('resize', remeasure, { passive: true })
    window.addEventListener('model-explore', wake)
    window.addEventListener('pointerdown', wakeFromPointer, { passive: true })
    window.addEventListener('pointermove', wakeFromPointer, { passive: true })
    window.addEventListener('keydown', wake, { passive: true })
    return () => {
      canvas.removeEventListener('webglcontextlost', onError)
      window.removeEventListener('scroll', wake); window.removeEventListener('resize', remeasure)
      window.removeEventListener('model-explore', wake)
      window.removeEventListener('pointerdown', wakeFromPointer); window.removeEventListener('pointermove', wakeFromPointer)
      window.removeEventListener('keydown', wake)
      observer.disconnect()
      target.dispose(); generator.dispose(); room.dispose()
    }
  }, [gl, invalidate, onError, anchors, mobile])
  useEffect(() => {
    if (!reduced) void gl.compileAsync(silk.scene, silk.camera).catch(() => undefined)
  }, [gl, silk, reduced])
  useEffect(() => () => silk.dispose(), [silk])
  useEffect(() => { score.elapsed = 0; invalidate() }, [score, reset, invalidate])
  useEffect(() => {
    lastInput.current = performance.now()
    invalidate(3)
  }, [model, turn, motion, running, ready, invalidate])
  useFrame(({ clock }, rawDelta) => {
    diagnostics.current.started = performance.now()
    const delta = Math.min(rawDelta, 0.05)
    const header = window.innerWidth <= 650 ? 76 : window.innerWidth <= 980 ? 84 : 100
    const height = window.innerHeight
    const scroll = window.scrollY
    const expanded = nodes.project?.dataset.projectExploded === '1'
    const waitingForRelease = expanded && motion && !score.projectMotion.active && score.projectMotion.amount === 0
    const cardInView = !waitingForRelease || (nodes.project && projectCardInView(nodes.project.getBoundingClientRect(), header, height))
    const lastScroll = previousScroll.current
    // Lenis already eases desktop input; use that same page position in 3D.
    const sceneScroll = scroll
    previousScroll.current = scroll
    // Sticky thresholds only change with layout. Idle rotation does not need
    // repeated style/offset walks; scroll only refreshes the screen rectangles.
    if (dirty.current || !thresholds.current) thresholds.current = {
      film: documentTop(anchors.section) + anchors.section.offsetHeight - height - Math.min(180, height * 0.21),
      project: measureDock(anchors.project, header, height), experience: measureDock(anchors.experience, header, height), skills: measureDock(anchors.skills, header, height), education: measureDock(anchors.education, header),
    }
    if (dirty.current || !measurements.current || measurements.current.scroll !== scroll) measurements.current = {
      scroll, hero: anchors.hero.getBoundingClientRect(), establishing: anchors.openingStage.getBoundingClientRect(), journey: anchors.journey.getBoundingClientRect(), frame: anchors.frame.getBoundingClientRect(), section: anchors.section.getBoundingClientRect(), heroSection: anchors.hero.closest('section')!.getBoundingClientRect(), project: anchors.project.getBoundingClientRect(), experience: anchors.experience.getBoundingClientRect(), skills: anchors.skills.getBoundingClientRect(), education: anchors.education.getBoundingClientRect(),
    }
    dirty.current = false
    const { hero, establishing, journey, frame, section, heroSection } = measurements.current
    const opening = Number(anchors.hero.dataset.sceneOpening || 0)
    const openingActive = anchors.hero.dataset.sceneOpening !== undefined
    const finishingOpening = !openingActive && score.opening > 0
    const destination: StageRect = { left: journey.left, top: header + journey.top - frame.top, width: journey.width, height: journey.height }
    const end = section.top + scroll - header
    // On a stacked phone hero, let visitors reach and explore the model
    // before carrying it into the next scene.
    const start = Math.min(end - 1, Math.max(Math.min(end * 0.2, 100), hero.top + scroll - header - 24))
    const transition = stageHandoff({ left: hero.left, top: hero.top + scroll, width: hero.width, height: hero.height }, destination, sceneScroll, start, end)
    const hiddenFilm = journey.width === 0 || journey.height === 0
    const docks: ContentDocks = {
      film: { rect: journey, arrive: 0, leave: thresholds.current.film },
      project: { ...thresholds.current.project, rect: measurements.current.project }, experience: { ...thresholds.current.experience, rect: measurements.current.experience }, skills: { ...thresholds.current.skills, rect: measurements.current.skills }, education: { ...thresholds.current.education, rect: measurements.current.education },
    }
    score.content = reduced || openingActive ? { from: 'film', to: 'film', mix: 0, amount: 0, viewport: journey } : contentRoute(sceneScroll, docks, header, height)
    score.organizationFocus = MathUtils.clamp(Number(anchors.experience.dataset.experienceFocus || 0), 0, 2)
    const organization = organizationChapter(score.organizationFocus)
    const settledExperience = score.content.to === 'experience' && (score.content.from === 'experience' || score.content.mix > 0.995)
    score.organizationFlux = settledExperience ? organization.flux : 0
    score.organizationFrom = 7 + organization.from; score.organizationTo = 7 + organization.to; score.organizationMix = organization.mix
    score.educationFocus = MathUtils.clamp(Number(anchors.education.dataset.educationFocus || 0), 0, 1)
    score.educationDisplayed = Math.round(score.educationFocus)
    const education = educationChapter(score.educationFocus)
    const settledEducation = score.content.from === 'education' && score.content.to === 'education'
    score.educationFlux = settledEducation && motion ? education.flux : 0
    score.educationDissolve = settledEducation && motion ? education.dissolve : 0
    score.educationMix = education.cut
    const inContent = score.content.from !== 'film' || score.content.to !== 'film'
    score.handoff = openingActive || hiddenFilm ? 0 : transition.progress
    const nativeHandoff = mobile && !inContent && score.handoff > 0 && score.handoff < 1
    // On stacked layouts the model changes viewers while faded, keeping it
    // inside the artwork areas above and below the intervening text.
    const carriedRect = nativeHandoff ? (score.handoff < 0.5 ? hero : journey) : transition.rect
    const introRect = openingActive ? openingViewport(hero, establishing, opening) : hiddenFilm ? hero : score.handoff >= 1 ? journey : carriedRect
    const rect = inContent ? score.content.viewport : introRect
    score.educationEntryProgress = settledEducation ? educationEntryProgress(rect, header, height) : 1
    score.opening = opening
    score.heroScroll = openingActive ? 0 : MathUtils.clamp(-heroSection.top / Math.max(1, heroSection.height), 0, 1)
    score.progress = MathUtils.clamp(Number(anchors.journey.dataset.sceneScore || 0), 0, 1)
    const filmWeights = modelIds.map((_, index) => journeyPose(score.progress, index, false).weight)
    const filmFlux = 2 * (1 - filmWeights.reduce((sum, weight) => sum + weight * weight, 0))
    const crossing = score.content.from !== score.content.to
    const dust = crossing ? contentDust(score.content.mix) : null
    score.flux = inContent ? dust?.flux ?? 0 : filmFlux
    score.dockDissolve = dust?.dissolve ?? 0
    score.particleFrom = score.progress < 0.5 ? 0 : 1
    score.particleTo = score.progress < 0.5 ? 1 : 2
    score.particleMix = score.progress < 0.5 ? filmWeights[1] : filmWeights[2]
    if (inContent) {
      const subject = { film: 2, project: 1, experience: 7 + Math.round(score.organizationFocus), skills: anchors.skills.dataset.technology === 'React.js' ? 3 : 4, education: schoolSurfaceIndex + score.educationDisplayed }
      score.particleFrom = subject[score.content.from]; score.particleTo = subject[score.content.to]
      score.particleMix = dust?.cut ?? 0
    }
    const readingVisibility = contentVisibility(score.content, header)
    const limitToScreen = nativeHandoff || ((mobile || inContent) && motion)
    const screenVisibility = limitToScreen ? blend(viewportVisibility(rect, header, height), 1, openingActive ? openingDock(opening) : 0) : 1
    score.exitOpacity = screenVisibility * readingVisibility * (nativeHandoff ? handoffVisibility(score.handoff) : 1)
    const onScreen = score.exitOpacity > 0.001 && rect.top + rect.height > header && rect.top < window.innerHeight
    score.active = running && rect.width > 0 && rect.height > 0 && (openingActive || finishingOpening || onScreen)
    score.viewport = rect
    const light = silkWindows.current
    light.first.rect = rect
    light.first.energy = 0
    light.next.energy = 0
    light.accent = 0
    const glow = openingGlow.current
    if (openingActive) {
      glow.energy = openingWave(opening)
      glow.time = clock.elapsedTime
    }
    const landingLight = landingWave(glow.energy, clock.elapsedTime - glow.time)
    if (motion && running && !reduced) {
      if (openingActive) {
        // Cross into the native hero viewer while the copy fades in. Both
        // windows share the same wave phase, and the model renders on top.
        const handoff = openingSilkHandoff(opening)
        const visibility = blend(silkVisibility(rect, header, height), 1, openingDock(opening))
        light.first.energy = glow.energy * (1 - handoff) * visibility
        light.next.rect = hero
        light.next.energy = glow.energy * handoff * silkVisibility(hero, header, height)
      } else if (crossing) {
        // Release and arrival can share the screen. Keep both folds inside
        // their actual viewers while the model scene changes its scissor.
        const [depart, arrive] = silkCrossfade(score.content.mix)
        light.first.rect = docks[score.content.from].rect
        light.next.rect = docks[score.content.to].rect
        light.first.energy = depart * silkVisibility(light.first.rect, header, height)
        light.next.energy = arrive * silkVisibility(light.next.rect, header, height)
      } else {
        const departure = hiddenFilm ? 0 : MathUtils.smoothstep(sceneScroll, Math.max(0, start - height * 0.24), start)
        const energy = inContent ? silkRest : heroScrollWave(landingLight, departure, score.handoff)
        if (nativeHandoff) {
          const arrive = MathUtils.smoothstep(score.handoff, 0.22, 0.78)
          light.first.rect = hero
          light.next.rect = journey
          light.first.energy = energy * (1 - arrive) * silkVisibility(hero, header, height)
          light.next.energy = energy * arrive * silkVisibility(journey, header, height)
        } else {
          const docked = silkVisibility(rect, header, height) * readingVisibility
          light.first.energy = docked * energy
          light.accent = docked
        }
      }
    }
    const silkOnScreen = Math.max(light.first.energy, light.next.energy) > 0.003
    for (const stage of framedDocks) {
      const anchor = anchors[stage]
      const progress = stage === 'education' && settledEducation ? education.lock : contentLock(score.content, stage)
      const lock = motion && ready && anchor.dataset.sceneReady === 'true' ? progress : 0
      const value = lock.toFixed(3)
      if (anchor.style.getPropertyValue('--dock-lock') !== value) anchor.style.setProperty('--dock-lock', value)
    }
    if (score.active && motion) score.elapsed += delta
    if (silkOnScreen) score.wavePhase = advanceSilkPhase(score.wavePhase, delta, openingActive ? 0 : sceneScroll - (lastScroll ?? sceneScroll))
    const damp = (a: number, b: number) => motion ? MathUtils.damp(a, b, 7, Math.max(delta, 0.001)) : b
    const presence = projectPresence(score.content.from, score.content.to, score.content.mix, score.content.amount)
    // A tap can precede the model download or the card's arrival on screen.
    // Start the release clock when the visitor can see it.
    if (!waitingForRelease || (cardInView && score.active && presence > 0.98 && anchors.project.dataset.sceneReady === 'true')) {
      score.projectMotion.update(expanded, motion && ready && score.active && presence > 0, delta)
    }
    score.projectExplosion = score.projectMotion.amount * presence
    const liftedPart = Number(nodes.project?.dataset.projectLifted ?? -1)
    score.projectMotion.updateLift(liftedPart, motion && ready && score.active && presence > 0, delta)
    nodes.companies.forEach(element => {
      const view = score.organizationExploration[Number(element.dataset.organizationExplorer)]
      view.yaw = damp(view.yaw, Number(element.dataset.yaw || 0))
      view.pitch = damp(view.pitch, Number(element.dataset.pitch || 0))
      view.zoom = damp(view.zoom, Number(element.dataset.zoom || 0))
    })
    nodes.schools.forEach(element => {
      const view = score.educationExploration[Number(element.dataset.schoolExplorer)]
      view.yaw = damp(view.yaw, Number(element.dataset.yaw || 0))
      view.pitch = damp(view.pitch, Number(element.dataset.pitch || 0))
      view.zoom = damp(view.zoom, Number(element.dataset.zoom || 0))
    })
    score.turn = damp(score.turn, turn)
    const exploration = nodes.hero
    score.exploreYaw = damp(score.exploreYaw, Number(exploration?.dataset.yaw || 0))
    score.explorePitch = damp(score.explorePitch, Number(exploration?.dataset.pitch || 0))
    score.exploreZoom = damp(score.exploreZoom, Number(exploration?.dataset.zoom || 0))
    score.pointerX = damp(score.pointerX, motion ? pointer.current.x : 0)
    score.pointerY = damp(score.pointerY, motion ? pointer.current.y : 0)
    score.weights.forEach((weight, index) => { score.weights[index] = damp(weight, modelIds[index] === model ? 1 : 0) })
    const current = score.handoff > 0.5 ? modelIds[score.progress < 0.33 ? 0 : score.progress < 0.68 ? 1 : 2] : model
    anchors.hero.dataset.sceneCurrent = score.handoff < 0.5 ? model : current
    anchors.journey.dataset.sceneCurrent = current
    anchors.journey.dataset.sceneProgress = score.progress.toFixed(3)
    gl.domElement.dataset.handoff = score.handoff.toFixed(3)
    gl.domElement.dataset.stage = inContent ? score.content.from === score.content.to ? score.content.to : `${score.content.from}-to-${score.content.to}` : score.handoff > 0.5 ? 'journey' : 'hero'
    gl.domElement.dataset.routeMix = score.content.mix.toFixed(3)
    gl.domElement.dataset.particles = score.flux.toFixed(3)
    gl.domElement.dataset.exitOpacity = score.exitOpacity.toFixed(3)
    gl.domElement.dataset.exploration = [score.exploreYaw, score.explorePitch, score.exploreZoom].map(n => n.toFixed(3)).join(',')
    gl.domElement.dataset.viewport = [rect.left, rect.top, rect.width, rect.height].map(n => n.toFixed(1)).join(',')
    diagnostics.current.frames++
    const canAnimate = ready && motion && running && (score.active || silkOnScreen)
    const landing = !inContent && score.handoff < 1 && landingLight > silkRest + 0.001
    const changing = openingActive || landing || score.skillMix < 0.999 || score.projectMotion.active || score.projectMotion.lifting
    const settling = performance.now() - lastInput.current < 1000
    const state = canAnimate && (changing || settling) ? 'active' : 'idle'
    if (gl.domElement.dataset.renderState !== state) gl.domElement.dataset.renderState = state
    if (state === 'active') invalidate()
    else renderBudget.reset()
  }, -3)
  useFrame(({ camera, scene, size, clock }, delta) => {
    gl.setScissorTest(false)
    gl.setViewport(0, 0, size.width, size.height)
    gl.setClearColor(0x000000, 0); gl.clear(true, true, true)
    if (!ready) return
    const { first, next, accent } = silkWindows.current
    const wake = Math.max(score.flux, score.skillFlux, score.organizationFlux, score.educationFlux)
    const schoolArrival = score.content.to === 'education'
      ? Math.max(silkArrival(score.educationEntryProgress), silkArrival(score.educationFocus))
      : 0
    first.energy += Math.max(0.52 * wake, 0.65 * schoolArrival) * accent
    const intensity = Math.max(first.energy, next.energy)
    const canvas = gl.domElement
    canvas.dataset.waveStrength = intensity.toFixed(3)
    canvas.dataset.waveNext = next.energy.toFixed(3)
    canvas.dataset.wavePhase = score.wavePhase.toFixed(2)
    if (!score.active && intensity <= 0.003) return
    const autoClear = gl.autoClear
    gl.autoClear = false
    try {
      const enteringSchool = score.content.to === 'education' && score.educationEntryProgress < 1 && score.educationFlux < 0.001
      silk.draw(gl, size, score.wavePhase, enteringSchool ? score.educationEntryProgress : score.inkPassage, first, next)
      if (!score.active) return
      const rect = score.viewport
      const lens = camera as import('three').PerspectiveCamera
      const contentWindow = score.content.mix < 0.5 ? score.content.from : score.content.to
      const shot = measurements.current
      if (contentWindow === 'film' && shot && shot.hero.width > 0 && shot.hero.height > 0) {
        const { hero, journey } = shot
        // Both ends of the hero-to-story handoff share a single projection.
        // Enlarging the scissor reveals more paper around the traveling model.
        frameStudioCamera(lens, rect, {
          width: journey.width > 0 ? Math.min(hero.width, journey.width) : hero.width,
          height: journey.height > 0 ? Math.min(hero.height, journey.height) : hero.height,
        })
      } else {
        if (lens.view?.enabled) lens.clearViewOffset()
        const aspect = rect.width / rect.height
        if (Math.abs(lens.aspect - aspect) > 0.0001) { lens.aspect = aspect; lens.updateProjectionMatrix() }
      }
      const sceneWindow = mobile && contentWindow === 'film' ? (score.handoff < 0.5 ? 'hero' : 'journey') : contentWindow
      // The new viewer starts at its own framing while the old one is faded.
      const productShot = contentWindow === 'film' || contentWindow === 'project'
      const userZoom = Math.max(0, score.exploreZoom) * (1 - score.handoff) * (1 - score.content.amount)
      const distance = productShot ? productShotDistance(lens, lens.aspect) - userZoom : 0
      const retreat = fitScene(scene, lens, lens.aspect, delta, framedWindow.current !== sceneWindow, distance)
      framedWindow.current = sceneWindow
      canvas.dataset.cameraFinal = lens.position.toArray().map(value => value.toFixed(3)).join(',')
      const zoomOut = Math.min(0, score.exploreZoom) * (1 - score.handoff) * (1 - score.content.amount)
      if (zoomOut < 0) { lens.position.z -= zoomOut; lens.updateMatrixWorld() }
      const sculpture = score.openingSculpture
      if (sculpture) {
        if (score.opening > 0 && shot) {
          frameOpeningSculpture(lens, rect, shot.establishing, sculpture.object, sculpture.bounds, score.opening)
          sculpture.assembly.update(score.opening, lens)
        } else {
          sculpture.assembly.reset()
        }
      }
      const left = rect.left - size.left
      const bottom = size.height - (rect.top - size.top + rect.height)
      gl.setViewport(left, bottom, rect.width, rect.height)
      gl.setScissor(left, bottom, rect.width, rect.height)
      gl.setScissorTest(true)
      gl.render(scene, camera)
      onRendered()
      if (motion && canvas.dataset.renderState === 'active') {
        const ratio = gl.getPixelRatio()
        const sample = renderBudget.sample(delta, ratio)
        if (sample) {
          canvas.dataset.frameMs = sample.frameMs.toFixed(1)
          if (sample.pixelRatio < ratio - 0.001) onQualityChange(sample.pixelRatio)
        }
      }
      if (clock.elapsedTime > diagnostics.current.next) {
        diagnostics.current.next = clock.elapsedTime + 0.25
        canvas.dataset.frame = String(diagnostics.current.frames)
        canvas.dataset.cameraFit = retreat.toFixed(3)
        canvas.dataset.triangles = String(gl.info.render.triangles)
        canvas.dataset.textures = String(gl.info.memory.textures)
        canvas.dataset.drawCalls = String(gl.info.render.calls)
        canvas.dataset.renderMs = (performance.now() - diagnostics.current.started).toFixed(1)
        canvas.dataset.pixelRatio = gl.getPixelRatio().toFixed(2)
      }
    } finally {
      gl.setScissorTest(false)
      gl.autoClear = autoClear
    }
  }, 1)
  return environment ? children(environment) : null
}

export default function CinematicCanvas({ root, model, turn, reset, motion, running, mobile, onError }: { root: RefObject<HTMLDivElement | null>; model: ModelId; turn: number; reset: number; motion: boolean; running: boolean; mobile: boolean; onError: () => void }) {
  const [anchors, setAnchors] = useState<Anchors | null>(null)
  const [ready, setReady] = useState(false)
  const [technology, setTechnology] = useState('React.js')
  const loadedModels = useRef<Set<ModelId>>(new Set())
  const sceneWindows = useRef<HTMLElement[]>([])
  const [warm, setWarm] = useState(() => !!window.location.hash && !['#', '#main'].includes(window.location.hash))
  const [identities, setIdentities] = useState({ experience: false, education: false })
  const [pixelRatio, setPixelRatio] = useState(() => Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.2))
  const pointer = useRef({ x: 0, y: 0 })
  const compact = useMediaQuery('(max-width: 650px)')
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [score] = useState<Score>(() => ({ progress: 0, handoff: 0, heroScroll: 0, opening: 0, projectMotion: createProjectMotion(), projectExplosion: 0, elapsed: 0, wavePhase: 0, inkPassage: 0, active: false, turn: 0, pointerX: 0, pointerY: 0, weights: modelIds.map(id => id === model ? 1 : 0), viewport: { left: 0, top: 0, width: 1, height: 1 }, content: { from: 'film', to: 'film', amount: 0, mix: 0, viewport: { left: 0, top: 0, width: 1, height: 1 } }, flux: 0, dockDissolve: 0, dissolve: 0, particleFrom: 0, particleTo: 1, particleMix: 0, skillFlux: 0, skillMix: 1, skillFrom: 3, skillTo: 3, organizationFocus: 0, organizationFlux: 0, organizationDissolve: 0, organizationFrom: 7, organizationTo: 8, organizationMix: 0, organizationExploration: Array.from({ length: 3 }, () => ({ yaw: 0, pitch: 0, zoom: 0 })), educationReady: false, educationFocus: 0, educationFlux: 0, educationDissolve: 0, educationMix: 1, educationEntryProgress: 1, educationDisplayed: 0, educationExploration: Array.from({ length: 2 }, () => ({ yaw: 0, pitch: 0, zoom: 0 })), exitOpacity: 1, exploreYaw: 0, explorePitch: 0, exploreZoom: 0 }))
  useEffect(() => {
    if (!root.current) return
    const collect = () => {
      const hero = root.current?.querySelector<HTMLElement>('[data-scene="intro"]')
      const openingStage = root.current?.querySelector<HTMLElement>('[data-opening-stage]')
      const journey = root.current?.querySelector<HTMLElement>('[data-scene="journey"]')
      const frame = journey?.closest<HTMLElement>('.journey-frame')
      const section = journey?.closest('section')
      const project = root.current?.querySelector<HTMLElement>('[data-scene="project"]')
      const experience = root.current?.querySelector<HTMLElement>('[data-scene="experience"]')
      const skills = root.current?.querySelector<HTMLElement>('[data-scene="skills"]')
      const education = root.current?.querySelector<HTMLElement>('[data-scene="education"]')
      sceneWindows.current = [hero, journey, project, experience, skills, education].filter((element): element is HTMLElement => !!element)
      if (skills?.dataset.technology) setTechnology(skills.dataset.technology)
      if (hero && openingStage && journey && frame && section && project && experience && skills && education) setAnchors(previous => previous?.hero === hero && previous?.openingStage === openingStage && previous?.journey === journey && previous?.project === project && previous?.experience === experience && previous?.skills === skills && previous?.education === education ? previous : { hero, openingStage, journey, frame, section, project, experience, skills, education })
    }
    collect()
    const observer = new MutationObserver(collect)
    observer.observe(root.current, { subtree: true, attributes: true, attributeFilter: ['data-technology'] })
    const move = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.model-explorer, .company-explorer, .school-explorer')) return
      pointer.current.x = event.clientX / window.innerWidth * 2 - 1
      pointer.current.y = -(event.clientY / window.innerHeight * 2 - 1)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => { observer.disconnect(); window.removeEventListener('pointermove', move) }
  }, [root])
  const loaded = useCallback((ids: Set<ModelId>) => {
    loadedModels.current = ids
    setReady(true)
  }, [])
  const rendered = useCallback(() => {
    sceneWindows.current.forEach(element => {
      const still = reduced && ['project', 'experience', 'skills', 'education'].includes(element.dataset.scene || '')
      const available = element.dataset.scene === 'education' ? score.educationReady : element.dataset.scene === 'experience' ? warm && ready : loadedModels.current.has(element.dataset.sceneModel as ModelId)
      if (!still && available) {
        if (element.dataset.sceneReady !== 'true') element.dataset.sceneReady = 'true'
      } else if (element.dataset.sceneReady) delete element.dataset.sceneReady
    })
  }, [reduced, warm, ready, score])
  useEffect(() => {
    // Reduced motion uses the section posters even when its hero-only WebGL
    // viewport is off screen and therefore cannot reach the render callback.
    if (reduced) root.current?.querySelectorAll<HTMLElement>('[data-scene="project"], [data-scene="experience"], [data-scene="skills"], [data-scene="education"]').forEach(element => { delete element.dataset.sceneReady })
  }, [root, reduced])
  useEffect(() => {
    if (!anchors || warm || reduced) return
    let approaching = false
    // Keep hidden chapter decoding and shader compilation out of the opening.
    // A skipped or completed take releases any already-nearby destinations.
    const warmNearby = () => {
      if (!approaching || root.current?.classList.contains('intro-opening')) return
      setWarm(true); observer.disconnect(); openingObserver.disconnect()
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { approaching = true; warmNearby() }
    }, { rootMargin: '25% 0px' })
    const openingObserver = new MutationObserver(warmNearby)
    if (root.current) openingObserver.observe(root.current, { attributes: true, attributeFilter: ['class'] })
    for (const stage of [anchors.section, anchors.project, anchors.experience, anchors.skills, anchors.education]) observer.observe(stage)
    return () => { observer.disconnect(); openingObserver.disconnect() }
  }, [anchors, warm, reduced, root])
  useEffect(() => () => { root.current?.querySelectorAll<HTMLElement>('[data-scene-ready]').forEach(element => { delete element.dataset.sceneReady }) }, [root])
  useEffect(() => {
    if (!anchors || reduced) return
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const stage = (entry.target as HTMLElement).dataset.scene as 'experience' | 'education'
        setIdentities(previous => previous[stage] ? previous : { ...previous, [stage]: true })
        observer.unobserve(entry.target)
      }
    }, { rootMargin: '700px 0px' })
    observer.observe(anchors.experience)
    observer.observe(anchors.education)
    return () => observer.disconnect()
  }, [anchors, reduced])
  return <>
    <Canvas className="cinematic-renderer" dpr={pixelRatio} resize={canvasResize} frameloop="demand" gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping }}>
      {anchors && <Director anchors={anchors} score={score} model={model} turn={turn} reset={reset} motion={motion} reduced={reduced} running={running} ready={ready} mobile={mobile} pointer={pointer} onError={onError} onRendered={rendered} onQualityChange={setPixelRatio}>{environment =>
          <Ensemble score={score} model={model} motion={motion} compact={compact} mobile={mobile} warm={warm && ready && !reduced} identities={identities} technology={technology} environment={environment} projectAnchor={anchors.project} onReady={loaded} onError={onError} />
      }</Director>}
    </Canvas>
  </>
}

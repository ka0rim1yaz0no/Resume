import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Group } from 'three'
import { FeaturedProject } from '../resume/FeaturedProject'
import { project } from '../data/profile'
import { projectLayers } from '../data/projectLayers'
import mobileModels from '../data/mobileModels.json'
import { bindProjectAssembly, createProjectMotion, projectPartPose, projectPresence } from '../three/projectAssembly'
import { projectPickSelected } from '../three/projectInteraction'

vi.mock('../hooks/useMotion', () => ({ scrollToChapter: vi.fn() }))

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Explorable project layers', () => {
  it('keeps one operable set of labels inside the mobile viewer while the 3D asset loads', () => {
    const media = window.matchMedia('all')
    vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ ...media, media: query, matches: query === '(max-width: 980px)' }))
    render(<FeaturedProject openDetails={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Separate laptop/ }))
    const controls = screen.getByRole('group', { name: 'Project architecture layers' })
    const viewer = controls.closest('[data-project-exploded="1"]')
    expect(viewer).not.toHaveAttribute('data-project-lifted')
    const buttons = within(controls).getAllByRole('button')
    expect(buttons).toHaveLength(projectLayers.length)
    projectLayers.forEach((layer, index) => expect(buttons[index]).toHaveAccessibleName(layer.label))
    fireEvent.click(buttons[0])
    expect(viewer).toHaveAttribute('data-project-lifted', '0')
    const db = within(controls).getByRole('button', { name: 'Database' })
    fireEvent.click(db)
    expect(viewer).toHaveAttribute('data-project-lifted', '2')
    expect(screen.getByRole('region', { name: 'Database' })).toHaveTextContent('PostgreSQL')
    fireEvent.keyDown(db, { key: 'Escape' })
    expect(controls).not.toBeInTheDocument()
    expect(viewer).not.toHaveAttribute('data-project-lifted')
  })

  it('uses one layered image for the static viewer and recovers the exploded still if it fails', () => {
    const { container } = render(<FeaturedProject openDetails={vi.fn()} staticViewer />)
    fireEvent.click(screen.getByRole('button', { name: /Separate laptop/ }))
    const layers = container.querySelectorAll<HTMLImageElement>('.project-poster-frame img')
    expect(layers).toHaveLength(3)
    expect(new Set([...layers].map(image => image.src)).size).toBe(1)
    fireEvent.load(layers[0])
    expect(container.querySelector('.project-poster-layers')).toHaveAttribute('data-ready', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Backend' }))
    expect(container.querySelector('.resume-project-art')).toHaveAttribute('data-project-lifted', '1')
    fireEvent.click(screen.getByRole('button', { name: /Reassemble project/ }))
    fireEvent.click(screen.getByRole('button', { name: /Separate laptop/ }))
    fireEvent.error(container.querySelector('.project-poster-frame img')!)
    expect(container.querySelector('.project-scene > img')).toHaveAttribute('src', '/posters/project-laptop-open.webp')
    expect(screen.getByRole('region', { name: 'Backend' })).toBeInTheDocument()
  })

  it('synchronizes mesh selections with the buttons and explanations only while open', () => {
    const { container } = render(<FeaturedProject openDetails={vi.fn()} />)
    const scene = container.querySelector('[data-scene="project"]')!
    fireEvent.click(screen.getByRole('button', { name: /Separate laptop/ }))
    for (const index of [2, 0, 1]) {
      fireEvent(scene, new CustomEvent(projectPickSelected, { detail: index, bubbles: true }))
      expect(screen.getByRole('button', { name: projectLayers[index].label })).toHaveAttribute('aria-pressed', 'true')
      expect(within(screen.getByRole('region', { name: projectLayers[index].label })).getByRole('heading', { name: projectLayers[index].title })).toBeInTheDocument()
      expect(container.querySelector('[data-project-selected]')).toHaveAttribute('data-project-selected', String(index))
      expect(container.querySelector('[data-project-lifted]')).toHaveAttribute('data-project-lifted', String(index))
    }
    fireEvent(scene, new CustomEvent(projectPickSelected, { detail: 9, bubbles: true }))
    expect(container.querySelector('[data-project-selected]')).toHaveAttribute('data-project-selected', '1')
    fireEvent.click(screen.getByRole('button', { name: /Reassemble project/ }))
    fireEvent(scene, new CustomEvent(projectPickSelected, { detail: 2, bubbles: true }))
    expect(container.querySelector('[data-project-selected]')).toHaveAttribute('data-project-selected', '1')
  })
  it('separates the laptop on click, explains each confirmed layer and retains the full case study', () => {
    const openDetails = vi.fn()
    const { container } = render(<FeaturedProject openDetails={openDetails} />)
    const toggle = screen.getByRole('button', { name: 'Separate laptop to explore how the project was built' })
    fireEvent.click(toggle)
    expect(container.querySelector('[data-project-exploded]')).toHaveAttribute('data-project-exploded', '1')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(openDetails).not.toHaveBeenCalled()
    for (const layer of projectLayers) {
      fireEvent.click(screen.getByRole('button', { name: layer.label }))
      const panel = screen.getByRole('region', { name: layer.label })
      expect(container.querySelector('[data-project-selected]')).toHaveAttribute('data-project-selected', String(projectLayers.indexOf(layer)))
      expect(within(panel).getByRole('heading', { name: layer.title })).toBeInTheDocument()
      for (const other of projectLayers.filter(value => value !== layer)) expect(within(panel).queryByRole('heading', { name: other.title })).not.toBeInTheDocument()
      expect(panel).toHaveTextContent(layer.title)
      expect(panel).toHaveTextContent(layer.description)
      layer.stack.forEach(technology => { expect(project.technology).toContain(technology); expect(panel).toHaveTextContent(technology) })
    }
    fireEvent.click(screen.getByRole('button', { name: 'Explore my contribution' }))
    expect(openDetails).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Reassemble project laptop' }))
    expect(screen.queryByRole('region', { name: /^(API layer|Backend|Database)$/ })).not.toBeInTheDocument()
    expect(container.querySelector('[data-project-exploded]')).toHaveAttribute('data-project-exploded', '0')
  })

  it('supports keyboard layer selection and Escape returns focus to the laptop', () => {
    render(<FeaturedProject openDetails={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Separate laptop/ }))
    const tab = screen.getByRole('button', { name: 'API layer' })
    fireEvent.keyDown(tab, { key: 'ArrowRight' })
    expect(screen.getByRole('button', { name: 'Backend' })).toHaveFocus()
    expect(document.querySelector('[data-project-lifted]')).toHaveAttribute('data-project-lifted', '1')
    expect(screen.getByRole('region', { name: 'Backend' })).toHaveTextContent('Node.js')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Backend' }), { key: 'End' })
    expect(screen.getByRole('region', { name: 'Database' })).toHaveTextContent('PostgreSQL')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Database' }), { key: 'Escape' })
    const toggle = screen.getByRole('button', { name: /Separate laptop/ })
    expect(toggle).toHaveFocus()
    fireEvent.click(toggle)
    fireEvent.keyDown(toggle, { key: 'Escape' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
  })

  it('preserves normal laptop poses outside the featured project and restores every pivot exactly', () => {
    expect(projectPresence('project', 'project', 0, 1)).toBe(1)
    expect(projectPresence('project', 'experience', 0.06, 1)).toBe(1)
    expect(projectPresence('project', 'experience', 0.5, 1)).toBe(0)
    expect(projectPresence('project', 'experience', 1, 1)).toBe(0)
    expect(projectPresence('film', 'film', 0, 0)).toBe(0)
    const root = new Group()
    for (let i = 0; i < 3; i++) { const part = new Group(); part.userData.projectPiece = i; part.position.set(i, i + 0.5, 0); part.rotation.set(i === 0 ? -0.2 : 0, 0, 0); part.userData.projectAnchor = [0, 1, 0]; root.add(part) }
    const before = root.children.map(part => part.position.clone()), rig = bindProjectAssembly(root)
    for (const progress of [1, 0.4, 0.8, 0]) rig.update(progress, false)
    root.children.forEach((part, i) => { expect(part.position.equals(before[i])).toBe(true); expect(part.rotation.toArray()).toEqual([i === 0 ? -0.2 : 0, 0, 0, 'XYZ']); expect(rig.parts[i].anchor.toArray()).toEqual([0, 1, 0]) })
    for (let i = 0; i < 3; i++) {
      expect(projectPartPose(i, -1, false)).toEqual(projectPartPose(i, 0, false))
      expect(Object.values(projectPartPose(i, 1, false)).every(Number.isFinite)).toBe(true)
    }
  })

  it('ships complete physical components with hinge origins and no clipping caps on both profiles', () => {
    for (const file of ['public/models/project-laptop.glb', `public/models/mobile/${mobileModels['project-laptop']}`]) {
      const glb = readFileSync(file), json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
      const pieces = json.nodes.filter((node: { extras?: { projectPiece?: number } }) => node.extras?.projectPiece !== undefined)
      expect(json.scenes[0].extras.physicalAssembly).toBe(true)
      expect(pieces.every((node: { mesh?: number; children?: number[]; extras: { projectAnchor?: number[]; physicalComponent?: string } }) => node.mesh === undefined && node.children?.length === 1 && node.extras.projectAnchor?.length === 3 && !!node.extras.physicalComponent)).toBe(true)
      expect(pieces[0].rotation[0]).not.toBe(0)
      expect(json.materials.some((material: { name: string }) => /Cut/.test(material.name))).toBe(false)
      expect(glb.byteLength).toBeLessThan(file.includes('/mobile/') ? 220000 : 450000)
      expect(pieces.map((node: { extras: { projectPiece: number } }) => node.extras.projectPiece).sort()).toEqual([0, 1, 2])
    }
  })
})

describe('Magnetic laptop assembly', () => {
  it('glides between the physical parts and restores every pivot when the laptop closes', () => {
    const root = new Group()
    for (let i = 0; i < 3; i++) {
      const part = new Group()
      part.userData.projectPiece = i
      part.position.set(i, i + 1, -i)
      root.add(part)
    }
    const rig = bindProjectAssembly(root), motion = createProjectMotion()
    motion.update(true, false, 0)
    const draw = (selected: number, delta = 1 / 60, animate = true) => {
      motion.updateLift(selected, animate, delta)
      rig.update(1, true, motion.weights, motion.lifts)
    }
    draw(-1)
    const neutral = root.children.map(part => part.position.clone())
    for (const selected of [0, 1, 2]) {
      const before = root.children.map(part => part.position.y)
      draw(selected, 8)
      expect(root.children.map(part => part.position.y)).toEqual(before)
      for (let f = 0; f < 6; f++) draw(selected)
      expect(motion.lifts[selected]).toBeGreaterThan(0)
      expect(motion.lifts[selected]).toBeLessThan(1)
      if (selected > 0) expect(motion.lifts[selected - 1]).toBeGreaterThan(0)
      for (let f = 0; f < 60; f++) draw(selected)
      expect(motion.lifting).toBe(false)
      root.children.forEach((part, i) => {
        if (i === selected) {
          expect(part.position.y - neutral[i].y).toBeCloseTo(rig.parts[i].liftY)
          expect(rig.parts[i].liftY).toBeGreaterThan(0.1)
          expect([part.position.x, part.position.z]).toEqual([neutral[i].x, neutral[i].z])
        } else expect(part.position).toEqual(neutral[i])
      })
    }
    draw(0); draw(0, 0.04)
    const interrupted = [...motion.lifts]
    draw(1)
    expect(motion.lifts).toEqual(interrupted)
    draw(1, 0, false)
    expect(motion.lifts).toEqual([0, 1, 0])
    motion.update(false, false, 0)
    rig.update(1, true, motion.weights, motion.lifts)
    expect(rig.parts.every(part => part.liftY === 0 && part.object.position.equals(part.position))).toBe(true)
  })

  it('releases each joint in reverse docking order and glides to the exact exploded pose', () => {
    const motion = createProjectMotion()
    motion.update(true, true, 12)
    expect(motion.weights).toEqual([0, 0, 0])
    const releases: number[] = []
    let recoil = 0, counterRecoil = 0
    for (let frame = 1; frame <= 52; frame++) {
      const before = [...motion.weights]
      motion.update(true, true, 1 / 60)
      motion.weights.forEach((weight, i) => {
        expect(weight).toBeGreaterThanOrEqual(before[i] - 1e-10)
        expect(weight).toBeLessThanOrEqual(1 + 1e-10)
        if (weight > 0.005 && !releases.includes(i)) releases.push(i)
      })
      recoil = Math.min(recoil, motion.impact)
      counterRecoil = Math.max(counterRecoil, motion.impact)
      if (frame === 5) {
        expect(motion.weights[0]).toBeGreaterThan(0)
        expect(motion.weights[0]).toBeLessThan(0.04)
        expect(motion.weights.slice(1)).toEqual([0, 0])
      }
    }
    expect(releases).toEqual([0, 1, 2])
    expect(recoil).toBeLessThan(-0.25)
    expect(counterRecoil).toBeGreaterThan(0.05)
    expect(motion).toMatchObject({ weights: [1, 1, 1], amount: 1, impact: 0, active: false })
  })

  const closeAt = (elapsed: number) => {
    const motion = createProjectMotion()
    motion.update(true, false, 0)
    motion.update(false, true, 8)
    motion.update(false, true, elapsed)
    return motion
  }

  it('seats the chassis, deck, and display in order with a damped contact at each joint', () => {
    for (const [index, contact] of [[2, 0.44], [1, 0.53], [0, 0.62]]) {
      expect(closeAt(contact - 0.14).weights[index]).toBeGreaterThan(0.09)
      expect(closeAt(contact).weights[index]).toBeCloseTo(0, 8)
      const first = closeAt(contact + 0.03).weights[index], second = closeAt(contact + 0.09).weights[index]
      expect(first).toBeLessThan(0)
      expect(second).toBeGreaterThan(0)
      expect(second).toBeLessThan(-first)
      expect(closeAt(contact + 0.201).weights[index]).toBe(0)
    }
    expect(closeAt(0.54).impact).toBe(0)
    expect(closeAt(0.65).impact).toBeGreaterThan(0.5)
    expect(closeAt(0.71).impact).toBeLessThan(0)
    expect(closeAt(0.83)).toMatchObject({ weights: [0, 0, 0], amount: 0, impact: 0, active: false })
  })

  it('reverses from the rendered pose, handles idle frames, and respects an immediate close', () => {
    for (const time of [0.18, 0.46, 0.65]) {
      const motion = closeAt(time)
      const snapshot = () => [...motion.weights, motion.amount, motion.impact]
      const closing = snapshot()
      motion.update(true, true, 3)
      expect(snapshot()).toEqual(closing)
      motion.update(true, true, 0.075)
      const reopening = snapshot()
      motion.update(false, true, 2)
      expect(snapshot()).toEqual(reopening)
      motion.update(false, false, 0)
      expect(motion).toMatchObject({ weights: [0, 0, 0], amount: 0, impact: 0, active: false })
      motion.update(true, true, 2)
      expect(motion.weights).toEqual([0, 0, 0])
      motion.update(true, true, 2)
      expect(motion).toMatchObject({ weights: [1, 1, 1], amount: 1, impact: 0, active: false })
    }
  })
})

import { useCallback, useEffect, useRef, useState } from 'react'
import { project } from '../data/profile'
import { projectLayers } from '../data/projectLayers'
import { Icon } from '../components/Icon'
import { SceneWindow } from '../components/SceneWindow'
import { scrollToChapter } from '../hooks/useMotion'
import { useMediaQuery } from '../hooks/usePreferences'
import { createProjectTap, projectCardInView, projectPickRequest, projectPickSelected } from '../three/projectInteraction'

export function FeaturedProject({ openDetails, staticViewer = false }: { openDetails: () => void; staticViewer?: boolean }) {
  const root = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [selected, setSelected] = useState(0)
  const [inspecting, setInspecting] = useState(false)
  const dockedControls = useMediaQuery('(max-width: 980px)')
  const [tap] = useState(createProjectTap)
  const selectLayer = useCallback((index: number) => {
    setSelected(index)
    setInspecting(true)
  }, [])
  useEffect(() => {
    const element = root.current
    if (!expanded || !element) return
    const selectPart = (event: Event) => {
      const index = (event as CustomEvent<number>).detail
      if (Number.isInteger(index) && index >= 0 && index < projectLayers.length) selectLayer(index)
    }
    element.addEventListener(projectPickSelected, selectPart)
    return () => { element.removeEventListener(projectPickSelected, selectPart); tap.cancel() }
  }, [expanded, selectLayer, tap])
  useEffect(() => { window.dispatchEvent(new Event('model-explore')) }, [expanded, selected, inspecting])
  const close = () => {
    setExpanded(false)
    setInspecting(false)
    toggle.current?.focus({ preventScroll: true })
  }
  const toggleModel = () => {
    if (expanded) { close(); return }
    setExpanded(true)
    if (!toggle.current) return
    const card = toggle.current.parentElement!, header = innerWidth <= 650 ? 76 : innerWidth <= 980 ? 84 : 100
    const paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!root.current?.closest('.motion-paused')
    const rect = card.getBoundingClientRect()
    const scene = card.querySelector<HTMLElement>('[data-scene="project"]')
    if (projectCardInView(rect, header, innerHeight) && (staticViewer || paused || Number(scene?.style.getPropertyValue('--dock-lock')) > 0.98)) return
    scrollToChapter(Math.max(0, scrollY + rect.top - header - 20), paused)
  }
  const layerControls = (
    <div className="project-layer-controls" role="group" aria-label="Project architecture layers" onKeyDown={event => {
      const count = projectLayers.length
      let next: number
      switch (event.key) {
        case 'Home': next = 0; break
        case 'End': next = count - 1; break
        case 'ArrowRight': case 'ArrowDown': next = (selected + 1) % count; break
        case 'ArrowLeft': case 'ArrowUp': next = (selected + count - 1) % count; break
        default: return
      }
      event.preventDefault()
      selectLayer(next)
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-project-select]')[next]?.focus({ preventScroll: true })
    }}>
      {projectLayers.map((part, index) => (
        <button key={part.label} id={`project-part-${index}`} className={`project-part project-part-${index}`}
          data-project-select={index} aria-pressed={selected === index} aria-controls="project-layer-details"
          tabIndex={selected === index ? 0 : -1} onClick={() => selectLayer(index)}>
          <span aria-hidden="true">{index + 1}</span>{part.label}
        </button>
      ))}
    </div>
  )
  return <section ref={root} id="project" className="section work-section" aria-labelledby="project-title"><div className="container">
    <div className="section-heading" data-reveal><div><p className="section-label">Featured project</p><h2 id="project-title">Inside the Sta. Lucia LMS.</h2></div><p className="section-intro">Explore the API, backend, and database behind a learning platform for course materials, assignments, and grades.</p></div>
    <article className="resume-project" onKeyDown={event => {
      if (expanded && event.key === 'Escape') {
        event.preventDefault()
        close()
      }
    }}>
      <div className="resume-project-art architecture-project content-stage" data-project-exploded={expanded ? '1' : '0'}
        data-project-selected={selected} data-project-lifted={inspecting ? selected : undefined}>
        <span className="work-label">{project.label} · 2025</span>
        <SceneWindow id="project-laptop" chapter="project" expanded={expanded && staticViewer} className="section-scene project-scene" />
        {expanded && <div className="project-part-picker" aria-hidden="true"
          onPointerDown={event => tap.begin(event, window.scrollY)} onPointerMove={event => tap.move(event)}
          onPointerUp={event => {
            const point = tap.end(event, window.scrollY)
            if (point) root.current?.querySelector('[data-scene="project"]')?.dispatchEvent(new CustomEvent(projectPickRequest, { detail: point }))
          }}
          onPointerCancel={() => tap.cancel()} onPointerLeave={() => tap.cancel()} onContextMenu={() => tap.cancel()} />}
        <button ref={toggle} className="project-model-toggle" onClick={toggleModel} aria-label={expanded ? 'Reassemble project laptop' : 'Separate laptop to explore how the project was built'} aria-expanded={expanded} aria-controls="project-layer-details"><span className="work-open" aria-hidden="true">{expanded ? '↺' : '+'}</span></button>
        {expanded && dockedControls ? layerControls : <span className="visual-footnote">{expanded ? 'Select a part or layer' : 'Click the laptop to explore the build'}</span>}
      </div>
      <div className="project-annotations" hidden={!expanded} aria-hidden={dockedControls || undefined}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{projectLayers.map((part, index) => <g key={part.label} data-selected={selected === index}><path data-project-leader={index} /><circle data-project-dot={index} r="0.8" /></g>)}</svg>
        {!dockedControls && layerControls}
      </div>
      <div className="resume-project-copy" data-reveal>
        <div id="project-layer-details" className="project-layer-details" role="region" aria-labelledby={`project-part-${selected}`} aria-live="polite" hidden={!expanded}>
          <div className="project-layer-panels">{projectLayers.map((part, index) => <div key={part.label} className="project-layer-panel" data-active={selected === index} aria-hidden={selected !== index}>
            <p className="project-layer-caption">{index + 1} / 3 · {part.component}</p><h3>{part.title}</h3>
            <div className="tags">{part.stack.map(technology => <span key={technology}>{technology}</span>)}</div><p>{part.description}</p><span className="project-analogy">Explore the layers behind the learning management system.</span>
          </div>)}</div>
        </div>
        <p className="section-label">{project.period}</p><h3>{project.title}</h3>{!expanded && <p>{project.description}</p>}
        {!expanded && <><dl className="project-metadata"><div><dt>Context</dt><dd>Collaborative capstone</dd></div><div><dt>My focus</dt><dd>Backend & database</dd></div></dl><div className="tags">{project.technology.map(item => <span key={item}>{item}</span>)}</div><div className="contribution-summary"><p><Icon name="check" />Server-side logic & API endpoints</p><p><Icon name="check" />Authentication & data processing</p><p><Icon name="check" />PostgreSQL schema & queries</p><p><Icon name="check" />Frontend / backend integration</p></div></>}
        <button className="text-link" onClick={openDetails}>Explore my contribution <Icon name="arrow" /></button>
      </div>
    </article>
  </div></section>
}

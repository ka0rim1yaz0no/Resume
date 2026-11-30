import { SceneWindow } from '../components/SceneWindow'
import { SceneEnvironments } from '../components/SceneEnvironments'
import { Icon } from '../components/Icon'
import { modelIds, type ModelId } from '../data/assets'
import { assetUrl, documents, profile } from '../data/profile'
import { useModelExploration } from '../hooks/useModelExploration'

export function Hero({ model, selectModel, turnLeft, turnRight, resetView, paused, systemReduced, toggleMotion }: { model: ModelId; selectModel: (id: ModelId) => void; turnLeft: () => void; turnRight: () => void; resetView: () => void; paused: boolean; systemReduced: boolean; toggleMotion: () => void }) {
  const objectIndex = Math.max(0, modelIds.indexOf(model))
  const resume = documents[0]
  const exploration = useModelExploration(model, resetView)
  return <section className="hero resume-hero container" aria-labelledby="hero-title">
    <div className="hero-copy">
      <p className="hero-enter hero-kicker"><span>Website developer</span><span className="hero-location">{profile.location}</span></p>
      <h1 id="hero-title" className="hero-enter" aria-label={profile.fullName}><span className="given-names"><span>Vincent</span>{' '}<span>Layzie C.</span></span>{' '}<span className="family-name">Del Rosario</span></h1>
      <p className="hero-enter specialty-line">I build web interfaces and the APIs and databases that power them.</p>
      <div className="hero-enter hero-actions">
        <a className="button button-primary" href="#project">View my project <Icon name="arrow" /></a>
        <a className="text-link" href="#contact">Get in touch <Icon name="down" /></a>
      </div>
      <div className="hero-enter hero-utilities">
        <div className="resume-download">{resume.url ? <a className="text-link" href={assetUrl(resume.url)} download>Download résumé <Icon name="down" /></a> : <a className="text-link" href="#experience">Explore my experience <Icon name="down" /></a>}</div>
        <a className="intro-replay" href="/">Replay opening <Icon name="play" /></a>
      </div>
    </div>
    <div className="hero-art" data-object={model}>
      <div className="art-coordinate art-coordinate-top">
        <span className="hero-window-title"><span className="object-count" aria-hidden="true">0{objectIndex + 1} / 0{modelIds.length}</span>{['Systems sculpture', 'Project laptop', 'Workflow board'][objectIndex]}</span>
        <span><span className="viewer-live-hint">Drag to explore</span><span className="viewer-static-hint">Model preview</span></span>
      </div>
      <div className="hero-model-window">
        <SceneEnvironments />
        <SceneWindow id={model} chapter="intro" className="hero-scene" />
        <div ref={exploration.ref} className="model-explorer" role="group" tabIndex={0} aria-label="Explore 3D model" aria-describedby="model-explore-help" onPointerDown={exploration.onPointerDown} onPointerMove={exploration.onPointerMove} onPointerUp={exploration.onPointerUp} onPointerCancel={exploration.onPointerCancel} onLostPointerCapture={exploration.onLostPointerCapture} onKeyDown={exploration.onKeyDown} />
      </div>
      <span id="model-explore-help" className="sr-only">Drag to rotate and tilt. On touch screens, swipe horizontally to rotate and vertically to scroll. Arrow keys rotate, plus and minus zoom, and R resets the view.</span>
      <div className="hero-control-deck">
        <div className="model-controls" role="group" aria-label="3D view controls">
          <button className="icon-button" onClick={turnLeft} aria-label="Rotate model left"><span aria-hidden="true">↶</span></button>
          <button className="icon-button" onClick={turnRight} aria-label="Rotate model right"><span aria-hidden="true">↷</span></button>
          <button className="icon-button" onClick={() => exploration.zoom(1)} aria-label="Zoom model in"><span aria-hidden="true">+</span></button>
          <button className="icon-button" onClick={() => exploration.zoom(-1)} aria-label="Zoom model out"><span aria-hidden="true">−</span></button>
          <button className="icon-button" onClick={exploration.reset} aria-label="Reset model view"><Icon name="reset" /></button>
          <button className="icon-button" onClick={toggleMotion} disabled={systemReduced} title={systemReduced ? 'Your device requests reduced motion' : undefined} aria-label={systemReduced ? 'System reduced motion' : paused ? 'Enable animations' : 'Pause animations'} aria-pressed={paused}><Icon name={paused ? 'play' : 'pause'} /></button>
        </div>
        <div className="model-selector" role="group" aria-label="Choose portfolio object">
          {modelIds.map((id, i) => <button key={id} onClick={() => selectModel(id)} aria-pressed={model === id}>{['Systems', 'Project', 'Workflow'][i]}</button>)}
        </div>
      </div>
    </div>
  </section>
}

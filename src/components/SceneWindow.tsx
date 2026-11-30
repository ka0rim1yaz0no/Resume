import type { ModelId } from '../data/assets'
import { assetUrl } from '../data/profile'
import { technologyIcon } from '../data/technologies'
import { organizations } from '../data/organizations'

export function DockGuides() {
  return <><span className="stage-brackets scene-dock-brackets" /><span className="scene-dock-lights"><i /><i /><i /></span></>
}

// Ordinary DOM owns the layout and the fallback. One shared canvas renders
// into these windows; the canvas never captures a link, button, or touch scroll.
export function SceneWindow({ id, chapter, className = '', technology = 'React.js', organization, expanded = false }: { id: ModelId; chapter: string; className?: string; technology?: string; organization?: number; expanded?: boolean }) {
  const dock = chapter === 'project' || chapter === 'experience' || chapter === 'skills'
  let poster
  if (organization !== undefined) {
    poster = <div className="scene-poster organization-static"><img src={organizations[organization].logo} alt="" width="260" height="260" loading="lazy" draggable={false} /></div>
  } else if (id === 'react-js') {
    poster = <div className="scene-poster react-static"><img src={technologyIcon(technology)} alt="" width="128" height="128" draggable={false} /></div>
  } else {
    const name = expanded && id === 'project-laptop' ? 'project-laptop-open' : id
    poster = <img className="scene-poster" src={assetUrl(`posters/${name}.webp`)} alt="" width="768" height="608" loading={chapter === 'intro' ? 'eager' : 'lazy'} draggable={false} />
  }
  return <div className={`scene-window ${className}${dock ? ' scene-dock' : ''}`} data-scene={chapter} data-scene-model={organization !== undefined ? 'organization' : id} data-technology={id === 'react-js' ? technology : undefined} aria-hidden="true">
    {poster}
    <span className="scene-window-glow" />
    {dock && <DockGuides />}
  </div>
}

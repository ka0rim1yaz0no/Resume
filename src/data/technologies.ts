import { inks } from './inks'
import { assetUrl } from './profile'

// These describe the personal toolkit, not an employer's technology stack.
export const technologyVisuals: Record<string, { slug: string; accent: string; description: string }> = {
  'React.js': { slug: 'react', accent: inks.tangerine, description: 'Component-based interfaces.' },
  JavaScript: { slug: 'javascript', accent: inks.tangerine, description: 'Interface and application logic.' },
  HTML: { slug: 'html5', accent: inks.tangerine, description: 'Semantic structure for the web.' },
  CSS: { slug: 'css3', accent: inks.tangerine, description: 'Layout, presentation and responsive design.' },
  'Tailwind CSS': { slug: 'tailwindcss', accent: inks.tangerine, description: 'Utility-based interface styling.' },
  'Daisy UI': { slug: 'daisy-ui', accent: inks.tangerine, description: 'Reusable interface components.' },
  WordPress: { slug: 'wordpress', accent: inks.tangerine, description: 'Website content and administration.' },
  'Node.js': { slug: 'nodejs', accent: inks.tangerine, description: 'Server-side JavaScript.' },
  Express: { slug: 'express', accent: inks.tangerine, description: 'Routing and API endpoints.' },
  PostgreSQL: { slug: 'postgresql', accent: inks.tangerine, description: 'Relational data, schemas and queries.' },
  Java: { slug: 'java', accent: inks.tangerine, description: 'Object-oriented programming.' },
  'C#': { slug: 'csharp', accent: inks.tangerine, description: 'Application programming.' },
  GitHub: { slug: 'github', accent: inks.tangerine, description: 'Version control and collaboration.' },
  'Microsoft Office 365': { slug: 'microsoft-office-365', accent: inks.tangerine, description: 'Documents, spreadsheets and presentations.' },
  SiteGround: { slug: 'siteground', accent: inks.tangerine, description: 'Website hosting and site management.' },
  Hostinger: { slug: 'hostinger', accent: inks.tangerine, description: 'Website hosting and site management.' },
  GoDaddy: { slug: 'godaddy', accent: inks.tangerine, description: 'Domains, hosting and website management.' },
}

export function technologyIcon(name: string) {
  return assetUrl(`icons/${technologyVisuals[name].slug}.svg`)
}

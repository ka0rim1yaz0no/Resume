import { inks } from './inks'
import { assetUrl } from './profile'

export const organizations = [
  { id: 'assistly', shortName: 'Assistly', name: 'Assistly BPO Corporation', logo: assetUrl('organizations/assistly.png'), accent: inks.tangerine },
  { id: 'knowles', shortName: 'Knowles', name: 'Knowles Training Institute', logo: assetUrl('organizations/knowles.png'), accent: inks.tangerine },
  { id: 'syntax', shortName: 'SYNTAX', name: 'SYNTAX Organization', logo: assetUrl('organizations/syntax.jpg'), accent: inks.tangerine },
] as const

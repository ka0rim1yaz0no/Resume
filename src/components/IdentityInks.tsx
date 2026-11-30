import { inks } from '../data/inks'

// Keep transparent pixels and the original lettering. Five dark luminance
// bands print orange, two middle bands lime, and the white paper is untouched.
const bands = [inks.tangerine, inks.tangerine, inks.tangerine, inks.tangerine, inks.tangerine, inks.lime, inks.lime, inks.white]
const channels = [1, 3, 5].map(start => bands.map(ink => (parseInt(ink.slice(start, start + 2), 16) / 255).toFixed(8)).join(' '))

export function IdentityInks() {
  return <svg width="0" height="0" aria-hidden="true" focusable="false" className="identity-inks">
    <defs>
      <filter id="identity-inks" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values=".2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  0 0 0 1 0" />
        <feComponentTransfer>
          <feFuncR type="discrete" tableValues={channels[0]} />
          <feFuncG type="discrete" tableValues={channels[1]} />
          <feFuncB type="discrete" tableValues={channels[2]} />
        </feComponentTransfer>
      </filter>
    </defs>
  </svg>
}

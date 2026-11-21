/**
 * Line art for the station hologram (StationUI.tsx): the astronaut portrait and the section rail's icons.
 * Drawn in `currentColor` (the hologram's light), so the glow and flicker come from CSS.
 */

/** A spacesuited figure from the shoulders up, drawn in light: helmet, visor with Earth in it, comms cap. */
export function HoloAstronaut() {
  return (
    <svg className="hportrait__art" viewBox="0 0 220 230" aria-hidden="true">
      <defs>
        <radialGradient id="hp-visor" cx="0.62" cy="0.38" r="0.75">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.85" />
          <stop offset="0.45" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.06" />
        </radialGradient>
        <clipPath id="hp-visor-clip">
          <path d="M70 92c0-26 20-44 46-44s44 17 44 42-17 50-45 50-45-22-45-48z" />
        </clipPath>
        <pattern id="hp-lines" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6L6 0" stroke="currentColor" strokeOpacity="0.25" strokeWidth="0.6" />
        </pattern>
      </defs>
      {/* Suit: shoulders, collar ring, chest panel. */}
      <path className="hp-suit" d="M8 230c4-34 22-52 52-60l18-6h64l18 6c30 8 48 26 52 60" fill="url(#hp-lines)" />
      <path className="hp-line" d="M62 172c-2 20 0 40 6 58 M158 172c2 20 0 40-6 58 M80 200h60v30H80z M88 210h16 M88 218h24 M126 206a6 6 0 1 0 0.1 0" />
      <path className="hp-ring" d="M64 160c10 10 28 15 46 15s36-5 46-15 M60 168c12 12 30 17 50 17s38-5 50-17" />
      {/* Helmet shell with its latitude lines, the comms cap at the side. */}
      <circle className="hp-shell" cx="112" cy="96" r="66" fill="url(#hp-lines)" />
      <path className="hp-faint" d="M50 78c40-14 84-14 124 0 M48 110c42 12 86 12 128 0 M112 30c-16 22-20 44-20 66s4 44 20 66" />
      <circle className="hp-line" cx="47" cy="100" r="17" />
      <circle className="hp-line" cx="47" cy="100" r="9" />
      <path className="hp-line" d="M47 83V66c0-10 8-18 18-22" />
      {/* Visor: gold-film glass (here, light), the Earth reflected in it, a highlight. */}
      <path className="hp-visor" d="M70 92c0-26 20-44 46-44s44 17 44 42-17 50-45 50-45-22-45-48z" fill="url(#hp-visor)" />
      <g clipPath="url(#hp-visor-clip)">
        <circle className="hp-earth" cx="132" cy="112" r="26" />
        <path className="hp-faint" d="M110 104c8 4 14 2 20-4s14-6 20 0 M114 122c10-4 18 2 26-2s12-6 16-2" />
      </g>
      <path className="hp-glint" d="M84 74c6-10 16-16 28-18" />
      <path className="hp-line" d="M66 92c0-30 22-50 50-50s50 20 50 48" />
    </svg>
  )
}

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

/** The menu's icon for each station. */
export function NavIcon({ id }: { id: string }) {
  const d: Record<string, React.ReactNode> = {
    start: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12h18M11 12v2h2v-2" />
      </>
    ),
    about: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c1-4.5 4.2-7 8-7s7 2.5 8 7" />
      </>
    ),
    skills: (
      <>
        <rect x="7" y="7" width="10" height="10" rx="1.5" />
        <path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />
      </>
    ),
    projects: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />,
    experience: (
      <>
        <path d="M4 20l4-4M14 4c3 0 6 3 6 6l-7 7-6-6 7-7z" />
        <circle cx="15" cy="9" r="1.6" />
        <path d="M7 11l-3 1 2 2M13 17l-1 3-2-2" />
      </>
    ),
    education: (
      <>
        <path d="M2 9l10-5 10 5-10 5z" />
        <path d="M6 11v5c2 2 4 3 6 3s4-1 6-3v-5M22 9v6" />
      </>
    ),
    certifications: (
      <>
        <circle cx="12" cy="9" r="6" />
        <path d="M8.5 14L7 22l5-3 5 3-1.5-8" />
      </>
    ),
    contact: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
  }
  return (
    <svg className="hnav__icon" viewBox="0 0 24 24" aria-hidden="true" {...P}>
      {d[id] ?? d.start}
    </svg>
  )
}

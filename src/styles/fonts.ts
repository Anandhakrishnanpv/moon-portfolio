/**
 * The two typefaces, self-hosted (latin subset, WOFF2 with WOFF fallback; @fontsource packages): Orbitron
 * for the start page's title and button, Exo 2 for the station hologram and the portfolio page. The same
 * weights the site loaded from Google Fonts before, so the type renders exactly as it did (the start page
 * asks for Orbitron 400 and 600; the browser draws the nearest loaded weights, 500 and 700, as before).
 * No request to a third party, and they work offline.
 */
import '@fontsource/orbitron/latin-500.css'
import '@fontsource/orbitron/latin-700.css'
import '@fontsource/orbitron/latin-900.css'
import '@fontsource/exo-2/latin-400.css'
import '@fontsource/exo-2/latin-500.css'
import '@fontsource/exo-2/latin-600.css'
import '@fontsource/exo-2/latin-700.css'

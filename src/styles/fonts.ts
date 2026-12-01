/**
 * The site's three typefaces, self-hosted (variable WOFF2; @fontsource packages: no third-party request,
 * they work offline). The art direction (styles/global.css, the --f-* tokens):
 *  - Fraunces — display: the name, titles, big numbers. A variable "soft serif": optical size (sharper,
 *    higher contrast as it grows), softness, and the "wonky" italic used for emphasis.
 *  - Geist — text and interface: body copy, the HUD, buttons. Neutral, precise.
 *  - Geist Mono — labels, indices and data: section numbers, dates, the loading counter, the speedo.
 */
import '@fontsource-variable/fraunces/full.css'
import '@fontsource-variable/fraunces/full-italic.css'
import '@fontsource-variable/geist/wght.css'
import '@fontsource-variable/geist-mono/wght.css'
// the comic edition (styles/comic.css): Bangers for titles, Bricolage Grotesque for text and interface
import '@fontsource/bangers/latin-400.css'
import '@fontsource-variable/bricolage-grotesque/wght.css'

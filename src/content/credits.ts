/**
 * Whose work is in the world, and under which licence (docs/ASSETS.md has the files). Shown in the pause menu
 * (components/GameMenu.tsx, Credits), at the end of the work page (components/Tour.tsx) and in the plain document
 * (PortfolioDocument.tsx). The CC BY entries must stay: their licence asks for the name, the link and the changes.
 */
export interface Credit {
  /** What it is in the world. */
  use: string
  title: string
  by: string
  href: string
  licence: string
  licenceHref?: string
}
const CC_BY = { licence: 'CC BY 4.0', licenceHref: 'https://creativecommons.org/licenses/by/4.0/' }
const CC0 = { licence: 'CC0', licenceHref: 'https://creativecommons.org/publicdomain/zero/1.0/' }
const SKETCHFAB = { licence: 'Sketchfab Standard', licenceHref: 'https://sketchfab.com/licenses' }

export const CREDITS: Credit[] = [
  {
    use: 'Starship',
    title: 'Hover bike - The Rocket',
    by: 'TuppsM',
    href: 'https://sketchfab.com/3d-models/hover-bike-the-rocket-8b2e5bfca78e41c791b4e5b5e8c04512',
    ...CC_BY,
  },
  {
    use: 'Giant’s skull',
    title: 'Crime Scene Skull',
    by: 'Mirko Westermeier',
    href: 'https://sketchfab.com/3d-models/crime-scene-skull-5d96416529144c68998dd126bf0fa250',
    ...CC_BY,
  },
  {
    use: 'Relay satellites',
    title: 'Space Satellite',
    by: 'assetfactory',
    href: 'https://sketchfab.com/3d-models/space-satellite-4e6485de34914ba4a493211f33616182',
    ...SKETCHFAB,
  },
  {
    use: 'Worker rovers',
    title: 'ByteBuddy - The Rover Bot',
    by: 'Grimatrix',
    href: 'https://sketchfab.com/3d-models/bytebuddy-the-rover-bot-7591396eb6f344ceab0ae10aa0098f50',
    ...SKETCHFAB,
  },
  {
    use: 'Spacecraft, spacesuit and mining robots',
    title: 'NASA 3D Resources',
    by: 'NASA',
    href: 'https://github.com/nasa/NASA-3D-Resources',
    licence: 'Free of copyright',
  },
  { use: 'Scanned rocks, ground and equipment', title: 'Poly Haven', by: 'Poly Haven', href: 'https://polyhaven.com', ...CC0 },
  {
    use: 'Earth, planets, Sun and Milky Way',
    title: 'Solar System Scope textures',
    by: 'Solar System Scope',
    href: 'https://www.solarsystemscope.com/textures/',
    ...CC_BY,
  },
  {
    use: 'The Moon from orbit',
    title: 'CGI Moon Kit',
    by: 'NASA Scientific Visualization Studio',
    href: 'https://svs.gsfc.nasa.gov/4720',
    licence: 'Public domain',
  },
  {
    use: 'Terrain relief and ground detail',
    title: 'LROC images and terrain models',
    by: 'NASA/GSFC/Arizona State University',
    href: 'https://lroc.im-ldi.com',
    licence: 'Public domain',
  },
]
export const CREDITS_NOTE = 'Models and textures were resized, simplified and recompressed for the web. NASA does not endorse this site.'

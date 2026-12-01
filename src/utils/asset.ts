/**
 * A file in public/, addressed from wherever the site is served: the root locally, a subfolder on GitHub Pages
 * (https://anandhakrishnanpv.github.io/moon-portfolio/: vite.config.ts takes the folder from BASE_PATH).
 * `asset('models/rover/rover.glb')` → '/moon-portfolio/models/rover/rover.glb' there, '/models/…' here.
 */
export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '')

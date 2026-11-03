import * as THREE from 'three'

/**
 * The look (lit like a game, not like a photograph): the low Sun is the warm key light, with its long
 * shadows; a cool fill from the sky keeps the shadow side readable (blue-grey, not black); distance haze
 * the colour of the horizon glow gives the plain depth. The sky dome (sky/Sky.tsx) uses the same colours.
 */
export const LOOK = {
  key: new THREE.Color(1, 0.93, 0.82), // warm, low sun
  fillSky: new THREE.Color(0.42, 0.52, 0.78), // cool fill from above
  fillGround: new THREE.Color(0.3, 0.27, 0.24), // warm bounce from the lit ground
  fill: 0.75,
  haze: new THREE.Color(0.028, 0.034, 0.05), // distance haze = the sky's horizon colour
  hazeDensity: 0.00042,
}

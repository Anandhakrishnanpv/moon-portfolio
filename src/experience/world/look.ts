import * as THREE from 'three'

/**
 * The look, after the Apollo surface photographs: the low Sun a hard, nearly white key light with long
 * black shadows; a faint fill keeps the shadow side just readable; the sky black to the horizon, with only
 * a trace of haze to give the plain depth. The sky dome (sky/Sky.tsx) uses the same colours.
 */
export const LOOK = {
  key: new THREE.Color(1, 0.985, 0.955), // sunlight above the air: a clean white key (a breath warm, ~5800 K)
  fillSky: new THREE.Color(0.48, 0.54, 0.68), // faint cool fill from above (earthshine, the camera's lift)
  fillGround: new THREE.Color(0.35, 0.35, 0.355), // bounce from the sunlit regolith: grey, as the regolith is
  fill: 0.68, // (shadows readable, as a game shows them, not the photographs' black)
  haze: new THREE.Color(0.004, 0.0045, 0.006), // distance haze = the sky's horizon colour: all but black (no air)
  hazeDensity: 0.00015, // (barely any: an airless horizon is crisp)
}

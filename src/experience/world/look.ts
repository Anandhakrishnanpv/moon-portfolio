import * as THREE from 'three'

/**
 * The look, after the Apollo surface photographs: the low Sun a hard, nearly white key light with long
 * black shadows; a faint fill keeps the shadow side just readable; the sky black to the horizon, with only
 * a trace of haze to give the plain depth. The sky dome (sky/Sky.tsx) uses the same colours.
 */
export const LOOK = {
  key: new THREE.Color(1, 0.97, 0.92), // sunlight above the air: nearly white, a touch warm
  fillSky: new THREE.Color(0.5, 0.55, 0.66), // faint cool fill from above (earthshine, the camera's lift)
  fillGround: new THREE.Color(0.3, 0.29, 0.27), // bounce from the lit ground
  fill: 0.5,
  haze: new THREE.Color(0.02, 0.022, 0.028), // distance haze = the sky's horizon colour (nearly black)
  hazeDensity: 0.00042,
}

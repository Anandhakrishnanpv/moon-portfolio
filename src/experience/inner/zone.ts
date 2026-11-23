import * as THREE from 'three'
import { caveBase, PLANET_R } from '../terrain/heightfield'
import { dirOfLocal, TUBE } from '../world/cavePlace'
import { CENTRE } from '../world/planet'
import { POLE, R_CEIL, THROAT } from './plan'

/**
 * Where the player is with respect to the hollow (cheap: no geometry). `inside` is 1 anywhere past the
 * research hall's door — the corridor, the shaft, the Void, the inner world — so the cave's darkness, its
 * headlamp and its grade carry on in (world/Cave.tsx). `open` is 1 below the crust's underside (the Void and
 * the city), where the inner world's own light takes over.
 */
let r0: number | null = null
let hDoor = 0
const pole = new THREE.Vector3(...POLE)
const tmp = new THREE.Vector3()
function init() {
  const last = TUBE[TUBE.length - 1]
  r0 = PLANET_R + caveBase() + last[2]
  const d = new THREE.Vector3(...dirOfLocal(last[0], last[1]))
  hDoor = Math.acos(Math.min(1, d.dot(pole))) * r0
}
export function hollowZone(p: THREE.Vector3) {
  if (r0 === null) init()
  const rr = tmp.copy(p).sub(CENTRE).length()
  const h = Math.acos(Math.min(1, tmp.normalize().dot(pole))) * rr // distance from the Throat's axis
  const inThroat = rr < r0! + 9 && h < hDoor - 0.5 ? 1 : 0
  const below = THREE.MathUtils.clamp((r0! - 2 - rr) / 2, 0, 1)
  const open = THREE.MathUtils.clamp((R_CEIL + 2 - rr) / 4, 0, 1)
  return { inside: Math.max(inThroat, below, open), open, inThroat: h < THROAT.helixR + 8 && rr > R_CEIL - 2, radius: rr }
}

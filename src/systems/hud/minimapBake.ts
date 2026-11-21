import * as THREE from 'three'
import { heightAtDir, PLANET_R } from '../../experience/terrain/heightfield'
import { frameAt, newFrame } from '../../experience/world/planet'

/**
 * The minimap's picture: a relief map of the ground round a centre point, baked from the terrain's own
 * heights into a small canvas — shaded as on a printed map (light from the north-west), lower ground a
 * little darker, a faint contour every 2 m. A window ±HALF metres in the centre's local frame (east right,
 * south down), SIZE pixels square.
 *
 * Baked a few rows a frame (`step`), into a second canvas while the first is shown, so it never costs a
 * frame much (each row is SIZE height samples); re-baked once the rover is more than REBAKE metres from the
 * shown map's centre, so the map always reaches past the minimap's edge.
 */
export const HALF = 140 // m
export const SIZE = 168 // px
const REBAKE = 55 // m
const ROWS_PER_STEP = 8

const CENTRE = new THREE.Vector3(0, -PLANET_R, 0)

interface Map {
  canvas: HTMLCanvasElement
  centre: THREE.Vector3
  frame: ReturnType<typeof newFrame>
}

function newMap(): Map {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  return { canvas, centre: new THREE.Vector3(), frame: newFrame() }
}

const maps = { shown: null as Map | null, next: null as Map | null }
const bake = { row: 0, heights: new Float32Array((SIZE + 1) * (SIZE + 1)), img: null as ImageData | null }
const v = new THREE.Vector3()

function height(m: Map, x: number, z: number) {
  v.copy(m.centre).addScaledVector(m.frame.east, x).addScaledVector(m.frame.south, z).sub(CENTRE).normalize()
  return heightAtDir(v.x, v.y, v.z, 1.5)
}

/** The map now shown (null until the first bake is done). */
export const minimap = () => maps.shown

/**
 * Advances the bake; call once a frame with the rover's position. Starts a new map when there is none or
 * the rover has gone REBAKE metres from the shown one's centre.
 */
export function step(pos: THREE.Vector3) {
  const shown = maps.shown
  if (!maps.next && (!shown || shown.centre.distanceTo(pos) > REBAKE)) {
    const m = (maps.next = newMap())
    m.centre.copy(pos)
    frameAt(pos, m.frame)
    bake.row = 0
    bake.img = m.canvas.getContext('2d')!.createImageData(SIZE, SIZE)
  }
  const m = maps.next
  if (!m || !bake.img) return
  const px = (2 * HALF) / SIZE
  // Heights for the next rows (one extra row and column, for the shading's slopes).
  const end = Math.min(SIZE + 1, bake.row + ROWS_PER_STEP)
  for (let j = bake.row; j < end; j++) for (let i = 0; i <= SIZE; i++) bake.heights[j * (SIZE + 1) + i] = height(m, -HALF + i * px, -HALF + j * px)
  // Shade the rows whose neighbours below are now known.
  const d = bake.img.data
  for (let j = Math.max(0, bake.row - 1); j < Math.min(SIZE, end - 1); j++)
    for (let i = 0; i < SIZE; i++) {
      const h = bake.heights[j * (SIZE + 1) + i]
      const hx = bake.heights[j * (SIZE + 1) + i + 1] - h,
        hz = bake.heights[(j + 1) * (SIZE + 1) + i] - h
      // Slope-shaded from the north-west (up-left on the map), as cartographers light relief.
      const nx = -hx / px,
        nz = -hz / px
      const shade = (nx * -0.6 + nz * -0.6 + 0.55) / Math.sqrt(nx * nx + nz * nz + 1)
      const contour = Math.abs((((h % 2) + 2) % 2) - 1) > 0.93 ? 1 : 0
      const base = 0.2 + 0.035 * Math.max(-6, Math.min(10, h))
      const l = Math.max(0, Math.min(1, base + shade * 0.32 + contour * 0.07))
      const o = (j * SIZE + i) * 4
      // (the site's lunar neutrals, the faintest warmth: styles/global.css)
      d[o] = 22 + l * 168
      d[o + 1] = 21 + l * 161
      d[o + 2] = 20 + l * 150
      d[o + 3] = 255
    }
  bake.row = end
  if (bake.row > SIZE) {
    m.canvas.getContext('2d')!.putImageData(bake.img, 0, 0)
    maps.shown = m
    maps.next = null
    bake.img = null
  }
}

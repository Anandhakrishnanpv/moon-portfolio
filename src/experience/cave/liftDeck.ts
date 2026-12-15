import * as THREE from 'three'
import { COLLAR_R, PLATFORM_R } from './consts'

/**
 * The lift's deck and the steel collar set in the ground round it (LiftShaft.tsx): one drawing, seen from above,
 * laid over both, so they read as one floor. The collar closes the ring between the platform and the bore (it was
 * open, 1.2 m wide, and the rover's front wheels dropped in it: owner's recording, 2026-12-15): flush with the
 * deck, its outer side a ramp down into the ground.
 */
const SPAN = 10 // m across the drawing
/** The opening the deck fills, a centimetre wider than it. */
const HOLE_R = PLATFORM_R + 0.012

/** The floor's drawing: plates of steel, the hazard band on the collar, the bay and the way in marked on the deck. */
export function deckTexture() {
  const N = 1024
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  const m = N / SPAN // px a metre
  g.fillStyle = '#4d5157'
  g.fillRect(0, 0, N, N)
  g.translate(N / 2, N / 2)
  // tread: short raised bars, turned by turns
  g.lineWidth = 2
  for (let y = -5; y < 5; y += 0.16)
    for (let x = -5; x < 5; x += 0.16) {
      const odd = (Math.round(x / 0.16) + Math.round(y / 0.16)) & 1
      const s = 0.05 * m
      g.strokeStyle = odd ? '#62676d' : '#3d4146'
      g.beginPath()
      g.moveTo(x * m - s, y * m - (odd ? s : -s))
      g.lineTo(x * m + s, y * m + (odd ? s : -s))
      g.stroke()
    }
  const ring = (r: number, w: number, col: string) => {
    g.strokeStyle = col
    g.lineWidth = w * m
    g.beginPath()
    g.arc(0, 0, r * m, 0, Math.PI * 2)
    g.stroke()
  }
  // the plates' seams
  g.strokeStyle = '#2c2f33'
  g.lineWidth = 3
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2
    g.beginPath()
    g.moveTo(Math.cos(a) * 2.75 * m, Math.sin(a) * 2.75 * m)
    g.lineTo(Math.cos(a) * 5 * m, Math.sin(a) * 5 * m)
    g.stroke()
  }
  ring(2.75, 0.03, '#2c2f33')
  // the collar's hazard band
  const n = 44
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2,
      w = Math.PI / n
    g.fillStyle = i & 1 ? '#17181a' : '#a37c18'
    g.beginPath()
    for (const [r, a] of [
      [3.85, a0],
      [3.85, a0 + 2 * w],
      [4.25, a0 + 2.8 * w],
      [4.25, a0 + 0.8 * w],
    ])
      g.lineTo(Math.cos(a) * r * m, Math.sin(a) * r * m)
    g.fill()
  }
  ring(3.85, 0.03, '#17181a')
  ring(4.25, 0.03, '#17181a')
  // the bay: the rover's place, its corners marked, and chevrons along the way on and off
  g.strokeStyle = '#b5b1a6'
  g.lineWidth = 0.09 * m
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      g.beginPath()
      g.moveTo(sx * 1.6 * m, sy * 1.1 * m)
      g.lineTo(sx * 1.6 * m, sy * 1.8 * m)
      g.lineTo(sx * 0.9 * m, sy * 1.8 * m)
      g.stroke()
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Lays the drawing over a geometry from above. */
function planUV(g: THREE.BufferGeometry) {
  const p = g.attributes.position,
    uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / SPAN + 0.5, 0.5 - p.getZ(i) / SPAN)
  return g
}

export const deckGeometry = () => planUV(new THREE.CylinderGeometry(PLATFORM_R, PLATFORM_R * 0.97, 0.32, 72))

const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 72)
/**
 * The collar's outer side: a ramp of 15° down into the ground. Buried where the ground is level; below, the caves'
 * floor dips up to 0.9 m where a tunnel opens on the pad, and there it's the way up onto the deck.
 */
const RAMP: [number, number][] = [
  [COLLAR_R + 3.8, -1.02],
  [COLLAR_R, 0],
]
export const rampGeometry = () => lathe(RAMP)
/** The collar, its top at y 0, and its inner face round the deck. */
export const collarGeometry = () => planUV(lathe([[COLLAR_R, 0], [HOLE_R, 0], [HOLE_R, -0.4]]))
/** Their solid shape: in under the deck's edge, so the floor has no slot in it. */
export function collarSolid() {
  const g = lathe([...RAMP, [PLATFORM_R - 0.06, 0], [PLATFORM_R - 0.06, -0.4]])
  const out = { pos: new Float32Array(g.attributes.position.array), idx: new Uint32Array(g.index!.array) }
  g.dispose()
  return out
}

import * as THREE from 'three'
import { fleet } from '../systems/workers/fleet'
import { lanePoint, network } from '../systems/workers/network'
import { toChart } from '../systems/map/pauseMap'
import { TEAM } from '../experience/workers/workerLook'

/**
 * The worker rovers on the maps (systems/workers): their lanes between the stations and the rovers themselves.
 *
 *  - The pause map (PauseMap.tsx): every lane as a quiet line; where rovers are on it, each way's side of it
 *    lit in amber with dashes flowing the way they're driving, brighter the busier it is; every rover a dot in
 *    its crew's colour.
 *  - The radar (Minimap.tsx): the lanes in reach as faint lines, the rovers in reach as small dots.
 */
const CREW = TEAM.map((c) => `#${c.getHexString()}`)
const AMBER = '255, 180, 90'

type Pt = [number, number]
let charts: { mid: Pt[]; side: [Pt[], Pt[]] }[] | null = null
/** Each lane on the chart: its middle, and the lane kept to each way (built once, when the lanes are in). */
function lanesOnChart() {
  if (charts && charts.length === network.lanes.length) return charts
  const p = new THREE.Vector3()
  charts = network.lanes.map((l) => {
    const mid = l.points.filter((_, i) => i % 3 === 0 || i === l.points.length - 1).map((q) => toChart(q))
    const side = ([1, -1] as const).map((dir) => {
      const out: Pt[] = []
      for (let u = 0; u <= l.length; u += 5) out.push(toChart(lanePoint(l, dir, u, p)))
      return out
    }) as [Pt[], Pt[]]
    return { mid, side }
  })
  return charts
}

function path(g: CanvasRenderingContext2D, pts: Pt[], toScreen: (x: number, z: number) => number[]) {
  g.beginPath()
  pts.forEach(([x, z], i) => {
    const [sx, sy] = toScreen(x, z)
    if (i) g.lineTo(sx, sy)
    else g.moveTo(sx, sy)
  })
}

/** The pause map's layer: lanes, their traffic, the rovers. `t`: ms (the flow). */
export function drawWorkersOnMap(g: CanvasRenderingContext2D, toScreen: (x: number, z: number) => number[], scale: number, t: number) {
  if (!network.ready) return
  const lanes = lanesOnChart()
  g.save()
  g.lineJoin = g.lineCap = 'round'
  for (const l of lanes) {
    path(g, l.mid, toScreen)
    g.strokeStyle = 'rgba(10, 12, 18, 0.55)'
    g.lineWidth = 5
    g.stroke()
    g.strokeStyle = 'rgba(233, 236, 242, 0.26)'
    g.lineWidth = 2
    g.stroke()
  }
  // traffic: each way's side lit and flowing, by how many are on it
  network.lanes.forEach((lane, i) => {
    for (const k of [0, 1] as const) {
      const n = lane.traffic[k]
      if (!n) continue
      path(g, lanes[i].side[k], toScreen)
      g.strokeStyle = `rgba(${AMBER}, ${Math.min(0.95, 0.45 + n * 0.12)})`
      g.lineWidth = scale > 2.5 ? 2 : 1.6
      g.setLineDash([3, 7])
      g.lineDashOffset = -t / 70
      g.stroke()
    }
  })
  g.setLineDash([])
  // the rovers
  const r = scale > 3 ? 3 : 2.4
  for (const w of fleet) {
    const [x, z] = toChart(w.pos)
    const [sx, sy] = toScreen(x, z)
    g.fillStyle = 'rgba(10, 12, 18, 0.8)'
    g.beginPath()
    g.arc(sx, sy, r + 1.2, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = CREW[w.home]
    g.beginPath()
    g.arc(sx, sy, r, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

/** How many are out on the lanes now. */
export const workersOnTheRoad = () => fleet.reduce((n, w) => n + (w.visit === 'out' || w.visit === 'back' ? 1 : 0), 0)

const d = new THREE.Vector3()
/**
 * The radar's layer: `at(p)` gives a world point's place on the radar (px, from its centre; turned with it),
 * `reach` how far (m) from `centre` to bother with.
 */
export function drawWorkersOnRadar(g: CanvasRenderingContext2D, centre: THREE.Vector3, reach: number, local: (p: THREE.Vector3) => number[], dpr: number) {
  if (!network.ready) return
  const r2 = reach * reach
  g.save()
  g.lineJoin = g.lineCap = 'round'
  g.strokeStyle = 'rgba(233, 236, 242, 0.16)'
  g.lineWidth = 3 * dpr
  for (const l of network.lanes) {
    let open = false
    g.beginPath()
    for (let i = 0; i < l.points.length; i += 3) {
      const p = l.points[i]
      if (d.copy(p).sub(centre).lengthSq() > r2) {
        open = false
        continue
      }
      const [x, y] = local(p)
      if (open) g.lineTo(x, y)
      else g.moveTo(x, y)
      open = true
    }
    g.stroke()
  }
  for (const w of fleet) {
    if (d.copy(w.pos).sub(centre).lengthSq() > r2) continue
    const [x, y] = local(w.pos)
    g.fillStyle = 'rgba(4, 5, 8, 0.85)'
    g.beginPath()
    g.arc(x, y, 3.4 * dpr, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = CREW[w.home]
    g.beginPath()
    g.arc(x, y, 2.2 * dpr, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

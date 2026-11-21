import { useEffect, useRef } from 'react'
import { STATIONS } from '../content/stations'
import { STATION_POS } from '../experience/stations/stationPlace'
import { useWaypoint } from '../systems/interaction/waypoint'
import { currentTarget, useCustomWaypoint } from '../systems/route/target'
import * as THREE from 'three'
import { TWIN_NPCS } from '../systems/npc/twins'
import { TWINS, type Who } from '../content/twins'
import { useInteraction } from '../systems/interaction/interaction'
import { formatDistance, view } from '../systems/interaction/view'
import { arcDistance } from '../experience/world/planet'
import { useReveal } from '../stores/reveal'
import { HALF, minimap, step } from '../systems/hud/minimapBake'
import { guide, routeRemaining } from '../systems/route/guide'
import { useMap } from '../systems/map/pauseMap'
import { Key } from './Key'
import '../styles/hud.css'

/**
 * The minimap (bottom left; top left on touch screens): a relief map of the ground round the rover
 * (systems/hud/minimapBake.ts) turned so the camera's view is up, the rover an arrow at the centre pointing
 * where it faces, every station a marker — found ones cyan, the rest dim, the next one gold, with the
 * planned route to it drawn as a GPS line (systems/route/guide.ts; dashed and straight while it's planned) — and N on the rim. Drawn on its
 * own animation frame into a canvas; React only mounts it.
 */
const VIEW_M = 80 // m from the centre to the rim
const CSS = 172 // px across

export function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useReveal((s) => s.stage)
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = c.height = Math.round(CSS * dpr)
    const g = c.getContext('2d')!
    let raf = 0
    const t0 = performance.now()
    let lastDraw = 0
    const tmp = view.pos.clone()
    const frame = (now = performance.now()) => {
      raf = requestAnimationFrame(frame)
      if (!view.ready) return
      step(view.pos)
      // (redrawn at ~30 Hz: a small map turning slowly needs no more, and it's canvas work every time)
      if (now - lastDraw < 30) return
      lastDraw = now
      const size = c.width,
        R = size / 2 - 3 * dpr,
        k = R / VIEW_M // px per metre
      const H = (view.heading * Math.PI) / 180
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, size, size)
      g.save()
      g.translate(size / 2, size / 2)
      g.beginPath()
      g.arc(0, 0, R, 0, Math.PI * 2)
      g.clip()
      g.fillStyle = '#0b0c10'
      g.fillRect(-R, -R, 2 * R, 2 * R)
      // The map, turned so the camera looks up the screen.
      g.save()
      g.rotate(-H)
      const m = minimap()
      if (m) {
        const dx = tmp.copy(view.pos).sub(m.centre).dot(m.frame.east),
          dz = tmp.dot(m.frame.south)
        g.globalAlpha = 0.92
        g.drawImage(m.canvas, (-HALF - dx) * k, (-HALF - dz) * k, 2 * HALF * k, 2 * HALF * k)
        g.globalAlpha = 1
      }
      // Stations, and the route to the next one.
      const found = useInteraction.getState().discovered
      const localP = (p: THREE.Vector3) => {
        const d = tmp.copy(p).sub(view.pos)
        return [d.dot(view.frame.east) * k, d.dot(view.frame.south) * k]
      }
      const local = (i: number) => localP(STATION_POS[i])
      const tgt = currentTarget()
      // (the art direction's colours: sunlight for the goal, earthlight for the way, gold for a pin of your own)
      const accent = !tgt ? '#ff7a3d' : tgt.kind === 'waypoint' ? '#e8c98c' : tgt.kind === 'gate' ? '#9cc2ff' : '#ff7a3d'
      if (tgt) {
        const route = guide.goal === tgt.key ? guide.route : null
        if (route) {
          // The planned route, as a GPS line: from the rover's spot on it onward, to the map's rim.
          g.lineJoin = g.lineCap = 'round'
          g.beginPath()
          g.moveTo(0, 0)
          for (let i = guide.at; i < route.points.length; i += 2) {
            const d = tmp.copy(route.points[i]).sub(view.pos)
            const x = d.dot(view.frame.east) * k,
              y = d.dot(view.frame.south) * k
            g.lineTo(x, y)
            if (Math.hypot(x, y) > R) break
          }
          g.strokeStyle = 'rgba(6, 7, 10, 0.6)'
          g.lineWidth = 5 * dpr
          g.stroke()
          g.strokeStyle = '#9cc2ff'
          g.lineWidth = 2.4 * dpr
          g.stroke()
        } else {
          // (still planning: the straight way, dashed)
          let [x, y] = localP(tgt.pos)
          const r = Math.hypot(x, y)
          if (r > R - 9 * dpr) {
            x *= (R - 9 * dpr) / r
            y *= (R - 9 * dpr) / r
          }
          g.setLineDash([5 * dpr, 4 * dpr])
          g.lineDashOffset = (-(performance.now() - t0) / 60) * dpr
          g.strokeStyle = 'rgba(156, 194, 255, 0.9)'
          g.lineWidth = 2.2 * dpr
          g.beginPath()
          g.moveTo(0, 0)
          g.lineTo(x, y)
          g.stroke()
          g.setLineDash([])
        }
      }
      STATIONS.forEach((s, i) => {
        if (i === tgt?.station) return
        const [x, y] = local(i)
        if (Math.hypot(x, y) > R - 4 * dpr) return
        g.fillStyle = found.includes(s.id) ? '#efe9df' : 'rgba(239, 233, 223, 0.35)'
        g.beginPath()
        g.arc(x, y, 3.6 * dpr, 0, Math.PI * 2)
        g.fill()
      })
      // The twins (systems/npc/twins.ts): small arrowheads the way they face, each in its own colour.
      for (const who of ['percy', 'opti'] as Who[]) {
        const npc = TWIN_NPCS[who]
        if (!npc.ready) continue
        const [x, y] = localP(npc.pos)
        if (Math.hypot(x, y) > R - 6 * dpr) continue
        const fx = npc.fwd.dot(view.frame.east),
          fy = npc.fwd.dot(view.frame.south)
        g.save()
        g.translate(x, y)
        g.rotate(Math.atan2(fx, -fy))
        g.fillStyle = TWINS[who].dot
        g.strokeStyle = 'rgba(6, 7, 10, 0.75)'
        g.lineWidth = 1.2 * dpr
        g.beginPath()
        g.moveTo(0, -5.5 * dpr)
        g.lineTo(4 * dpr, 4.5 * dpr)
        g.lineTo(-4 * dpr, 4.5 * dpr)
        g.closePath()
        g.fill()
        g.stroke()
        g.restore()
      }
      if (tgt) {
        let [x, y] = localP(tgt.pos)
        const r = Math.hypot(x, y)
        if (r > R - 9 * dpr) {
          x *= (R - 9 * dpr) / r
          y *= (R - 9 * dpr) / r
        }
        const pulse = 0.5 + 0.5 * Math.sin((performance.now() - t0) / 260)
        g.strokeStyle = accent
        g.globalAlpha = 0.35 + 0.4 * pulse
        g.lineWidth = 2 * dpr
        g.beginPath()
        g.arc(x, y, (8 + 3 * pulse) * dpr, 0, Math.PI * 2)
        g.stroke()
        g.globalAlpha = 1
        g.fillStyle = accent
        g.beginPath()
        g.arc(x, y, 5 * dpr, 0, Math.PI * 2)
        g.fill()
      }
      g.restore()
      // The rover: an arrow at the centre, pointing where it faces (relative to the view).
      g.save()
      g.rotate(((view.roverHeading - view.heading) * Math.PI) / 180)
      g.fillStyle = '#efe9df'
      g.strokeStyle = 'rgba(0, 0, 0, 0.55)'
      g.lineWidth = 1.5 * dpr
      g.beginPath()
      g.moveTo(0, -9 * dpr)
      g.lineTo(6.5 * dpr, 7 * dpr)
      g.lineTo(0, 3.5 * dpr)
      g.lineTo(-6.5 * dpr, 7 * dpr)
      g.closePath()
      g.fill()
      g.stroke()
      g.restore()
      g.restore()
      // The rim, and north on it.
      g.setTransform(1, 0, 0, 1, size / 2, size / 2)
      g.strokeStyle = 'rgba(239, 233, 223, 0.32)'
      g.lineWidth = 1 * dpr
      g.beginPath()
      g.arc(0, 0, R, 0, Math.PI * 2)
      g.stroke()
      const nx = Math.sin(-H) * R,
        ny = -Math.cos(-H) * R
      g.fillStyle = '#0b0c10'
      g.beginPath()
      g.arc(nx, ny, 8 * dpr, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#efe9df'
      g.font = `500 ${9.5 * dpr}px 'Geist Mono Variable', ui-monospace, monospace`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('N', nx, ny + 0.5 * dpr)
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [])
  // (tapping or clicking it opens the pause map: the way in on touch screens)
  return (
    <canvas
      ref={canvas}
      className={`minimap${stage === 'done' ? ' is-on' : ''}`}
      style={{ width: CSS, height: CSS }}
      aria-hidden="true"
      onClick={() => stage === 'done' && useMap.getState().set(true)}
    />
  )
}

/**
 * The objective (top left): what to do next — drive to the next station (its distance live), open it once
 * in reach — or, with every station visited, free roam. Its text changes through React; the distance is
 * written straight into the DOM each animation frame.
 */
export function Objective() {
  const stage = useReveal((s) => s.stage)
  const next = useWaypoint((s) => s.next)
  const nearby = useInteraction((s) => s.nearby)
  const custom = useCustomWaypoint((s) => s.point)
  const dist = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (next < 0 && !custom) return
    let raf = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const tg = currentTarget()
      if (!view.ready || !dist.current || !tg) return
      const t = formatDistance(guide.goal === tg.key && guide.route ? routeRemaining() : arcDistance(view.pos, tg.pos))
      if (dist.current.textContent !== t) dist.current.textContent = t
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [next, custom])
  if (stage !== 'done') return null
  const st = next >= 0 ? STATIONS[next] : null
  // (Reaching a station's ring moves the waypoint on at once: "Open" follows the station actually in reach.)
  const here = STATIONS.find((s) => s.id === nearby)
  return (
    <section className="objective" role="status" aria-live="polite">
      <p className="objective__label">
        Objective <span className="objective__progress">{next < 0 ? 'All missions passed' : `Mission ${next + 1} / ${STATIONS.length}`}</span>
      </p>
      {custom && !here ? (
        <p className="objective__text">
          Drive to <b className="objective__custom">your waypoint</b> <span className="objective__dist" ref={dist} />
          <span className="objective__how">
            <Key action="autodrive" /> autodrive<span className="objective__touch">Auto drives there</span>
          </span>
        </p>
      ) : here ? (
        <p className="objective__text">
          Open <b>{here.title}</b>
          <span className="objective__how">
            <Key action="interact" />
            <span className="objective__touch">tap Open</span>
          </span>
        </p>
      ) : !st ? (
        <p className="objective__text">Free roam: every station visited</p>
      ) : (
        <p className="objective__text">
          Drive to <b>{st.title}</b> <span className="objective__dist" ref={dist} />
          <span className="objective__how">
            <Key action="autodrive" /> autodrive<span className="objective__touch">Auto drives there</span>
          </span>
        </p>
      )}
    </section>
  )
}

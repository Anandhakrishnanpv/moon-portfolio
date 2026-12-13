import { useAchievements, completion } from '../systems/progress/achievements'
import { useGameMenu } from './GameMenu'
import { GPU } from '../app/gpu'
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
import { useOnFoot } from '../systems/player/onFoot'
import { drawWorkersOnRadar } from './workerMap'
import '../styles/hud.css'
import '../styles/mission.css'

/**
 * The radar (bottom left; top left on touch screens), in the manner of an open-world game's: a dark, round
 * map of the ground round you (systems/hud/minimapBake.ts) turned so the camera's view is up, behind a
 * heavy bezel with north marked on its rim. On it, blips: you (a white arrow, the way you face), every
 * station as its own pictogram — white once found, dim until then, the next one gold and pulsing, pinned
 * to the rim when it's beyond the radar's reach — the route to it as a thick gold line, the rover as a
 * vehicle blip while you're on foot, and the twins as vehicles in their colours; under them the worker rovers'
 * lanes and the workers themselves, small dots in their crews' colours (workerMap.ts). Drawn on its own animation
 * frame into a canvas; React only mounts it.
 */
const VIEW_M = 80 // m from the centre to the rim
const CSS = 176 // px across
const GOLD = '#f2c14e' // (the goal: the mission colour)
const PIN = '#c792ff' // (your own map pin)

type Glyph = (g: CanvasRenderingContext2D, s: number) => void
/** Pictograms (drawn about the origin, ~1 unit = s/16 px): one per station, and the vehicles. */
const GLYPHS: Record<string, Glyph> = {
  start: (g, s) => {
    // a flag on a pole
    g.fillRect(-5 * s, -7 * s, 1.6 * s, 14 * s)
    g.beginPath()
    g.moveTo(-3.4 * s, -7 * s)
    g.lineTo(6 * s, -4.2 * s)
    g.lineTo(-3.4 * s, -1.2 * s)
    g.closePath()
    g.fill()
  },
  about: (g, s) => {
    // a person: head and shoulders
    g.beginPath()
    g.arc(0, -3.2 * s, 3 * s, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.moveTo(-6 * s, 7 * s)
    g.quadraticCurveTo(-6 * s, 0.6 * s, 0, 0.6 * s)
    g.quadraticCurveTo(6 * s, 0.6 * s, 6 * s, 7 * s)
    g.closePath()
    g.fill()
  },
  skills: (g, s) => {
    // a lightning bolt
    g.beginPath()
    g.moveTo(1.5 * s, -7.5 * s)
    g.lineTo(-5 * s, 1 * s)
    g.lineTo(-0.5 * s, 1 * s)
    g.lineTo(-2 * s, 7.5 * s)
    g.lineTo(5 * s, -1.5 * s)
    g.lineTo(0.5 * s, -1.5 * s)
    g.closePath()
    g.fill()
  },
  projects: (g, s) => {
    // a 2×2 grid of tiles
    for (const [x, y] of [
      [-6, -6],
      [1, -6],
      [-6, 1],
      [1, 1],
    ])
      g.fillRect(x * s, y * s, 5 * s, 5 * s)
  },
  experience: (g, s) => {
    // a briefcase
    g.fillRect(-7 * s, -3 * s, 14 * s, 9.5 * s)
    g.fillRect(-3 * s, -6.5 * s, 6 * s, 1.6 * s)
    g.fillRect(-3 * s, -6.5 * s, 1.6 * s, 3.5 * s)
    g.fillRect(1.4 * s, -6.5 * s, 1.6 * s, 3.5 * s)
  },
  education: (g, s) => {
    // a mortarboard
    g.beginPath()
    g.moveTo(0, -6 * s)
    g.lineTo(8 * s, -2.2 * s)
    g.lineTo(0, 1.6 * s)
    g.lineTo(-8 * s, -2.2 * s)
    g.closePath()
    g.fill()
    g.fillRect(-4.5 * s, 0, 9 * s, 4.5 * s)
    g.fillRect(6 * s, -2.2 * s, 1.2 * s, 6.5 * s)
  },
  certifications: (g, s) => {
    // a medal: ribbon and disc
    g.beginPath()
    g.moveTo(-4.5 * s, -7.5 * s)
    g.lineTo(-1 * s, -1 * s)
    g.lineTo(1 * s, -1 * s)
    g.lineTo(4.5 * s, -7.5 * s)
    g.lineTo(1.6 * s, -7.5 * s)
    g.lineTo(0, -4 * s)
    g.lineTo(-1.6 * s, -7.5 * s)
    g.closePath()
    g.fill()
    g.beginPath()
    g.arc(0, 3 * s, 4.6 * s, 0, Math.PI * 2)
    g.fill()
  },
  contact: (g, s) => {
    // an envelope, its flap drawn dark
    g.fillRect(-7.5 * s, -5 * s, 15 * s, 10.5 * s)
    const keep = g.strokeStyle
    g.strokeStyle = 'rgba(4, 5, 8, 0.9)'
    g.lineWidth = 1.4 * s
    g.beginPath()
    g.moveTo(-7 * s, -4.5 * s)
    g.lineTo(0, 1 * s)
    g.lineTo(7 * s, -4.5 * s)
    g.stroke()
    g.strokeStyle = keep
  },
  vehicle: (g, s) => {
    // a rover seen from above: a body and six wheels
    g.fillRect(-4 * s, -7 * s, 8 * s, 14 * s)
    for (const y of [-6, 0, 6]) {
      g.fillRect(-7 * s, (y - 1.8) * s, 2.4 * s, 3.6 * s)
      g.fillRect(4.6 * s, (y - 1.8) * s, 2.4 * s, 3.6 * s)
    }
  },
}

/** A blip: the glyph in `fill`, edged dark so it reads over any ground. */
function blip(g: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number, size: number, fill: string, rot = 0) {
  g.save()
  g.translate(x, y)
  if (rot) g.rotate(rot)
  const s = size / 16
  // (the edge: the same glyph drawn dark, nudged round in eight directions)
  g.fillStyle = 'rgba(4, 5, 8, 0.85)'
  for (let a = 0; a < 8; a++) {
    g.save()
    g.translate(Math.cos((a * Math.PI) / 4) * 1.8 * s, Math.sin((a * Math.PI) / 4) * 1.8 * s)
    glyph(g, s)
    g.restore()
  }
  g.fillStyle = fill
  glyph(g, s)
  g.restore()
}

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
    let drawn = 0
    const frame = (now = performance.now()) => {
      raf = requestAnimationFrame(frame)
      // (thirty a second on a phone: its processor has the world to draw)
      if (GPU.mobile && now - drawn < 30) return
      drawn = now
      if (!view.ready) return
      step(view.pos)
      // (redrawn at ~30 Hz: a small map turning slowly needs no more, and it's canvas work every time)
      if (now - lastDraw < 30) return
      lastDraw = now
      const size = c.width,
        BEZ = 6 * dpr,
        R = size / 2 - BEZ - 1 * dpr,
        k = R / VIEW_M // px per metre
      const H = (view.heading * Math.PI) / 180
      const pulse = 0.5 + 0.5 * Math.sin((now - t0) / 260)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, size, size)
      g.save()
      g.translate(size / 2, size / 2)
      g.beginPath()
      g.arc(0, 0, R, 0, Math.PI * 2)
      g.clip()
      g.fillStyle = '#0d1014'
      g.fillRect(-R, -R, 2 * R, 2 * R)
      {
        // The map, turned so the camera looks up the screen; darkened and cooled, the relief kept.
        g.save()
        g.rotate(-H)
        const m = minimap()
        if (m) {
          const dx = tmp.copy(view.pos).sub(m.centre).dot(m.frame.east),
            dz = tmp.dot(m.frame.south)
          g.globalAlpha = 0.85
          g.drawImage(m.canvas, (-HALF - dx) * k, (-HALF - dz) * k, 2 * HALF * k, 2 * HALF * k)
          g.globalAlpha = 1
        }
        g.restore()
        g.globalCompositeOperation = 'multiply'
        g.fillStyle = 'rgb(150, 160, 176)'
        g.fillRect(-R, -R, 2 * R, 2 * R)
        g.globalCompositeOperation = 'source-over'
        // (a gentle darkening toward the rim, as a lens)
        const vg = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R)
        vg.addColorStop(0, 'rgba(0,0,0,0)')
        vg.addColorStop(1, 'rgba(0,0,0,0.42)')
        g.fillStyle = vg
        g.fillRect(-R, -R, 2 * R, 2 * R)
      }
      g.rotate(-H)

      {
        const found = useInteraction.getState().discovered
        const localP = (p: THREE.Vector3) => {
          const d = tmp.copy(p).sub(view.pos)
          return [d.dot(view.frame.east) * k, d.dot(view.frame.south) * k]
        }
        /** A blip's place: on the map, or pinned to its rim. */
        const at = (p: THREE.Vector3, pin: boolean, inset = 10) => {
          let [x, y] = localP(p)
          const r = Math.hypot(x, y)
          const lim = R - inset * dpr
          if (r > lim) {
            if (!pin) return null
            x *= lim / r
            y *= lim / r
          }
          return [x, y]
        }
        const tgt = currentTarget()
        const accent = !tgt ? GOLD : tgt.kind === 'waypoint' ? PIN : tgt.kind === 'gate' ? '#9cc2ff' : GOLD
        // The worker rovers' lanes and the workers (under the rest).
        drawWorkersOnRadar(g, view.pos, VIEW_M * 1.15, localP, dpr)
        // The route: a thick line, cased dark, from you onward to the radar's rim.
        if (tgt) {
          const route = guide.goal === tgt.key ? guide.route : null
          g.lineJoin = g.lineCap = 'round'
          g.beginPath()
          g.moveTo(0, 0)
          if (route) {
            for (let i = guide.at; i < route.points.length; i += 2) {
              const [x, y] = localP(route.points[i])
              g.lineTo(x, y)
              if (Math.hypot(x, y) > R) break
            }
          } else {
            const [x, y] = localP(tgt.pos)
            g.lineTo(x, y)
          }
          g.strokeStyle = 'rgba(4, 5, 8, 0.7)'
          g.lineWidth = 7 * dpr
          g.stroke()
          g.strokeStyle = accent
          g.lineWidth = 4 * dpr
          if (!route) {
            g.setLineDash([6 * dpr, 5 * dpr])
            g.lineDashOffset = (-(now - t0) / 50) * dpr
          }
          g.stroke()
          g.setLineDash([])
        }
        const upright = H // (blips stay upright as the map turns)
        // The stations.
        STATIONS.forEach((s, i) => {
          if (i === tgt?.station) return
          const xy = at(STATION_POS[i], false)
          if (!xy) return
          blip(g, GLYPHS[s.id] ?? GLYPHS.start, xy[0], xy[1], 15 * dpr, found.includes(s.id) ? '#f4f1ea' : 'rgba(200, 204, 212, 0.5)', upright)
        })
        // The twins: vehicles in their colours, the way they face.
        for (const who of ['percy', 'opti', 'vega', 'juno'] as Who[]) {
          const npc = TWIN_NPCS[who]
          if (!npc.ready) continue
          const xy = at(npc.pos, false, 8)
          if (!xy) continue
          blip(g, GLYPHS.vehicle, xy[0], xy[1], 12 * dpr, TWINS[who].dot, Math.atan2(npc.fwd.dot(view.frame.east), -npc.fwd.dot(view.frame.south)))
        }
        // The rover, while you walk: where you left it (pinned to the rim if it's far).
        if (useOnFoot.getState().onFoot) {
          const xy = at(view.roverPos, true, 9)
          if (xy)
            blip(g, GLYPHS.vehicle, xy[0], xy[1], 14 * dpr, '#9cc2ff', Math.atan2(view.roverFwd.dot(view.frame.east), -view.roverFwd.dot(view.frame.south)))
        }
        // The goal: its pictogram in gold, a pulsing ring; pinned to the rim when beyond reach.
        if (tgt) {
          const xy = at(tgt.pos, true, 11)!
          g.strokeStyle = accent
          g.globalAlpha = 0.3 + 0.45 * pulse
          g.lineWidth = 2 * dpr
          g.beginPath()
          g.arc(xy[0], xy[1], (10 + 3 * pulse) * dpr, 0, Math.PI * 2)
          g.stroke()
          g.globalAlpha = 1
          const glyph = tgt.station !== undefined && tgt.station >= 0 ? (GLYPHS[STATIONS[tgt.station].id] ?? null) : null
          if (glyph) blip(g, glyph, xy[0], xy[1], 17 * dpr, accent, upright)
          else {
            g.fillStyle = accent
            g.beginPath()
            g.arc(xy[0], xy[1], 5 * dpr, 0, Math.PI * 2)
            g.fill()
          }
        }
      }
      g.restore()
      // You: a white arrow at the centre, pointing where you face (relative to the view).
      g.setTransform(1, 0, 0, 1, size / 2, size / 2)
      g.save()
      g.rotate(((view.roverHeading - view.heading) * Math.PI) / 180)
      g.fillStyle = '#ffffff'
      g.strokeStyle = 'rgba(4, 5, 8, 0.85)'
      g.lineWidth = 2 * dpr
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(0, -9.5 * dpr)
      g.lineTo(7 * dpr, 7.5 * dpr)
      g.lineTo(0, 3.5 * dpr)
      g.lineTo(-7 * dpr, 7.5 * dpr)
      g.closePath()
      g.stroke()
      g.fill()
      g.restore()
      // The bezel: a heavy dark ring with a fine light edge inside; north on it.
      g.lineWidth = BEZ
      g.strokeStyle = 'rgba(8, 10, 14, 0.92)'
      g.beginPath()
      g.arc(0, 0, R + BEZ / 2, 0, Math.PI * 2)
      g.stroke()
      g.lineWidth = 1 * dpr
      g.strokeStyle = 'rgba(244, 241, 234, 0.22)'
      g.beginPath()
      g.arc(0, 0, R, 0, Math.PI * 2)
      g.stroke()
      const nx = Math.sin(-H) * (R + BEZ / 2),
        ny = -Math.cos(-H) * (R + BEZ / 2)
      g.fillStyle = '#05070a'
      g.strokeStyle = 'rgba(244, 241, 234, 0.35)'
      g.lineWidth = 1 * dpr
      g.beginPath()
      g.arc(nx, ny, 8.5 * dpr, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = '#ffffff'
      g.font = `600 ${10 * dpr}px 'Geist Variable', ui-sans-serif, sans-serif`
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
        <span className="objective__kicker">Objective</span>{' '}
        <span className="objective__progress">
          {next < 0 ? (
            'All missions passed'
          ) : (
            <>
              Mission <b>{String(next + 1).padStart(2, '0')}</b> / {String(STATIONS.length).padStart(2, '0')}
            </>
          )}
        </span>
      </p>
      <Goal />
      {custom && !here ? (
        <p className="objective__text" key="custom">
          Drive to <b className="objective__custom">your waypoint</b> <span className="objective__dist" ref={dist} />
          <span className="objective__how">
            <Key action="autodrive" /> <span className="objective__desk">autodrive</span>
            <span className="objective__touch">Auto drives there</span>
          </span>
        </p>
      ) : here ? (
        <p className="objective__text" key={`open-${here.id}`}>
          Open and read <b>{here.title}</b>
          <span className="objective__how">
            <Key action="interact" />
            <span className="objective__touch">tap Open</span>
          </span>
        </p>
      ) : !st ? (
        <p className="objective__text" key="free">
          Free roam: every station visited
        </p>
      ) : (
        <p className="objective__text" key={`go-${st.id}`}>
          Drive to <b>{st.title}</b> <span className="objective__dist" ref={dist} />
          <span className="objective__how">
            <Key action="autodrive" /> <span className="objective__desk">autodrive</span>
            <span className="objective__touch">Auto drives there</span>
          </span>
        </p>
      )}
    </section>
  )
}

/** The goal, under the objective: the signals reached, the completion, and where the rest lives (Esc). */
function Goal() {
  // (missions done: stations opened and read)
  const signals = useWaypoint((s) => s.reached.length)
  const pct = useAchievements((s) => completion(s.earned))
  return (
    <button type="button" className="objective__goal" onClick={() => useGameMenu.getState().set(true, 'progress')} title="Progress (Esc)">
      <span className="objective__bar" aria-hidden="true">
        {STATIONS.map((st, i) => (
          <i key={st.id} className={i < signals ? 'is-on' : undefined} />
        ))}
      </span>
      <b>
        {signals}/{STATIONS.length}
      </b>
      done · <b>{pct}%</b> complete <kbd className="objective__esc">Esc</kbd>
    </button>
  )
}

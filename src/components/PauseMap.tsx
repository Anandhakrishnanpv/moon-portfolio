import { useEffect, useRef, useState } from 'react'
import { flag } from '../stores/profileFlags'
import { FINDS } from '../content/finds'
import { useFinds } from '../systems/collect/finds'
import { CRACK, VILLAGES } from '../content/villages'
import { SIDE_MISSIONS } from '../content/missions'
import { useSide } from '../systems/missions/side'
import { CAVE_CHART } from '../experience/world/cavePlace'
import { racers } from '../systems/crowd/racers'
import { minis } from '../systems/crowd/minis'
import { Journal } from './Journal'
import { nextTurn } from '../experience/world/daynight'
import { useThree } from '@react-three/fiber'
import { STATIONS } from '../content/stations'
import { STATION_POS } from '../experience/stations/stationPlace'
import { chartPoint } from '../experience/world/planet'
import { controls } from '../systems/input/controls'
import { noteInput } from '../systems/input/device'
import { useInteraction } from '../systems/interaction/interaction'
import { view } from '../systems/interaction/view'
import { bakeMap, MAP_RADIUS, mapPicture, toChart, useMap } from '../systems/map/pauseMap'
import { guide, planRouteNow } from '../systems/route/guide'
import { currentTarget, useCustomWaypoint } from '../systems/route/target'
import { useReveal } from '../stores/reveal'
import { STUNT_JUMPS } from '../content/stunts'
import { COURSES, medalFor } from '../content/trials'
import { useTrials } from '../systems/trials/trials'
const SHOW_TRIALS = false
import { useStunts } from '../systems/stunts/stunts'
import { PATCHES } from '../content/patches'
import { usePatches } from '../systems/collect/patches'
import { resetFrameClock } from '../app/frameClockState'
import { useTouchDevice, waitingToTurn } from '../systems/input/touchDevice'
import { Key } from './Key'
import { drawWorkersOnMap, workersOnTheRoad } from './workerMap'
import { fleet } from '../systems/workers/fleet'
import '../styles/pausemap.css'

/**
 * The pause map (Tab, or Menu on a controller), as in an open-world game: the game pauses (no frames drawn
 * behind it) and the whole little moon is laid out — every station with its name (visited ones cyan, the
 * next one gold), the rover, the planned route, the worker rovers' lanes with their traffic flowing and the
 * workers themselves (workerMap.ts) — and a waypoint can be set anywhere: click (or move the
 * cursor with the left stick and press A); the route guide, marker, minimap and autodrive then lead there
 * (systems/route/target.ts). Click it again, right-click or X to clear it. Drag or the right stick to pan,
 * the wheel or the triggers to zoom. Esc, Tab, B or Menu to go back.
 *
 * The picture is baked once in a worker soon after the game starts (systems/map/pauseMap.ts).
 */
const MIN_SCALE = 0.6 // px per metre (the whole moon)
const MAX_SCALE = 6

/** The map of the surface. */
/** m:ss */
const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function PauseMap() {
  return (
    <>
      <SurfaceMap />
    </>
  )
}
function SurfaceMap({ hidden = false }: { hidden?: boolean }) {
  const open = useMap((s) => s.open)
  const stage = useReveal((s) => s.stage)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [, setBaked] = useState(0)

  // Bake the picture a little after the world is handed over (in a worker: no cost to the game).
  useEffect(() => {
    if (stage !== 'done') return
    const t = setTimeout(() => bakeMap(() => setBaked((n) => n + 1)), 1500)
    return () => clearTimeout(t)
  }, [stage])

  // Open and close.
  useEffect(
    () =>
      controls.onPress((a) => {
        const m = useMap.getState()
        if (a === 'map') {
          if (!m.open && (useReveal.getState().stage !== 'done' || useInteraction.getState().open)) return
          m.set(!m.open)
        } else if (a === 'exit' && m.open) m.set(false)
      }),
    [],
  )
  useEffect(() => {
    controls.setLock('map', open)
    document.body.classList.toggle('is-map', open)
    if (open) {
      if (document.pointerLockElement) document.exitPointerLock()
      bakeMap(() => setBaked((n) => n + 1))
    }
  }, [open])

  // The map itself: drawn on its own animation frame while open.
  useEffect(() => {
    if (!open || hidden) return
    const c = canvas.current!
    const g = c.getContext('2d')!
    const dpr = Math.min(2, devicePixelRatio || 1)
    const me = view.ready ? toChart(view.pos) : [0, 0]
    const st = {
      cx: me[0],
      cz: me[1],
      scale: 2.2,
      mx: -1,
      my: -1,
      drag: null as null | { x: number; y: number; cx: number; cz: number; moved: boolean },
      padCursor: false,
    }
    const pad = { buttons: [] as boolean[] }
    const fingers = new Map<number, { x: number; y: number }>()
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }
    const resize = () => {
      c.width = Math.round(innerWidth * dpr)
      c.height = Math.round(innerHeight * dpr)
    }
    resize()
    addEventListener('resize', resize)
    const toScreen = (x: number, z: number) => [(x - st.cx) * st.scale + innerWidth / 2, (z - st.cz) * st.scale + innerHeight / 2]
    const toMap = (sx: number, sy: number) => [(sx - innerWidth / 2) / st.scale + st.cx, (sy - innerHeight / 2) / st.scale + st.cz]
    const clampView = () => {
      st.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, st.scale))
      const lim = MAP_RADIUS
      st.cx = Math.max(-lim, Math.min(lim, st.cx))
      st.cz = Math.max(-lim, Math.min(lim, st.cz))
    }
    const setWaypointAt = (sx: number, sy: number) => {
      const [x, z] = toMap(sx, sy)
      if (Math.hypot(x, z) > MAP_RADIUS - 2) return
      const w = useCustomWaypoint.getState()
      // Clicking the waypoint again clears it.
      if (w.point) {
        const [wx, wz] = toChart(w.point)
        const [px, py] = toScreen(wx, wz)
        if (Math.hypot(px - sx, py - sy) < (matchMedia('(pointer: coarse)').matches ? 28 : 16)) return w.set(null)
      }
      w.set(chartPoint(x, z))
      const t = currentTarget()
      if (t && view.ready) planRouteNow(view.pos, t)
    }

    const onDown = (e: PointerEvent) => {
      st.padCursor = false
      if (e.button === 2) return useCustomWaypoint.getState().set(null)
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      st.drag = fingers.size > 1 ? null : { x: e.clientX, y: e.clientY, cx: st.cx, cz: st.cz, moved: false } // (two fingers: a pinch)
      c.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId)
      if (f && fingers.size === 2) {
        const a = spread()
        f.x = e.clientX
        f.y = e.clientY
        const b = spread()
        // (what's between the fingers stays between them)
        const [x, z] = toMap(a.x, a.y)
        st.scale *= b.d / a.d
        clampView()
        st.cx = x - (b.x - innerWidth / 2) / st.scale
        st.cz = z - (b.y - innerHeight / 2) / st.scale
        clampView()
        return
      }
      if (e.pointerType !== 'touch') {
        st.mx = e.clientX
        st.my = e.clientY
      }
      st.padCursor = false
      const d = st.drag
      if (!d) return
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > (e.pointerType === 'touch' ? 10 : 5)) d.moved = true
      st.cx = d.cx - (e.clientX - d.x) / st.scale
      st.cz = d.cz - (e.clientY - d.y) / st.scale
      clampView()
    }
    const onUp = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      const d = st.drag
      st.drag = null
      if (d && !d.moved) setWaypointAt(e.clientX, e.clientY)
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      // Zoom about the pointer: the point under it stays put.
      const [x, z] = toMap(e.clientX, e.clientY)
      st.scale *= Math.exp(-e.deltaY * 0.0015)
      clampView()
      st.cx = x - (e.clientX - innerWidth / 2) / st.scale
      st.cz = z - (e.clientY - innerHeight / 2) / st.scale
      clampView()
    }
    const onCancel = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      st.drag = null
    }
    const noMenu = (e: Event) => e.preventDefault()
    c.addEventListener('pointerdown', onDown)
    c.addEventListener('pointermove', onMove)
    c.addEventListener('pointerup', onUp)
    c.addEventListener('pointercancel', onCancel)
    c.addEventListener('wheel', onWheel, { passive: false })
    c.addEventListener('contextmenu', noMenu)

    let raf = 0,
      last = performance.now()
    const t0 = last
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // The controller (the game's own polling is paused with it).
      const gp = Array.from(navigator.getGamepads?.() ?? []).find((p) => p && p.connected)
      if (gp) {
        const ax = (i: number) => (Math.abs(gp.axes[i] ?? 0) > 0.15 ? (gp.axes[i] ?? 0) : 0)
        const btn = (i: number) => (gp.buttons[i]?.value ?? 0) > 0.5
        const edge = (i: number) => {
          const down = btn(i),
            was = pad.buttons[i]
          pad.buttons[i] = down
          return down && !was
        }
        if (ax(0) || ax(1)) {
          if (!st.padCursor) {
            st.mx = innerWidth / 2
            st.my = innerHeight / 2
          }
          st.padCursor = true
          noteInput('gamepad')
          st.mx = Math.max(20, Math.min(innerWidth - 20, st.mx + ax(0) * 520 * dt))
          st.my = Math.max(20, Math.min(innerHeight - 20, st.my + ax(1) * 520 * dt))
        }
        // Near the screen's edge the cursor pushes the map along; the right stick pans it too.
        const push = (v: number, lo: number, hi: number) => (v < lo ? (v - lo) / lo : v > hi ? (v - hi) / lo : 0)
        if (st.padCursor) {
          st.cx += ((push(st.mx, 80, innerWidth - 80) * 300 * dt) / st.scale) * 2
          st.cz += ((push(st.my, 80, innerHeight - 80) * 300 * dt) / st.scale) * 2
        }
        st.cx += (ax(2) * 600 * dt) / st.scale
        st.cz += (ax(3) * 600 * dt) / st.scale
        const zoom = (gp.buttons[7]?.value ?? 0) - (gp.buttons[6]?.value ?? 0)
        if (Math.abs(zoom) > 0.05) st.scale *= Math.exp(zoom * 2.2 * dt)
        clampView()
        if (edge(0)) setWaypointAt(st.padCursor ? st.mx : innerWidth / 2, st.padCursor ? st.my : innerHeight / 2)
        if (edge(2)) useCustomWaypoint.getState().set(null)
        const back = edge(1),
          menu = edge(9)
        if (back || menu) useMap.getState().set(false)
      }
      draw(now - t0)
    }

    const draw = (t: number) => {
      const W = innerWidth,
        H = innerHeight
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.fillStyle = '#0a0c12'
      g.fillRect(0, 0, W, H)
      const pic = mapPicture()
      if (pic) {
        const [x0, y0] = toScreen(-MAP_RADIUS, -MAP_RADIUS)
        g.imageSmoothingQuality = 'high'
        g.drawImage(pic, x0, y0, 2 * MAP_RADIUS * st.scale, 2 * MAP_RADIUS * st.scale)
      }
      // A faint grid every 50 m.
      g.strokeStyle = 'rgba(233, 236, 242, 0.05)'
      g.lineWidth = 1
      const step = 50
      const [ax0, az0] = toMap(0, 0),
        [ax1, az1] = toMap(W, H)
      g.beginPath()
      for (let x = Math.ceil(ax0 / step) * step; x < ax1; x += step) {
        const [sx] = toScreen(x, 0)
        g.moveTo(sx, 0)
        g.lineTo(sx, H)
      }
      for (let z = Math.ceil(az0 / step) * step; z < az1; z += step) {
        const [, sy] = toScreen(0, z)
        g.moveTo(0, sy)
        g.lineTo(W, sy)
      }
      g.stroke()

      // The worker rovers: their lanes, the traffic on them, the rovers.
      drawWorkersOnMap(g, toScreen, st.scale, t)
      const tgt = currentTarget()
      const accent = !tgt ? '#ffd27a' : tgt.kind === 'waypoint' ? '#ff5fd2' : tgt.kind === 'gate' ? '#52e0ff' : '#ffd27a'
      // The planned route.
      const r = tgt && guide.goal === tgt.key ? guide.route : null
      if (r) {
        g.lineJoin = g.lineCap = 'round'
        g.beginPath()
        for (let i = guide.at; i < r.points.length; i += 2) {
          const [x, z] = toChart(r.points[i])
          const [sx, sy] = toScreen(x, z)
          if (i === guide.at) g.moveTo(sx, sy)
          else g.lineTo(sx, sy)
        }
        const [ex, ez] = toChart(r.points[r.points.length - 1])
        const [esx, esy] = toScreen(ex, ez)
        g.lineTo(esx, esy)
        g.strokeStyle = 'rgba(10, 12, 18, 0.7)'
        g.lineWidth = 7
        g.stroke()
        g.strokeStyle = accent
        g.lineWidth = 4
        g.stroke()
      }
      // Stations.
      const found = useInteraction.getState().discovered
      g.textAlign = 'left'
      g.textBaseline = 'middle'
      STATIONS.forEach((s, i) => {
        const [x, z] = toChart(STATION_POS[i])
        const [sx, sy] = toScreen(x, z)
        const next = tgt?.station === i
        const visited = found.includes(s.id)
        const col = next ? '#ffd27a' : visited ? '#52d1ff' : '#e9ecf2'
        if (next) {
          const pulse = 0.5 + 0.5 * Math.sin(t / 260)
          g.strokeStyle = col
          g.globalAlpha = 0.3 + 0.4 * pulse
          g.lineWidth = 2
          g.beginPath()
          g.arc(sx, sy, 13 + 4 * pulse, 0, Math.PI * 2)
          g.stroke()
          g.globalAlpha = 1
        }
        g.fillStyle = 'rgba(10, 12, 18, 0.75)'
        g.beginPath()
        g.arc(sx, sy, 9, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = col
        g.beginPath()
        g.arc(sx, sy, 6, 0, Math.PI * 2)
        g.fill()
        g.font = `700 ${next ? 13 : 12}px ui-sans-serif, system-ui, 'Segoe UI', sans-serif`
        g.lineWidth = 3
        g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
        const label = s.id === 'start' ? 'Lander' : s.title
        g.strokeText(label, sx + 14, sy)
        g.fillStyle = col
        g.fillText(label, sx + 14, sy)
      })
      // Stunt ramps: an orange chevron pointing the way to jump, gold once done.
      const done = useStunts.getState().done
      STUNT_JUMPS.forEach((j) => {
        const [sx, sy] = toScreen(j.x, j.z)
        const ok = done.includes(j.id)
        g.save()
        g.translate(sx, sy)
        g.rotate(-j.heading)
        g.fillStyle = ok ? '#ffd27a' : '#ff9a3c'
        g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(9, 0)
        g.lineTo(-6, -7)
        g.lineTo(-2, 0)
        g.lineTo(-6, 7)
        g.closePath()
        g.stroke()
        g.fill()
        g.restore()
        if (st.scale > 1.6) {
          g.font = "600 11px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
          g.lineWidth = 3
          g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
          g.strokeText(j.name, sx + 12, sy + 12)
          g.fillStyle = ok ? '#ffd27a' : '#ffb877'
          g.fillText(j.name, sx + 12, sy + 12)
        }
      })
      // Mission patches: a gold coin where each one waits; a dim one with a tick once picked up.
      const got = usePatches.getState().found
      PATCHES.forEach(([x, z], i) => {
        const [sx, sy] = toScreen(x, z)
        const ok = got.includes(i)
        g.fillStyle = 'rgba(10, 12, 18, 0.8)'
        g.beginPath()
        g.arc(sx, sy, 8, 0, Math.PI * 2)
        g.fill()
        g.globalAlpha = ok ? 0.45 : 1
        g.fillStyle = '#e4ac4c'
        g.beginPath()
        g.arc(sx, sy, 6, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#ffd27a'
        g.beginPath()
        g.arc(sx - 1.2, sy - 1.2, 3.2, 0, Math.PI * 2)
        g.fill()
        g.globalAlpha = 1
        if (ok) {
          g.strokeStyle = '#0a0c12'
          g.lineWidth = 2
          g.beginPath()
          g.moveTo(sx - 3, sy)
          g.lineTo(sx - 0.8, sy + 2.4)
          g.lineTo(sx + 3.4, sy - 2.6)
          g.stroke()
        } else if (st.scale > 1.6) {
          g.font = "600 11px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
          g.lineWidth = 3
          g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
          g.strokeText('Patch', sx + 11, sy)
          g.fillStyle = '#ffd27a'
          g.fillText('Patch', sx + 11, sy)
        }
      })
      // The places to find (content/finds.ts): a white square, its name once found.
      const seen = useFinds.getState().found
      for (const f of FINDS) {
        const [sx, sy] = toScreen(f.x, f.z)
        const ok = seen.includes(f.id)
        g.fillStyle = 'rgba(10, 12, 18, 0.8)'
        g.fillRect(sx - 7, sy - 7, 14, 14)
        g.fillStyle = ok ? '#ffd27a' : '#f2f5fa'
        g.fillRect(sx - 4.5, sy - 4.5, 9, 9)
        g.font = "600 11px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
        g.lineWidth = 3
        g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
        const name = ok ? f.name : 'Unexplored'
        g.strokeText(name, sx + 12, sy)
        g.fillStyle = ok ? '#ffd27a' : '#f2f5fa'
        g.fillText(name, sx + 12, sy)
      }
      // The way down to the Deep: the cave's mouth in its crater (a cyan triangle, pointing down).
      {
        const [mx, my] = toScreen(CAVE_CHART.x, CAVE_CHART.z)
        g.fillStyle = 'rgba(10, 12, 18, 0.75)'
        g.beginPath()
        g.arc(mx, my, 9, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = '#52e0ff'
        g.beginPath()
        g.moveTo(mx - 5, my - 3)
        g.lineTo(mx + 5, my - 3)
        g.lineTo(mx, my + 5)
        g.fill()
        g.font = "600 11px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
        g.lineWidth = 3
        g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
        g.strokeText('The Deep (lift)', mx + 13, my)
        g.fillStyle = '#9feeff'
        g.fillText('The Deep (lift)', mx + 13, my)
      }
      // The mini workers' villages (a ring in the village's colour, its name; a gold badge with the count of side
      // missions still to take there) and the Crack (a red mark); and what's on: the racers going round, and at
      // night the procession on its way (a dot each).
      if (!flag('nominis')) {
        const side = useSide.getState()
        g.font = "600 11px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
        for (const v of VILLAGES) {
          const [sx, sy] = toScreen(v.x, v.z)
          g.fillStyle = 'rgba(10, 12, 18, 0.6)'
          g.beginPath()
          g.arc(sx, sy, 8, 0, Math.PI * 2)
          g.fill()
          g.lineWidth = 2.5
          g.strokeStyle = v.colour
          g.beginPath()
          g.arc(sx, sy, 6, 0, Math.PI * 2)
          g.stroke()
          g.lineWidth = 3
          g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
          g.strokeText(v.name, sx + 12, sy)
          g.fillStyle = '#d8dde6'
          g.fillText(v.name, sx + 12, sy)
          const open = SIDE_MISSIONS.filter((m) => m.v === v.id && !side.done.includes(m.n) && side.active !== m.n).length
          if (open > 0) {
            const bx = sx + 7,
              by = sy - 8
            g.fillStyle = '#ffd27a'
            g.beginPath()
            g.arc(bx, by, 6, 0, Math.PI * 2)
            g.fill()
            g.fillStyle = '#14161c'
            g.font = "700 9px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
            g.textAlign = 'center'
            g.fillText(String(open), bx, by + 0.5)
            g.textAlign = 'left'
            g.font = "600 11px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
          }
        }
        // the racers (white) and the procession to the Crack (red), where they are now
        g.fillStyle = '#ffffff'
        for (const m of racers) {
          const [x, z] = toChart(m.pos)
          const [px, py] = toScreen(x, z)
          g.beginPath()
          g.arc(px, py, 2.5, 0, Math.PI * 2)
          g.fill()
        }
        if (racers.length) {
          const [x, z] = toChart(racers[0].pos)
          const [px, py] = toScreen(x, z)
          g.lineWidth = 3
          g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
          g.strokeText('Race', px + 7, py)
          g.fillStyle = '#ffffff'
          g.fillText('Race', px + 7, py)
        }
        g.fillStyle = '#ff6a5a'
        for (const m of minis) {
          if (m.act !== 'ritual' || m.line === -2 || m.line < 10) continue
          const [x, z] = toChart(m.pos)
          const [px, py] = toScreen(x, z)
          g.fillRect(px - 1, py - 1, 2, 2)
        }
        const [cx, cy] = toScreen(CRACK.x, CRACK.z)
        g.fillStyle = '#d23a2c'
        g.beginPath()
        g.moveTo(cx, cy - 6)
        g.lineTo(cx + 5, cy)
        g.lineTo(cx, cy + 6)
        g.lineTo(cx - 5, cy)
        g.fill()
        g.lineWidth = 3
        g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
        g.strokeText('The Crack (temple)', cx + 9, cy)
        g.fillStyle = '#ff8a7a'
        g.fillText('The Crack (temple)', cx + 9, cy)
      }
      // Time-trial starts: a cyan ring with the course's name (a medal's colour once one is won).
      const tb = useTrials.getState().best
      // (the time trials are off for now: 2026-11-22)
      if (SHOW_TRIALS)
        COURSES.forEach((c) => {
          const [sx, sy] = toScreen(c.gates[0][0], c.gates[0][1])
          const b = tb[c.id]
          const m = b ? medalFor(c, b.time) : null
          const col = m === 'gold' ? '#ffcf6b' : m === 'silver' ? '#d6dbe2' : m === 'bronze' ? '#d08b54' : '#52e0ff'
          g.lineWidth = 3
          g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
          g.beginPath()
          g.arc(sx, sy, 8, 0, Math.PI * 2)
          g.stroke()
          g.strokeStyle = col
          g.lineWidth = 2.5
          g.beginPath()
          g.arc(sx, sy, 8, 0, Math.PI * 2)
          g.stroke()
          g.beginPath()
          g.moveTo(sx, sy)
          g.lineTo(sx, sy - 5)
          g.stroke()
          if (st.scale > 1.2) {
            g.font = "600 11px ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
            g.lineWidth = 3
            g.strokeStyle = 'rgba(10, 12, 18, 0.85)'
            g.strokeText(c.name, sx + 12, sy - 10)
            g.fillStyle = col
            g.fillText(c.name, sx + 12, sy - 10)
          }
        })
      // The map waypoint.
      const w = useCustomWaypoint.getState().point
      if (w) {
        const [x, z] = toChart(w)
        const [sx, sy] = toScreen(x, z)
        g.save()
        g.translate(sx, sy)
        g.fillStyle = '#ff5fd2'
        g.strokeStyle = 'rgba(10, 12, 18, 0.8)'
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(0, 0)
        g.bezierCurveTo(-9, -12, -9, -24, 0, -24)
        g.bezierCurveTo(9, -24, 9, -12, 0, 0)
        g.fill()
        g.stroke()
        g.fillStyle = '#fff'
        g.beginPath()
        g.arc(0, -16, 3.2, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
      // The player.
      if (view.ready) {
        const [x, z] = toChart(view.pos)
        const [sx, sy] = toScreen(x, z)
        g.save()
        g.translate(sx, sy)
        g.rotate((view.roverHeading * Math.PI) / 180)
        g.fillStyle = '#ffffff'
        g.strokeStyle = 'rgba(0, 0, 0, 0.6)'
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(0, -12)
        g.lineTo(9, 9)
        g.lineTo(0, 4.5)
        g.lineTo(-9, 9)
        g.closePath()
        g.fill()
        g.stroke()
        g.restore()
      }
      // The cursor.
      if (st.mx >= 0) {
        g.strokeStyle = 'rgba(255, 255, 255, 0.85)'
        g.lineWidth = 1.5
        g.beginPath()
        g.arc(st.mx, st.my, 10, 0, Math.PI * 2)
        g.moveTo(st.mx - 16, st.my)
        g.lineTo(st.mx - 6, st.my)
        g.moveTo(st.mx + 6, st.my)
        g.lineTo(st.mx + 16, st.my)
        g.moveTo(st.mx, st.my - 16)
        g.lineTo(st.mx, st.my - 6)
        g.moveTo(st.mx, st.my + 6)
        g.lineTo(st.mx, st.my + 16)
        g.stroke()
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
      c.removeEventListener('pointerdown', onDown)
      c.removeEventListener('pointermove', onMove)
      c.removeEventListener('pointerup', onUp)
      c.removeEventListener('pointercancel', onCancel)
      c.removeEventListener('wheel', onWheel)
      c.removeEventListener('contextmenu', noMenu)
    }
  }, [open, hidden])

  if (!open || hidden) return null
  const custom = useCustomWaypoint.getState().point
  return (
    <div className="pmap" role="dialog" aria-label="Map">
      <canvas ref={canvas} className="pmap__canvas" />
      <header className="pmap__head">
        <p className="pmap__title">Map</p>
        <p className="pmap__sub">The little moon · 1.2 km round</p>
        <p className="pmap__stats">
          <span>
            Stunt jumps{' '}
            <b>
              {useStunts.getState().done.length} / {STUNT_JUMPS.length}
            </b>
          </span>
          {fleet.length > 0 && (
            <span>
              Workers on the road{' '}
              <b>
                {workersOnTheRoad()} / {fleet.length}
              </b>
            </span>
          )}
          <span>
            {nextTurn().what} in <b>{clockText(nextTurn().s)}</b>
          </span>
          <span>
            Mission patches{' '}
            <b>
              {usePatches.getState().found.length} / {PATCHES.length}
            </b>
          </span>
        </p>
      </header>
      <ul className="pmap__legend" aria-hidden="true">
        <li>
          <i className="pmap__dot pmap__dot--next" /> Next station
        </li>
        <li>
          <i className="pmap__dot pmap__dot--seen" /> Visited
        </li>
        <li>
          <i className="pmap__dot" /> Not yet visited
        </li>
        <li>
          <i className="pmap__dot pmap__dot--wp" /> Your waypoint
        </li>
        <li>
          <i className="pmap__dot pmap__dot--jump" /> Stunt jump
        </li>
        <li>
          <i className="pmap__dot pmap__dot--patch" /> Mission patch
        </li>
        <li>
          <i className="pmap__dot pmap__dot--find" /> Place to explore
        </li>
        <li>
          <i className="pmap__dot pmap__dot--village" /> Village · <b className="pmap__badge">2</b> side missions
        </li>
        <li>
          <i className="pmap__dot pmap__dot--deep" /> The Deep (cave lift)
        </li>
        <li>
          <i className="pmap__dot pmap__dot--crack" /> The Crack (temple)
        </li>
        <li>
          <i className="pmap__dot pmap__dot--race" /> Racers · <i className="pmap__dot pmap__dot--walk" /> the night's procession
        </li>
        {fleet.length > 0 && (
          <li>
            <i className="pmap__lane" /> Worker lanes · traffic
          </li>
        )}
      </ul>
      <Journal />
      <p className="pmap__touch">Tap to set a waypoint, tap it again to clear. Pinch to zoom.</p>
      <button type="button" className="pmap__close" aria-label="Close map" onClick={() => useMap.getState().set(false)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7l10 10M17 7L7 17" />
        </svg>
      </button>
      <footer className="pmap__keys">
        <span>
          <span className="pmap__pad">
            <Key action="interact" />
          </span>
          <span className="pmap__mouse">Click</span> {custom ? 'Move waypoint' : 'Set waypoint'}
        </span>
        <span>
          <span className="pmap__pad">
            <Key action="brake" />
          </span>
          <span className="pmap__mouse">Right-click</span> Clear
        </span>
        <span>
          <span className="pmap__pad">
            <Key action="look" /> <Key action="throttle" />
          </span>
          <span className="pmap__mouse">Drag · Wheel</span> Pan · Zoom
        </span>
        <span>
          <Key action="exit" /> Back
        </span>
      </footer>
      {!mapPicture() && <p className="pmap__loading">Drawing the map…</p>}
    </div>
  )
}

/**
 * In the scene: when the game resumes from the pause map, the clock starts again from now — not with the
 * whole pause as one frame's time step.
 */
export function PauseClock() {
  const clock = useThree((s) => s.clock)
  const open = useMap((s) => s.open)
  const turn = useTouchDevice(waitingToTurn) // (the phone held upright pauses it too: Game.tsx)
  useEffect(() => {
    if (!open && !turn) {
      resetFrameClock()
      clock.getDelta()
    }
  }, [open, turn, clock])
  return null
}

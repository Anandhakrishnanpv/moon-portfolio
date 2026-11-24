import { useEffect, useRef, useState } from 'react'
import { controls } from '../systems/input/controls'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { useDrive } from '../stores/drive'
import { STATIONS } from '../content/stations'
import { flag } from '../stores/profileFlags'
import { useOnFoot } from '../systems/player/onFoot'
import { useTech } from '../experience/inner/tech'
import '../styles/touch.css'

/**
 * Touch controls, on phones and tablets (a coarse pointer; `?x=touch` forces them for testing):
 *  - the left part of the screen is a thumb stick: it appears where the thumb lands and drives
 *    (forward/back and steer, analogue) as it's pushed, up to a 56 px reach;
 *  - dragging anywhere else looks around (the camera orbit);
 *  - buttons on the right: Brake and Turbo (held), Auto (autodrive to the next station), Get out / Get in
 *    (walk as the astronaut: Turbo becomes Run), and Open when a station is in reach.
 * Everything goes through the same `controls` the keyboard and gamepad use (systems/input/controls.ts).
 * Shown once the world is handed over and while no station panel is open; released when hidden.
 */
const REACH = 56 // px: the stick's full deflection
const DEAD = 0.1

/** Keeps a finger's moves on the control it started on (can throw if the pointer is already gone). */
const capture = (e: React.PointerEvent) => {
  try {
    e.currentTarget.setPointerCapture(e.pointerId)
  } catch {
    // (the moves still arrive while the finger stays over the control)
  }
}

const coarse = () => typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || flag('touch'))

export function TouchControls() {
  const [touchDevice, setTouchDevice] = useState(coarse)
  const stage = useReveal((s) => s.stage)
  const open = useInteraction((s) => s.open)
  const nearby = useInteraction((s) => s.nearby)
  const auto = useAutodrive((s) => s.on)
  const driven = useDrive((s) => s.driven)
  const onFoot = useOnFoot((s) => s.onFoot)
  const machine = useTech((s) => s.near)
  const knob = useRef<HTMLDivElement>(null)
  const base = useRef<HTMLDivElement>(null)
  const stick = useRef<{ id: number; x: number; y: number } | null>(null)
  const look = useRef<{ id: number; x: number; y: number } | null>(null)

  useEffect(() => {
    const m = matchMedia('(pointer: coarse)')
    const on = () => setTouchDevice(coarse())
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    document.body.classList.toggle('is-touch', touchDevice)
  }, [touchDevice])

  const shown = touchDevice && stage === 'done' && !open
  useEffect(() => {
    if (!shown) {
      controls.touch.release()
      stick.current = look.current = null
    }
  }, [shown])
  if (!shown) return null

  const st = STATIONS.find((s) => s.id === nearby)
  const placeStick = (x: number, y: number, kx: number, ky: number) => {
    if (base.current) {
      base.current.style.transform = `translate(${x}px, ${y}px)`
      base.current.classList.toggle('is-on', stick.current !== null)
    }
    if (knob.current) knob.current.style.transform = `translate(${kx}px, ${ky}px)`
  }
  const hold = (what: 'turbo' | 'brake') => ({
    onPointerDown: (e: React.PointerEvent) => {
      capture(e)
      controls.touch.hold(what, true)
    },
    onPointerUp: () => controls.touch.hold(what, false),
    onPointerCancel: () => controls.touch.hold(what, false),
  })

  return (
    <div className="touch" aria-label="Touch controls">
      {/* Look: drags anywhere not on a control. */}
      <div
        className="touch__look"
        onPointerDown={(e) => {
          capture(e)
          look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          const l = look.current
          if (!l || l.id !== e.pointerId) return
          controls.touch.look(e.clientX - l.x, e.clientY - l.y)
          l.x = e.clientX
          l.y = e.clientY
        }}
        onPointerUp={() => (look.current = null)}
        onPointerCancel={() => (look.current = null)}
      />
      {/* The stick's zone: the lower left of the screen. */}
      <div
        className="touch__stickzone"
        onPointerDown={(e) => {
          capture(e)
          const r = e.currentTarget.getBoundingClientRect()
          stick.current = { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top }
          placeStick(stick.current.x, stick.current.y, 0, 0)
        }}
        onPointerMove={(e) => {
          const s = stick.current
          if (!s || s.id !== e.pointerId) return
          const r = e.currentTarget.getBoundingClientRect()
          let dx = e.clientX - r.left - s.x,
            dy = e.clientY - r.top - s.y
          const d = Math.hypot(dx, dy)
          if (d > REACH) {
            dx *= REACH / d
            dy *= REACH / d
          }
          placeStick(s.x, s.y, dx, dy)
          const ax = dx / REACH,
            ay = dy / REACH
          const shape = (v: number) => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * ((Math.abs(v) - DEAD) / (1 - DEAD)))
          controls.touch.stick(-shape(ay), -shape(ax))
        }}
        onPointerUp={() => {
          stick.current = null
          controls.touch.stick(0, 0)
          placeStick(-999, -999, 0, 0)
        }}
        onPointerCancel={() => {
          stick.current = null
          controls.touch.stick(0, 0)
          placeStick(-999, -999, 0, 0)
        }}
      >
        <div ref={base} className="touch__stick" style={{ transform: 'translate(-999px, -999px)' }}>
          <div ref={knob} className="touch__knob" />
        </div>
        {!driven && <p className="touch__hint">Drag here to drive · drag elsewhere to look</p>}
      </div>
      <div className="touch__buttons">
        {!st && machine && (
          <button type="button" className="touch__btn touch__btn--open" onClick={() => controls.touch.press('interact')}>
            Work the machine
          </button>
        )}
        {st && (
          <button type="button" className="touch__btn touch__btn--open" onClick={() => controls.touch.press('interact')}>
            Open {st.title}
          </button>
        )}
        <button type="button" className="touch__btn" onClick={() => controls.touch.press('vehicle')}>
          {onFoot ? 'Get in' : 'Get out'}
        </button>
        {!onFoot && (
          <button type="button" className={`touch__btn${auto ? ' is-on' : ''}`} aria-pressed={auto} onClick={() => controls.touch.press('autodrive')}>
            Auto
          </button>
        )}
        <button type="button" className="touch__btn" {...hold('turbo')}>
          {onFoot ? 'Run' : 'Turbo'}
        </button>
        {!onFoot && (
          <button type="button" className="touch__btn" {...hold('brake')}>
            Brake
          </button>
        )}
      </div>
    </div>
  )
}

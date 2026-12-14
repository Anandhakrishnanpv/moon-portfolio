import { useEffect, useRef, useState, type ReactNode } from 'react'
import { controls, type PressAction } from '../systems/input/controls'
import { canFullscreen, toggleFullscreen, useTouchDevice } from '../systems/input/touchDevice'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { useDrive } from '../stores/drive'
import { useCinematic } from '../experience/camera/cinematic'
import { usePhoto } from '../systems/photo/photo'
import { useMap } from '../systems/map/pauseMap'
import { useRewards } from '../systems/rewards/rewards'
import { useShards } from '../systems/shards/shards'
import { useTour } from '../systems/tour/tour'
import { toggleMute, useMusic } from '../systems/audio/music'
import { STATIONS } from '../content/stations'
import { useOnFoot } from '../systems/player/onFoot'
import { fly, useFlight, ROCKET_FLIGHT } from '../systems/flight/flight'
import { switchMode } from './SiteShell'
import { useGameMenu } from './GameMenu'
import { useDayNight } from '../experience/world/daynight'
import '../styles/touch.css'

/**
 * Touch controls, on phones and tablets held sideways (systems/input/touchDevice.ts; `?x=touch` forces them):
 *  - left thumb: a stick over the lower left; it centres where the thumb lands and drives (analogue);
 *  - right thumb: Turbo and Brake (held; on foot, Run) in the corner, Auto and Get out / Get in above them, and,
 *    when something is in reach, a button saying what it does;
 *  - dragging anywhere else looks round; two fingers pinch to zoom;
 *  - top right: the map, and a menu with everything else the keyboard has.
 * All of it goes through the same `controls` as the keyboard and gamepad (systems/input/controls.ts). Shown once
 * the world is handed over and nothing covers it; let go of when hidden. No React update while a thumb moves.
 */
const REACH = 54 // px: the stick's full push
const DEAD = 0.1
const buzz = () => navigator.vibrate?.(8)

/** Keeps a finger's moves on the control it started on (can throw if the pointer is already gone). */
const capture = (e: React.PointerEvent) => {
  try {
    e.currentTarget.setPointerCapture(e.pointerId)
  } catch {
    // (the moves still arrive while the finger stays over the control)
  }
}

const ICON: Record<string, ReactNode> = {
  turbo: <path d="M6 6l6 6-6 6M12 6l6 6-6 6" />,
  brake: <path d="M8 6v12M16 6v12" />,
  auto: <path d="M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 100 8 4 4 0 000-8z" />,
  out: <path d="M13 5a1.6 1.6 0 11-3.2 0A1.6 1.6 0 0113 5zM11.5 9v6M11.5 10L8 13M11.5 10l4 2M11.5 15l-3 5M11.5 15l3 5" />,
  in: <path d="M4 15h16l-2-5H8zM9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />,
  map: <path d="M4 7l5-2 6 2 5-2v12l-5 2-6-2-5 2zM9 5v12M15 7v12" />,
  rocket: (
    <path d="M12 2.5c3 2.4 4.4 5.6 4.4 9.6v4.4H7.6v-4.4c0-4 1.4-7.2 4.4-9.6zM12 9.4a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2zM7.6 13.4L4.6 16.6v2.6l3-1.6M16.4 13.4l3 3.2v2.6l-3-1.6M10.2 19.4L12 22l1.8-2.6" />
  ),
  go: <path d="M9 5l7 7-7 7" />,
  menu: <path d="M5 8h14M5 12h14M5 16h14" />,
  close: <path d="M7 7l10 10M17 7L7 17" />,
  camera: <path d="M4 8h10v8H4zM14 11l6-3v8l-6-3z" />,
  photo: <path d="M4 8h4l1.5-2h5L16 8h4v10H4zM12 10a3 3 0 100 6 3 3 0 000-6z" />,
  radio: <path d="M5 10h14v9H5zM8 10l8-5M8 14h5M16 13v2" />,
  garage: <path d="M4 20V9l8-5 8 5v11M8 20v-7h8v7M8 16h8" />,
  shards: <path d="M12 3.5l4 6.5H8zM5.5 13l3.5 6.5H2zM18.5 12.5l3.5 7h-7z" />,
  reset: <path d="M6 12a6 6 0 106-6H8M11 3L8 6l3 3" />,
  sound: <path d="M5 10v4h3l4 4V6L8 10zM15 9a4 4 0 010 6M17 6a8 8 0 010 12" />,
  muted: <path d="M5 10v4h3l4 4V6L8 10zM15 10l4 4M19 10l-4 4" />,
  full: <path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4" />,
  moon: <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />,
  sun: <path d="M12 7a5 5 0 100 10 5 5 0 000-10zM12 2v2M12 20v2M2 12h2M20 12h2" />,
  page: <path d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h4" />,
}
const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {ICON[name]}
  </svg>
)

export function TouchControls() {
  const touch = useTouchDevice((s) => s.touch)
  const turned = useTouchDevice((s) => !s.portrait)
  const stage = useReveal((s) => s.stage)
  const open = useInteraction((s) => s.open)
  const map = useMap((s) => s.open)
  const garage = useRewards((s) => s.open)
  const shards = useShards((s) => s.open)
  const work = useTour((s) => s.mode === 'work')
  const photo = usePhoto((s) => s.on)
  const flying = useFlight((s) => s.on)
  const shown = touch && turned && stage === 'done' && !open && !map && !garage && !shards && !work
  if (!shown) return null
  return photo ? <PhotoTouch /> : flying ? <FlightTouch /> : <DriveTouch />
}

/** The look layer: one finger looks, two pinch (the zoom). */
function LookLayer() {
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const spread = () => {
    const [a, b] = [...fingers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const up = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId)
  return (
    <div
      className="touch__look"
      onPointerDown={(e) => {
        capture(e)
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      }}
      onPointerMove={(e) => {
        const f = fingers.current.get(e.pointerId)
        if (!f) return
        if (fingers.current.size === 2) {
          const was = spread()
          f.x = e.clientX
          f.y = e.clientY
          if (was > 1) controls.touch.pinch(was / Math.max(1, spread()))
          return
        }
        if (fingers.current.size === 1) controls.touch.look(e.clientX - f.x, e.clientY - f.y)
        f.x = e.clientX
        f.y = e.clientY
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    />
  )
}

function Stick({ hint }: { hint: boolean }) {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const at = useRef<{ id: number; x: number; y: number } | null>(null)
  const rest = () => {
    at.current = null
    controls.touch.stick(0, 0)
    if (base.current) {
      base.current.style.transform = ''
      base.current.classList.remove('is-on')
    }
    if (knob.current) knob.current.style.transform = ''
  }
  const end = (e: React.PointerEvent) => {
    if (at.current?.id === e.pointerId) rest()
  }
  return (
    <div
      className="touch__stickzone"
      onPointerDown={(e) => {
        if (at.current) return
        capture(e)
        const b = base.current!
        b.style.transform = ''
        const r = b.getBoundingClientRect()
        const z = e.currentTarget.getBoundingClientRect()
        const half = r.width / 2
        // (kept whole on the screen, whatever corner the thumb lands in)
        const x = Math.max(z.left + half, Math.min(z.right - half, e.clientX)),
          y = Math.max(z.top + half, Math.min(innerHeight - half - 4, e.clientY))
        at.current = { id: e.pointerId, x, y }
        b.style.transform = `translate(${x - r.left - half}px, ${y - r.top - half}px)`
        b.classList.add('is-on')
      }}
      onPointerMove={(e) => {
        const s = at.current
        if (!s || s.id !== e.pointerId) return
        let dx = e.clientX - s.x,
          dy = e.clientY - s.y
        const d = Math.hypot(dx, dy)
        if (d > REACH) {
          dx *= REACH / d
          dy *= REACH / d
        }
        if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`
        const shape = (v: number) => (Math.abs(v) < DEAD ? 0 : (Math.sign(v) * (Math.abs(v) - DEAD)) / (1 - DEAD))
        // (full throttle a little before the rim, so steering hard doesn't slow the rover down)
        controls.touch.stick(-shape(Math.max(-1, Math.min(1, (dy / REACH) * 1.25))), -shape(dx / REACH))
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div ref={base} className="touch__stick">
        <div ref={knob} className="touch__knob" />
      </div>
      {hint && <p className="touch__hint">Drag to drive</p>}
    </div>
  )
}

function Hold({ what, icon, label, big }: { what: 'turbo' | 'brake'; icon: string; label: string; big?: boolean }) {
  const [on, setOn] = useState(false)
  const set = (v: boolean) => {
    controls.touch.hold(what, v)
    setOn(v)
  }
  useEffect(() => () => controls.touch.hold(what, false), [what])
  return (
    <button
      type="button"
      className={`touch__btn touch__btn--${what}${big ? ' is-big' : ''}${on ? ' is-on' : ''}`}
      aria-label={label}
      onPointerDown={(e) => {
        capture(e)
        buzz()
        set(true)
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
}

/** A press: as the finger goes down (a click waits for it to lift, and a moving thumb can lose it). */
function Press({ action, icon, label, on, name }: { action: PressAction; icon: string; label: string; on?: boolean; name: string }) {
  return (
    <button
      type="button"
      className={`touch__btn touch__btn--${name}${on ? ' is-on' : ''}`}
      aria-label={label}
      aria-pressed={on}
      onPointerDown={() => {
        buzz()
        controls.touch.press(action)
      }}
    >
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
}

function DriveTouch() {
  const nearby = useInteraction((s) => s.nearby)
  const auto = useAutodrive((s) => s.on)
  const driven = useDrive((s) => s.driven)
  const onFoot = useOnFoot((s) => s.onFoot)
  const cine = useCinematic((s) => s.on)
  const [menu, setMenu] = useState(false)
  // (fingers still down when these go — the map opening, the phone turned — must not keep driving)
  useEffect(() => () => controls.touch.release(), [])
  const st = STATIONS.find((s) => s.id === nearby)
  const act = st ? `Open ${st.title}` : null
  return (
    <div className="touch" aria-label="Touch controls">
      <LookLayer />
      <Stick hint={!driven} />
      <div className="touch__pad">
        <Hold what="turbo" icon="turbo" label={onFoot ? 'Run' : 'Turbo'} big />
        {!onFoot && <Hold what="brake" icon="brake" label="Brake" />}
        {!onFoot && <Press name="auto" action="autodrive" icon="auto" label="Auto" on={auto} />}
        <Press name="vehicle" action="vehicle" icon={onFoot ? 'in' : 'out'} label={onFoot ? 'Get in' : 'Get out'} />
      </div>
      {act && (
        <button
          type="button"
          className="touch__act"
          onPointerDown={() => {
            buzz()
            controls.touch.press('interact')
          }}
        >
          <span>{act}</span>
          <Icon name="go" />
        </button>
      )}
      <div className="touch__top">
        {cine && (
          <button type="button" className="touch__btn is-on" aria-label="Leave the cinematic camera" onClick={() => controls.touch.press('cinematic')}>
            <Icon name="camera" />
          </button>
        )}
        {ROCKET_FLIGHT && (
          <button
            type="button"
            className="touch__btn touch__btn--rocket"
            aria-label="Fly the rocket"
            onPointerDown={() => {
              buzz()
              toggleRocket()
            }}
          >
            <Icon name="rocket" />
          </button>
        )}
        <button type="button" className="touch__btn" aria-label="Map" onClick={() => controls.touch.press('map')}>
          <Icon name="map" />
        </button>
        <button type="button" className="touch__btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(true)}>
          <Icon name="menu" />
        </button>
      </div>
      {menu && <Menu close={() => setMenu(false)} />}
    </div>
  )
}

function Menu({ close }: { close: () => void }) {
  const muted = useMusic((s) => s.muted)
  const night = useDayNight((s) => s.night)
  useEffect(() => {
    document.body.classList.add('is-touchmenu') // (the menu over the HUD)
    return () => document.body.classList.remove('is-touchmenu')
  }, [])
  const full = useTouchDevice((s) => s.full)
  const onFoot = useOnFoot((s) => s.onFoot)
  const item = (icon: string, label: string, run: () => void, off = false) => (
    <button type="button" className="touch__item" disabled={off} onClick={run}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
  const press = (a: PressAction) => () => {
    close()
    controls.touch.press(a)
  }
  return (
    <div className="touch__menu" role="dialog" aria-label="Menu" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="touch__sheet">
        {item('map', 'Map', press('map'))}
        {item('camera', 'Cinematic camera', press('cinematic'))}
        {item('photo', 'Photo mode', press('photo'))}
        {item('garage', 'Garage', press('garage'))}
        {item('shards', 'Moon Shards', () => {
          close()
          useShards.getState().setOpen(true)
        })}
        {item('radio', 'Next radio station', press('radio'), onFoot)}
        {item('reset', 'Reset rover', press('reset'), onFoot)}
        {item(muted ? 'muted' : 'sound', muted ? 'Sound on' : 'Sound off', () => toggleMute())}
        {item(night ? 'sun' : 'moon', night ? 'Day' : 'Night', () => useDayNight.getState().toggle())}
        {canFullscreen() && item('full', full ? 'Leave full screen' : 'Full screen', () => toggleFullscreen())}
        {item('menu', 'Progress and settings', () => {
          close()
          useGameMenu.getState().set(true, 'progress')
        })}
        {item('page', 'View the work', () => {
          close()
          switchMode('work')
        })}
        <button type="button" className="touch__btn touch__menuclose" aria-label="Close menu" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
    </div>
  )
}

function PhotoTouch() {
  return (
    <div className="touch" aria-label="Photo mode">
      <LookLayer />
      <div className="touch__pad touch__pad--photo">
        <button
          type="button"
          className="touch__btn is-big touch__btn--turbo"
          aria-label="Save photo"
          onClick={() => usePhoto.setState((s) => ({ shoot: s.shoot + 1 }))}
        >
          <Icon name="photo" />
          <span>Save</span>
        </button>
      </div>
      <div className="touch__top">
        <button type="button" className="touch__btn" aria-label="Leave photo mode" onClick={() => usePhoto.setState({ on: false })}>
          <Icon name="close" />
        </button>
      </div>
    </div>
  )
}

/** Key 2, on a screen: the rocket and back (experience/rocket/Rocket.tsx listens for it). */
const toggleRocket = () => {
  dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2' }))
  dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit2', key: '2' }))
}

/** A held flight key (the rocket reads fly.touchKeys alongside the keyboard). */
function FlyHold({ code, label, icon, big }: { code: string; label: string; icon: string; big?: boolean }) {
  const [on, setOn] = useState(false)
  const set = (v: boolean) => {
    if (v) fly.touchKeys.add(code)
    else fly.touchKeys.delete(code)
    setOn(v)
  }
  useEffect(() => () => void fly.touchKeys.delete(code), [code])
  return (
    <button
      type="button"
      className={`touch__btn${big ? ' is-big' : ''}${on ? ' is-on' : ''}`}
      aria-label={label}
      onPointerDown={(e) => {
        capture(e)
        buzz()
        set(true)
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
}

/** Flying the rocket: the stick pitches and yaws; Thrust (big), Boost, Retro and roll held on the right. */
function FlightTouch() {
  useEffect(
    () => () => {
      controls.touch.release()
      fly.touchKeys.clear()
    },
    [],
  )
  return (
    <div className="touch is-flight" aria-label="Rocket touch controls">
      <LookLayer />
      <Stick hint={false} />
      <div className="touch__pad">
        <FlyHold code="Space" label="Thrust" icon="turbo" big />
        <FlyHold code="ShiftLeft" label="Boost" icon="turbo" />
        <FlyHold code="KeyX" label="Retro" icon="brake" />
      </div>
      <div className="touch__roll">
        <FlyHold code="KeyQ" label="Roll ⟲" icon="auto" />
        <FlyHold code="KeyE" label="Roll ⟳" icon="auto" />
      </div>
      <div className="touch__top">
        <button type="button" className="touch__btn" aria-label="Back to the rover" onClick={toggleRocket}>
          <Icon name="in" />
        </button>
      </div>
    </div>
  )
}

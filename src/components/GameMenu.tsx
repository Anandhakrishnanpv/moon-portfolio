import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import '../styles/menu.css'
import { OWNER } from '../content/work'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import { useMap } from '../systems/map/pauseMap'
import { usePhoto } from '../systems/photo/photo'
import { useRewards } from '../systems/rewards/rewards'
import { useShards } from '../systems/shards/shards'
import { allPatches, useParty } from '../systems/party/party'
import { mouse } from '../systems/input/mouse'
import { setVolume, toggleMute, useMusic } from '../systems/audio/music'
import { usePrefs, type Picture } from '../systems/settings/prefs'
import { ACHIEVEMENTS, LIVERIES, completion, liveryUnlocked, useAchievements } from '../systems/progress/achievements'
import { usePatches } from '../systems/collect/patches'
import { useStunts } from '../systems/stunts/stunts'
import { STATIONS } from '../content/stations'
import { PATCHES } from '../content/patches'
import { STUNT_JUMPS } from '../content/stunts'
import { Wordmark } from './Wordmark'
import { controls, type PressAction } from '../systems/input/controls'
import { useDayNight } from '../experience/world/daynight'
import { useCinematic } from '../experience/camera/cinematic'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { useOnFoot } from '../systems/player/onFoot'
import { canFullscreen, toggleFullscreen, useTouchDevice } from '../systems/input/touchDevice'
import { switchMode } from './SiteShell'

/**
 * The pause menu, as in any game: Esc opens it (and so does the Esc that lets go of a captured mouse); on a phone,
 * the touch menu's "Pause menu". Everything the game can do is here, so the screen keeps no buttons of its own:
 * Play (the actions as large tiles, with their keys: map, photo, garage, cameras, radio, sound, day and night,
 * the work as a page), then Progress, Settings, Controls and Contact. The rover holds still while it's open.
 */
type Tab = 'play' | 'progress' | 'controls' | 'settings' | 'contact'
export const useGameMenu = create<{ open: boolean; tab: Tab; set: (open: boolean, tab?: Tab) => void }>((set) => ({
  open: false,
  tab: 'play',
  // (closing returns it to Play, so the next Esc always starts at the actions)
  set: (open, tab) => set(() => ({ open, tab: open ? (tab ?? 'play') : 'play' })),
}))

const busy = () =>
  !!useInteraction.getState().open ||
  useMap.getState().open ||
  usePhoto.getState().on ||
  useRewards.getState().open ||
  useShards.getState().open ||
  useParty.getState().on ||
  !useReveal.getState().started

export function GameMenu() {
  const open = useGameMenu((s) => s.open)
  const tab = useGameMenu((s) => s.tab)
  const stage = useReveal((s) => s.stage)
  const started = useReveal((s) => s.started)

  // Esc toggles it (when nothing else has Esc); a captured mouse let go by Esc opens it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.repeat) return
      const m = useGameMenu.getState()
      if (m.open) return m.set(false)
      if (busy() || useReveal.getState().stage !== 'done') return
      m.set(true)
    }
    let lastLock = false
    const onLock = () => {
      const now = !!document.pointerLockElement
      if (lastLock && !now) {
        // (a panel that takes the mouse lets it go itself: only open if nothing else did, a moment later)
        setTimeout(() => {
          if (!busy() && !document.pointerLockElement && useReveal.getState().stage === 'done' && document.hasFocus()) useGameMenu.getState().set(true)
        }, 160)
      }
      lastLock = now
    }
    addEventListener('keydown', onKey)
    document.addEventListener('pointerlockchange', onLock)
    // L: day or night (the on-screen switch is gone; the key and the menu's tile remain)
    const offNight = controls.onPress((a) => a === 'night' && useDayNight.getState().toggle())
    return () => {
      removeEventListener('keydown', onKey)
      document.removeEventListener('pointerlockchange', onLock)
      offNight()
    }
  }, [])

  useEffect(() => {
    controls.setLock('menu', open)
    if (open && document.pointerLockElement) document.exitPointerLock()
    return () => controls.setLock('menu', false)
  }, [open])

  if (!started || stage !== 'done' || !open) return null
  return <Menu tab={tab} />
}

const TABS: [Tab, string][] = [
  ['play', 'Play'],
  ['progress', 'Progress'],
  ['settings', 'Settings'],
  ['controls', 'Controls'],
  ['contact', 'Contact'],
]

function Menu({ tab }: { tab: Tab }) {
  const close = () => useGameMenu.getState().set(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('.pz__resume')?.focus()
    // keep the keyboard inside while it's open
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll<HTMLElement>('button, a[href], input, select')].filter((x) => !x.hasAttribute('disabled'))
      if (!f.length) return
      const first = f[0],
        last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    addEventListener('keydown', trap)
    return () => removeEventListener('keydown', trap)
  }, [])
  const title = TABS.find(([id]) => id === tab)?.[1] ?? ''
  return (
    <div className="gmenu pz" role="dialog" aria-modal="true" aria-label="Paused" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="pz__panel" ref={box}>
        <aside className="pz__side">
          <p className="pz__title">Paused</p>
          <button type="button" className="pz__resume" onClick={close}>
            <span>Resume</span>
            <kbd>Esc</kbd>
          </button>
          <nav className="pz__nav" aria-label="Menu sections">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="pz__navbtn"
                aria-current={tab === id ? 'page' : undefined}
                onClick={() => useGameMenu.getState().set(true, id)}
              >
                {label}
              </button>
            ))}
          </nav>
        </aside>
        <section className="pz__main" aria-label={title}>
          <h2 className="pz__h">{title}</h2>
          {tab === 'play' && <Play />}
          {tab === 'progress' && <Progress />}
          {tab === 'controls' && <Controls />}
          {tab === 'settings' && <Settings />}
          {tab === 'contact' && <Contact />}
        </section>
      </div>
    </div>
  )
}

/** Line icons for the action tiles (24-unit grid, drawn in the current colour). */
const ICONS: Record<string, string> = {
  map: 'M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4zM9 4v13M15 6.5v13',
  photo: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10.5a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5z',
  garage: 'M3 10.5 12 4l9 6.5V20H3zM7 20v-6h10v6M7 17h10',
  camera: 'M3 7h12v10H3zM15 10.5 21 7.5v9l-6-3',
  auto: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 8.5l6 3.5-6 3.5z',
  radio: 'M4 9h16v11H4zM7 9l9-5M8.5 14.5a2 2 0 1 0 0 .01M14 13h3M14 16h3',
  reset: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4h4',
  sound: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11',
  muted: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM16 9.5l5 5M21 9.5l-5 5',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  page: 'M6 3.5h8.5L19 8v12.5H6zM14 3.5V8h5M9 12h7M9 15.5h7',
  shards: 'M12 3.5l4 6.5H8zM5.5 13l3.5 6.5H2zM18.5 12.5l3.5 7h-7z',
  party: 'M12 4a4 4 0 0 1 4 4c0 2-1.5 3-1.5 5h-5C9.5 11 8 10 8 8a4 4 0 0 1 4-4zM10 9.5h.01M14 9.5h.01M9.5 16.5h5M10 19.5h4M6 4.5 4.5 3M18 4.5 19.5 3',
}
const Glyph = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d={ICONS[name]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

function Tile({ icon, label, keyName, on, off, run }: { icon: string; label: string; keyName?: string; on?: boolean; off?: boolean; run: () => void }) {
  return (
    <button type="button" className="pz__tile" aria-pressed={on} disabled={off} onClick={run}>
      <Glyph name={icon} />
      <span className="pz__label">{label}</span>
      {keyName && <kbd>{keyName}</kbd>}
    </button>
  )
}

/** The actions: the ones that open something close the menu first; the switches stay, showing their state. */
function Play() {
  const muted = useMusic((s) => s.muted)
  const night = useDayNight((s) => s.night)
  const cine = useCinematic((s) => s.on)
  const auto = useAutodrive((s) => s.on)
  const onFoot = useOnFoot((s) => s.onFoot)
  const full = useTouchDevice((s) => s.full)
  const go = (a: PressAction) => () => {
    useGameMenu.getState().set(false)
    controls.touch.press(a)
  }
  return (
    <div className="pz__play">
      <div className="pz__tiles">
        <Tile icon="map" label="Map" keyName="Tab" run={go('map')} />
        <Tile icon="photo" label="Photo mode" keyName="P" run={go('photo')} />
        <Tile icon="garage" label="Garage" keyName="G" run={go('garage')} />
        <Tile icon="auto" label={auto ? 'Stop autodrive' : 'Autodrive'} keyName="Q" on={auto} off={onFoot} run={go('autodrive')} />
        <Tile icon="camera" label="Cinematic camera" keyName="R" on={cine} run={go('cinematic')} />
        <Tile icon="radio" label="Next radio station" keyName="N" off={onFoot} run={() => controls.touch.press('radio')} />
        <Tile icon="shards" label="Moon Shards" run={() => (useGameMenu.getState().set(false), useShards.getState().setOpen(true))} />
        {allPatches() && <Tile icon="party" label="Alien party" run={() => (useGameMenu.getState().set(false), useParty.getState().start())} />}
        <Tile icon="reset" label="Reset rover" keyName="O" off={onFoot} run={go('reset')} />
        <Tile icon={muted ? 'muted' : 'sound'} label={muted ? 'Sound off' : 'Sound on'} keyName="M" on={!muted} run={() => toggleMute()} />
        <Tile icon={night ? 'moon' : 'sun'} label={night ? 'Skip to dawn' : 'Skip to night'} keyName="L" on={night} run={() => useDayNight.getState().toggle()} />
        {canFullscreen() && <Tile icon="full" label={full ? 'Leave full screen' : 'Full screen'} run={() => toggleFullscreen()} />}
      </div>
      <button
        type="button"
        className="pz__work"
        onClick={() => {
          useGameMenu.getState().set(false)
          switchMode('work')
        }}
      >
        <Glyph name="page" />
        <span>
          <b>View the work</b>
          <small>The portfolio as a page</small>
        </span>
        <i aria-hidden="true">→</i>
      </button>
    </div>
  )
}

const ROVER: [string, string][] = [
  ['W A S D / arrows', 'Drive and steer'],
  ['Shift', 'Turbo'],
  ['Space', 'Brake'],
  ['E', 'Open a station'],
  ['Q', 'Autodrive to the next station'],
  ['Y', 'Autodrive to the cave (60 km/h)'],
  ['Tab', 'Map (set a waypoint)'],
  ['Click, then mouse', 'Look around'],
  ['Wheel', 'Zoom; scroll up past the farthest for orbit'],
  ['R', 'Cinematic camera'],
  ['P', 'Photo mode'],
  ['G', 'Garage'],
  ['L', 'Skip to night / to dawn'],
  ['N', 'Radio'],
  ['O', 'Put the rover back on its wheels'],
  ['2', 'Switch to the Perseverance rover and back'],
  ['M', 'Sound on / off'],
]

function Keys({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section className="gmenu__keys">
      <h3>{title}</h3>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>
              {k.split(' / ').map((x, i) => (
                <kbd key={i}>{x}</kbd>
              ))}
            </dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Controls() {
  return (
    <div className="gmenu__cols">
      <Keys title="Rover" rows={ROVER} />
      <div>
        <p className="gmenu__note">A controller works too: triggers to drive, the left stick to steer, the right stick to look, A to open a station.</p>
      </div>
    </div>
  )
}

function Settings() {
  const muted = useMusic((s) => s.muted)
  const volume = useMusic((s) => s.volume)
  const { sensitivity, invertY, picture, set } = usePrefs()
  const pics: [Picture, string, string][] = [
    ['auto', 'Auto', 'Sharpest the computer can hold at full speed'],
    ['balanced', 'Balanced', 'A little softer, cooler and quieter'],
    ['performance', 'Performance', 'For older laptops and phones'],
  ]
  return (
    <div className="gmenu__settings">
      <div className="gmenu__row">
        <label htmlFor="gm-vol">Sound</label>
        <div className="gmenu__ctl">
          <button type="button" className="gmenu__toggle" aria-pressed={!muted} onClick={() => toggleMute()}>
            {muted ? 'Off' : 'On'}
          </button>
          <input
            id="gm-vol"
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            disabled={muted}
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
          />
          <output>{Math.round(volume * 100)}%</output>
        </div>
      </div>
      <div className="gmenu__row">
        <label htmlFor="gm-sens">Look sensitivity</label>
        <div className="gmenu__ctl">
          <input
            id="gm-sens"
            type="range"
            min={40}
            max={200}
            step={5}
            value={Math.round(sensitivity * 100)}
            onChange={(e) => set({ sensitivity: Number(e.target.value) / 100 })}
          />
          <output>{sensitivity.toFixed(2)}×</output>
        </div>
      </div>
      <div className="gmenu__row">
        <span id="gm-inv">Invert vertical look</span>
        <div className="gmenu__ctl">
          <button type="button" className="gmenu__toggle" aria-labelledby="gm-inv" aria-pressed={invertY} onClick={() => set({ invertY: !invertY })}>
            {invertY ? 'On' : 'Off'}
          </button>
        </div>
      </div>
      <fieldset className="gmenu__row gmenu__pics">
        <legend>Picture</legend>
        <div className="gmenu__choices">
          {pics.map(([id, name, sub]) => (
            <button key={id} type="button" className="gmenu__choice" aria-pressed={picture === id} onClick={() => set({ picture: id })}>
              <b>{name}</b>
              <small>{sub}</small>
            </button>
          ))}
        </div>
      </fieldset>
      {mouse.locked && <p className="gmenu__note">The mouse is captured: press Esc to use it here.</p>}
    </div>
  )
}

function Contact() {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(OWNER.email)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      location.href = `mailto:${OWNER.email}`
    }
  }
  return (
    <div className="gmenu__contact">
      <p className="gmenu__who">
        <b>{OWNER.name}</b> · {OWNER.role}
      </p>
      <div className="gmenu__mail">
        <a href={`mailto:${OWNER.email}`}>{OWNER.email}</a>
        <button type="button" className="gmenu__copy" onClick={copy} aria-live="polite">
          {copied ? 'Copied!' : 'Copy email'}
        </button>
      </div>
      <ul className="gmenu__links">
        <li>
          <a href={OWNER.linkedin} target="_blank" rel="noreferrer">
            LinkedIn ↗
          </a>
        </li>
        <li>
          <a href={OWNER.github} target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
        </li>
        <li>{OWNER.phone && <a href={OWNER.phoneHref}>{OWNER.phone}</a>}</li>
        <li>
          <a href="#portfolio" onClick={() => useGameMenu.getState().set(false)}>
            Read the portfolio as a page
          </a>
        </li>
      </ul>
    </div>
  )
}

function Progress() {
  const earned = useAchievements((s) => s.earned)
  const livery = useAchievements((s) => s.livery)
  const signals = useInteraction((s) => STATIONS.filter((st) => s.discovered.includes(st.id)).length)
  const patches = usePatches((s) => s.found.length)
  const stunts = useStunts((s) => s.done.length)
  const pct = completion(earned)
  const R = 38,
    C = 2 * Math.PI * R
  const counts: [string, number, number][] = [
    ['Signals', signals, STATIONS.length],
    ['Patches', patches, PATCHES.length],
    ['Stunts', stunts, STUNT_JUMPS.length],
  ]
  return (
    <div className="gmenu__progress">
      <div className="gmenu__done">
        <svg viewBox="0 0 96 96" className="gmenu__ring" aria-hidden="true">
          <circle cx="48" cy="48" r={R} className="gmenu__ring-track" />
          <circle cx="48" cy="48" r={R} className="gmenu__ring-fill" strokeDasharray={`${(C * pct) / 100} ${C}`} />
        </svg>
        <p className="gmenu__pct">
          <b>{pct}%</b>
          <span>complete</span>
        </p>
        <ul className="gmenu__counts">
          {counts.map(([k, v, n]) => (
            <li key={k}>
              <b>
                {v}/{n}
              </b>{' '}
              {k}
            </li>
          ))}
        </ul>
      </div>
      <h3 className="gmenu__h">
        <Wordmark text="Achievements" className="is-display" /> · {earned.length}/{ACHIEVEMENTS.length}
      </h3>
      <ul className="gmenu__ach">
        {ACHIEVEMENTS.map((a) => (
          <li key={a.id} className={earned.includes(a.id) ? 'is-got' : ''}>
            <b>{a.title}</b>
            <span>{a.how}</span>
          </li>
        ))}
      </ul>
      <h3 className="gmenu__h">
        <Wordmark text="Rocket livery" className="is-display" />
      </h3>
      <div className="gmenu__choices gmenu__liveries">
        {LIVERIES.map((l) => {
          const open = liveryUnlocked(l, earned)
          const need = ACHIEVEMENTS.find((a) => a.id === l.need)
          return (
            <button
              key={l.id}
              type="button"
              className="gmenu__choice"
              aria-pressed={livery === l.id}
              disabled={!open}
              onClick={() => useAchievements.getState().setLivery(l.id)}
            >
              <i className="gmenu__swatch" aria-hidden="true">
                {[l.cream, l.ink, l.yellow, l.coral].map((c, i) => (
                  <span key={i} style={{ background: `#${c.toString(16).padStart(6, '0')}` }} />
                ))}
              </i>
              <b>{l.name}</b>
              <small>{open ? 'Unlocked' : `Earn: ${need?.title ?? ''}`}</small>
            </button>
          )
        })}
      </div>
    </div>
  )
}

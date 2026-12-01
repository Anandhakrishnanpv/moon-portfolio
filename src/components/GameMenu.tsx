import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import '../styles/menu.css'
import { OWNER } from '../content/work'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import { useMap } from '../systems/map/pauseMap'
import { usePhoto } from '../systems/photo/photo'
import { useRewards } from '../systems/rewards/rewards'
import { controls } from '../systems/input/controls'
import { mouse } from '../systems/input/mouse'
import { setVolume, toggleMute, useMusic } from '../systems/audio/music'
import { usePrefs, type Picture } from '../systems/settings/prefs'

/**
 * The game menu, as in any game: Esc (or the ☰ button by the sound switch) — and the Esc that lets go of a
 * captured mouse opens it too, the way a game pauses. Resume, Controls (rover and rocket), Settings (sound,
 * look sensitivity, invert, picture) and Contact (copy the email, the links, the portfolio as a page).
 * The rover holds still while it's open.
 */
type Tab = 'controls' | 'settings' | 'contact'
export const useGameMenu = create<{ open: boolean; tab: Tab; set: (open: boolean, tab?: Tab) => void }>((set) => ({
  open: false,
  tab: 'controls',
  set: (open, tab) => set((s) => ({ open, tab: tab ?? s.tab })),
}))

const busy = () =>
  !!useInteraction.getState().open || useMap.getState().open || usePhoto.getState().on || useRewards.getState().open || !useReveal.getState().started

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
    return () => {
      removeEventListener('keydown', onKey)
      document.removeEventListener('pointerlockchange', onLock)
    }
  }, [])

  useEffect(() => {
    controls.setLock('menu', open)
    if (open && document.pointerLockElement) document.exitPointerLock()
    return () => controls.setLock('menu', false)
  }, [open])

  if (!started || stage !== 'done') return null
  return (
    <>
      <button type="button" className="mute gmenu-btn" aria-label="Menu (Esc)" title="Menu (Esc)" aria-expanded={open} onClick={() => useGameMenu.getState().set(!open)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      {open && <Menu tab={tab} />}
    </>
  )
}

function Menu({ tab }: { tab: Tab }) {
  const close = () => useGameMenu.getState().set(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('.gmenu__resume')?.focus()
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
  const tabs: [Tab, string][] = [
    ['controls', 'Controls'],
    ['settings', 'Settings'],
    ['contact', 'Contact'],
  ]
  return (
    <div className="gmenu" role="dialog" aria-modal="true" aria-label="Menu" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="gmenu__panel" ref={box}>
        <header className="gmenu__head">
          <h2 className="gmenu__title">Paused</h2>
          <button type="button" className="gmenu__resume" onClick={close}>
            Resume <kbd>Esc</kbd>
          </button>
        </header>
        <nav className="gmenu__tabs" role="tablist" aria-label="Menu sections">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className="gmenu__tab" onClick={() => useGameMenu.getState().set(true, id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="gmenu__body" role="tabpanel">
          {tab === 'controls' && <Controls />}
          {tab === 'settings' && <Settings />}
          {tab === 'contact' && <Contact />}
        </div>
      </div>
    </div>
  )
}

const ROVER: [string, string][] = [
  ['W A S D / arrows', 'Drive and steer'],
  ['Shift', 'Turbo'],
  ['Space', 'Brake'],
  ['E', 'Open a station'],
  ['Q', 'Autodrive to the next station'],
  ['Tab', 'Map (set a waypoint)'],
  ['Click, then mouse', 'Look around'],
  ['Wheel', 'Zoom; scroll up past the farthest for orbit'],
  ['R', 'Cinematic camera'],
  ['P', 'Photo mode'],
  ['G', 'Garage'],
  ['L', 'Day / night'],
  ['N', 'Radio'],
  ['O', 'Put the rover back on its wheels'],
  ['M', 'Sound on / off'],
  ['2', 'Board the rocket'],
]
const ROCKET: [string, string][] = [
  ['Space', 'Main engine'],
  ['Shift', 'Boost'],
  ['W / S', 'Pitch'],
  ['A / D', 'Yaw'],
  ['Q / E', 'Roll'],
  ['X', 'Retro: burn against the drift'],
  ['2', 'Back to the rover'],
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
        <Keys title="Rocket" rows={ROCKET} />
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
          <input id="gm-vol" type="range" min={0} max={100} value={Math.round(volume * 100)} disabled={muted} onChange={(e) => setVolume(Number(e.target.value) / 100)} />
          <output>{Math.round(volume * 100)}%</output>
        </div>
      </div>
      <div className="gmenu__row">
        <label htmlFor="gm-sens">Look sensitivity</label>
        <div className="gmenu__ctl">
          <input id="gm-sens" type="range" min={40} max={200} step={5} value={Math.round(sensitivity * 100)} onChange={(e) => set({ sensitivity: Number(e.target.value) / 100 })} />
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
        <li>
          <a href={OWNER.phoneHref}>{OWNER.phone}</a>
        </li>
        <li>
          <a href="#portfolio" onClick={() => useGameMenu.getState().set(false)}>
            Read the portfolio as a page
          </a>
        </li>
      </ul>
    </div>
  )
}

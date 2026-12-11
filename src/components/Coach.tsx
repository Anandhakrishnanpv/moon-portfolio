import { useEffect, useRef, useState } from 'react'
import { useReveal } from '../stores/reveal'
import { useDrive } from '../stores/drive'
import { useInteraction } from '../systems/interaction/interaction'
import { useTour } from '../systems/tour/tour'
import { useFlight } from '../systems/flight/flight'
import { useTouchDevice } from '../systems/input/touchDevice'
import { useAchievements } from '../systems/progress/achievements'
import { useCinematic } from '../experience/camera/cinematic'
import { STATIONS } from '../content/stations'
import { callout } from '../systems/callouts'
import { useGameMenu } from './GameMenu'
import { Wordmark } from './Wordmark'

/**
 * The first minute, guided: a comic caption box at the foot of the screen with one thing to do at a time — head
 * for the beam, open the station, the map and autodrive, the rocket — each step moving on when it's done, the whole
 * run remembered on the device (a returning visitor isn't coached twice). And the finale: every station reached,
 * the cinematic camera opens on Earth over the horizon, MISSION COMPLETE, the completion and the way to Contact.
 */
const KEY = 'moon_poto.coach'
const loadStep = () => {
  try {
    return Number(localStorage.getItem(KEY) || 0)
  } catch {
    return 0
  }
}
const saveStep = (n: number) => {
  try {
    localStorage.setItem(KEY, String(n))
  } catch {
    // (no storage)
  }
}

export function Coach() {
  const started = useReveal((s) => s.started && s.stage === 'done')
  const mode = useTour((s) => s.mode)
  const driven = useDrive((s) => s.driven)
  const open = useInteraction((s) => s.open)
  const seen = useInteraction((s) => s.discovered.length)
  const flying = useFlight((s) => s.on)
  const touch = useTouchDevice((s) => s.touch)
  const [step, setStep] = useState(loadStep)
  const [opened, setOpened] = useState(false)
  // (on a touch screen a tip shows for a few seconds, then gets out of the way; a tap dismisses it sooner)
  const [hidden, setHidden] = useState(-1)
  useEffect(() => {
    if (!touch) return
    const id = setTimeout(() => setHidden(step), 7000)
    return () => clearTimeout(id)
  }, [step, touch])

  // a station panel opened and closed again: step 2 done
  useEffect(() => {
    if (open) setOpened(true)
  }, [open])
  useEffect(() => {
    const next = (n: number) => {
      if (n > step) {
        setStep(n)
        saveStep(n)
      }
    }
    if (step === 0 && driven) next(1)
    if (step === 1 && opened && !open) next(2)
    if (step === 2 && seen >= 3) next(3)
  }, [step, driven, opened, open, seen, flying])

  const cine = useCinematic((s) => s.on)
  if (!started || mode !== 'explore' || open || flying || cine || step >= 3 || hidden === step) return null
  // a game's button prompt: key caps and a few words, no box; three dots for where the tips are
  const tips: [string[], string][][] = touch
    ? [[[[], 'Drag the stick to drive to the light beam']], [[[], 'In the ring? Tap Open']], [[[], 'Map, top right · Auto drives you there']]]
    : [
        [[['W', 'A', 'S', 'D'], 'Drive to the light beam']],
        [[['E'], 'Open the station']],
        [
          [['Tab'], 'Map'],
          [['Q'], 'Autodrive'],
          [['Esc'], 'Progress'],
        ],
      ]
  return (
    <div className={`coach${touch ? ' is-touch' : ''}`} role="status" aria-live="polite" key={step} onClick={() => setHidden(step)}>
      <span className="coach__dots" role="img" aria-label={`Tip ${step + 1} of 3`}>
        {[0, 1, 2].map((i) => (
          <i key={i} className={i === step ? 'is-on' : i < step ? 'is-done' : ''} />
        ))}
      </span>
      {tips[step].map(([keys, text], i) => (
        <span className="coach__pair" key={i}>
          {keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
          <span>{text}</span>
        </span>
      ))}
    </div>
  )
}

/** Every station reached: the finale. */
export function Finale() {
  const all = useAchievements((s) => s.earned.includes('all-signals'))
  const [shown, setShown] = useState(false)
  const timer = useRef(0)
  const [done, setDone] = useState(() => {
    try {
      return localStorage.getItem('moon_poto.finale') === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!all || done) return
    // (the timer below is cleared only on unmount: setting `done` must not cancel it)
    try {
      localStorage.setItem('moon_poto.finale', '1')
    } catch {
      // (no storage)
    }
    // the cinematic camera, opening on Earth over the horizon
    const c = useCinematic.getState()
    useCinematic.setState({ prefer: 'earth' })
    if (!c.on) c.toggle()
    callout('MISSION COMPLETE!', 'yellow', { size: 1.25, y: 26, gap: 0 })
    timer.current = window.setTimeout(() => {
      setDone(true)
      setShown(true)
    }, 1600)
  }, [all, done])
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!shown) return null
  const close = () => {
    setShown(false)
    if (useCinematic.getState().on) useCinematic.getState().toggle()
  }
  return (
    <div className="dock-panel finale" role="dialog" aria-label="Mission complete">
      <h2>
        <Wordmark text="Earth is listening" all className="is-display" />
      </h2>
      <p>
        All {STATIONS.length} stations repaired, and the link with home is back. Your ship is by the relay tower: drive up to
        it and press E to board.
      </p>
      <p>There's more to find: twelve mission patches, five stunt jumps, three landing pads, and a mothership's hangar.</p>
      <div className="dock-panel__row">
        <button
          type="button"
          className="gmenu__copy"
          onClick={() => {
            close()
            useGameMenu.getState().set(true, 'contact')
          }}
        >
          Get in touch
        </button>
        <button type="button" className="gmenu__toggle" onClick={close}>
          Keep exploring
        </button>
      </div>
    </div>
  )
}

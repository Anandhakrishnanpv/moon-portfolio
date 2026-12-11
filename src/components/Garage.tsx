import { useEffect, useState } from 'react'
import { COURSES, formatTime, medalFor } from '../content/trials'
import { roverPaint } from '../experience/rover/roverMaterials'
import { controls } from '../systems/input/controls'
import { useInteraction } from '../systems/interaction/interaction'
import { useMap } from '../systems/map/pauseMap'
import { useMissions } from '../systems/missions/missions'
import { usePatches } from '../systems/collect/patches'
import { useStunts } from '../systems/stunts/stunts'
import { useTrials } from '../systems/trials/trials'
import { PAINTS, progress, TOTALS, useRewards } from '../systems/rewards/rewards'
import { useReveal } from '../stores/reveal'
import { shardsSolved, useShards } from '../systems/shards/shards'
import { Key } from './Key'
import '../styles/garage.css'

/** Paints the rover the chosen paint job (its body's material: rover/roverMaterials.ts). */
function applyPaint(id: string) {
  const p = PAINTS.find((x) => x.id === id) ?? PAINTS[0]
  const m = roverPaint.material
  if (!m) return
  m.color.set(p.color)
  m.metalness = p.metal
  m.roughness = p.rough * 0.85
}

/**
 * Rewards: announces each paint job as it's earned (a card: "Unlocked — Apollo Orange"), and the garage
 * (G, or LB on a controller): the paint jobs, the earned ones to choose from (click, or ←/→ and Enter; the
 * stick and A on a controller), the rest with how to earn them; and the progress — each course's best and
 * medal, stunt jumps, mission patches. The rover stays parked while it's open; Esc, G or B closes it.
 */
export function RewardDirector() {
  const patches = usePatches((s) => s.found.length)
  const stunts = useStunts((s) => s.done.length)
  const best = useTrials((s) => s.best)
  const paint = useRewards((s) => s.paint)
  const shards = useShards((s) => shardsSolved(s.best))
  const stage = useReveal((s) => s.stage)
  // The chosen paint, once the rover's material exists (and whenever it changes).
  useEffect(() => {
    applyPaint(paint)
    const t = setInterval(() => roverPaint.material && (applyPaint(paint), clearInterval(t)), 500)
    return () => clearInterval(t)
  }, [paint, stage])
  // New unlocks: announced once (the ones already earned when the game starts, quietly).
  useEffect(() => {
    if (stage !== 'done') return
    const r = useRewards.getState()
    const p = progress()
    const now = PAINTS.filter((x) => x.unlocked(p)).map((x) => x.id)
    const fresh = now.filter((id) => !r.seen.includes(id))
    if (!fresh.length) return
    if (r.seen.length)
      for (const id of fresh)
        useMissions
          .getState()
          .push({ kind: 'passed', number: 'Unlocked', title: `${PAINTS.find((x) => x.id === id)!.name} paint`, sub: 'Open the garage (G) to paint the rover' })
    r.see(fresh)
  }, [patches, stunts, best, shards, stage])
  return null
}

export function Garage() {
  const open = useRewards((s) => s.open)
  const paint = useRewards((s) => s.paint)
  const [focus, setFocus] = useState(0)
  useEffect(
    () =>
      controls.onPress((a) => {
        const r = useRewards.getState()
        if (a === 'garage') {
          if (
            !r.open &&
            (useReveal.getState().stage !== 'done' || useInteraction.getState().open || useMap.getState().open || useTrials.getState().course >= 0)
          )
            return
          r.setOpen(!r.open)
        } else if (a === 'exit' && r.open) r.setOpen(false)
      }),
    [],
  )
  useEffect(() => {
    controls.setLock('garage', open)
    if (!open) return
    if (document.pointerLockElement) document.exitPointerLock()
    setFocus(
      Math.max(
        0,
        PAINTS.findIndex((p) => p.id === useRewards.getState().paint),
      ),
    )
    const p = progress()
    const pick = (i: number) => PAINTS[i].unlocked(p) && useRewards.getState().choose(PAINTS[i].id)
    let f = Math.max(
      0,
      PAINTS.findIndex((x) => x.id === useRewards.getState().paint),
    )
    const move = (d: number) => setFocus((f = (f + d + PAINTS.length) % PAINTS.length))
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowRight' || e.code === 'ArrowDown') move(1)
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') move(-1)
      else if (e.code === 'Enter' || e.code === 'Space') pick(f)
      else return
      e.preventDefault()
    }
    // A controller: the stick or D-pad left/right to move, A to choose, B to close.
    let raf = 0
    const was: boolean[] = []
    let held = 0
    const poll = () => {
      raf = requestAnimationFrame(poll)
      const g = Array.from(navigator.getGamepads?.() ?? []).find((x) => x && x.connected)
      if (!g) return
      const x = (g.axes[0] ?? 0) + ((g.buttons[15]?.value ?? 0) - (g.buttons[14]?.value ?? 0))
      const dir = x > 0.5 ? 1 : x < -0.5 ? -1 : 0
      if (dir && dir !== held) move(dir)
      held = dir
      const a = (g.buttons[0]?.value ?? 0) > 0.5
      if (a && !was[0]) pick(f)
      was[0] = a
    }
    addEventListener('keydown', onKey, true)
    raf = requestAnimationFrame(poll)
    return () => {
      removeEventListener('keydown', onKey, true)
      cancelAnimationFrame(raf)
    }
  }, [open])

  if (!open) return null
  const p = progress()
  const best = useTrials.getState().best
  return (
    <div className="garage" role="dialog" aria-label="Garage">
      <button type="button" className="pmap__close" aria-label="Close garage" onClick={() => useRewards.getState().setOpen(false)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7l10 10M17 7L7 17" />
        </svg>
      </button>
      <header className="garage__head">
        <p className="garage__kind">Garage</p>
        <h2 className="garage__title">Paint jobs</h2>
      </header>
      <ul className="garage__paints">
        {PAINTS.map((x, i) => {
          const ok = x.unlocked(p)
          return (
            <li key={x.id}>
              <button
                type="button"
                className={`garage__paint${ok ? '' : ' is-locked'}${x.id === paint ? ' is-on' : ''}${i === focus ? ' is-focus' : ''}`}
                onClick={() => ok && useRewards.getState().choose(x.id)}
                onMouseEnter={() => setFocus(i)}
                aria-disabled={!ok}
              >
                <i
                  className="garage__swatch"
                  style={{ background: `radial-gradient(circle at 35% 30%, ${x.metal > 0.5 ? '#fff' : x.color}, ${x.color} 45%, #0006 120%)` }}
                />
                <span className="garage__name">{x.name}</span>
                <span className="garage__how">{ok ? (x.id === paint ? 'On the rover' : 'Choose') : x.how}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <section className="garage__progress">
        {COURSES.map((c) => {
          const b = best[c.id]
          const m = b ? medalFor(c, b.time) : null
          return (
            <p key={c.id}>
              <span>{c.name}</span>
              <b>
                {b ? formatTime(b.time) : '—'} {m && <i className={`medal medal--${m}`} />}
              </b>
            </p>
          )
        })}
        <p>
          <span>Stunt jumps</span>
          <b>
            {p.stunts} / {TOTALS.stunts}
          </b>
        </p>
        <p>
          <span>Mission patches</span>
          <b>
            {p.patches} / {TOTALS.patches}
          </b>
        </p>
      </section>
      <footer className="garage__keys">
        <span>
          <span className="garage__pad">
            <Key action="interact" />
          </span>
          <span className="garage__mouse">Enter · Click</span> Choose
        </span>
        <span>
          <Key action="garage" /> Close
        </span>
      </footer>
    </div>
  )
}

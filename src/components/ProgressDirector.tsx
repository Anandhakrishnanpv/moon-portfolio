import { useEffect, useState } from 'react'
import { ACHIEVEMENTS, LIVERIES, earn, useAchievements } from '../systems/progress/achievements'
import { useInteraction } from '../systems/interaction/interaction'
import { usePatches } from '../systems/collect/patches'
import { useFinds } from '../systems/collect/finds'
import { FINDS } from '../content/finds'
import { useStunts } from '../systems/stunts/stunts'
import { usePhoto } from '../systems/photo/photo'
import { useReveal } from '../stores/reveal'
import { STATIONS } from '../content/stations'
import { PATCHES } from '../content/patches'
import { STUNT_JUMPS } from '../content/stunts'
import { useGameMenu } from './GameMenu'

/**
 * Watches the game for achievements (systems/progress/achievements.ts) — stations reached, patches, stunts, a
 * photo, the climb back to orbit — and shows each one earned as a comic toast at the top of the screen, with
 * the livery it unlocks, if any. The rocket earns its own.
 */
export function ProgressDirector() {
  useEffect(() => {
    const check = () => {
      const d = useInteraction.getState().discovered
      if (d.length >= 1) earn('first-signal')
      if (STATIONS.every((s) => d.includes(s.id))) earn('all-signals')
      const p = usePatches.getState().found.length
      if (p >= 1) earn('first-patch')
      if (p >= 6) earn('half-patches')
      if (p >= PATCHES.length) earn('all-patches')
      if (useFinds.getState().found.length >= FINDS.length) earn('explorer')
      const st = useStunts.getState().done.length
      if (st >= 1) earn('first-stunt')
      if (st >= STUNT_JUMPS.length) earn('all-stunts')
    }
    // (once the game is under way: not while the page loads)
    const later = setTimeout(check, 4000)
    const subs = [
      useInteraction.subscribe((s, o) => s.discovered !== o.discovered && check()),
      usePatches.subscribe((s, o) => s.found !== o.found && check()),
      useFinds.subscribe((s, o) => s.found !== o.found && check()),
      useStunts.subscribe((s, o) => s.done !== o.done && check()),
      usePhoto.subscribe((s, o) => s.saved > o.saved && earn('photo')),
      // scrolled from the rover back up to orbit
      useReveal.subscribe((s, o) => o.started && !s.started && earn('orbit')),
    ]
    return () => {
      clearTimeout(later)
      subs.forEach((u) => u())
    }
  }, [])
  return <AchievementToast />
}

function AchievementToast() {
  const toast = useAchievements((s) => s.toast)
  const [shown, setShown] = useState<typeof toast>(null)
  useEffect(() => {
    if (!toast) return
    setShown(toast)
    const id = setTimeout(() => setShown(null), 4200)
    return () => clearTimeout(id)
  }, [toast])
  if (!shown) return null
  const a = ACHIEVEMENTS.find((x) => x.id === shown.id)
  if (!a) return null
  const unlock = LIVERIES.find((l) => l.need === a.id)
  return (
    <button type="button" key={shown.key} className="ach-toast" onClick={() => useGameMenu.getState().set(true, 'progress')} aria-live="polite">
      <span className="ach-toast__kicker">Achievement</span>
      <b className="ach-toast__title">{a.title}</b>
      <span className="ach-toast__how">
        {a.how}
        {unlock && <em> · Unlocked the {unlock.name} rocket livery</em>}
      </span>
    </button>
  )
}

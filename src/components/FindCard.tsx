import { FINDS } from '../content/finds'
import { useFinds } from '../systems/collect/finds'
import '../styles/cave.css'

/** At a place to find (content/finds.ts): what stands there, in a small card at the right. */
export function FindCard() {
  const here = useFinds((s) => s.here)
  const n = useFinds((s) => s.found.length)
  if (here === null) return null
  return (
    <aside className="cave-lore" aria-label="Discovery" aria-live="polite">
      <p className="cave-lore__kicker">
        Discovery {n} of {FINDS.length}
      </p>
      <h2 className="cave-lore__title">{FINDS[here].name}</h2>
      <p className="cave-lore__text">{FINDS[here].text}</p>
      <p className="cave-lore__credit">Model: NASA</p>
    </aside>
  )
}

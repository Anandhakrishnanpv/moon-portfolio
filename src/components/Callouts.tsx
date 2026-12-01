import { useEffect } from 'react'
import { useCallouts, callout } from '../systems/callouts'
import { usePatches } from '../systems/collect/patches'
import { useStunts } from '../systems/stunts/stunts'
import { useInteraction } from '../systems/interaction/interaction'

/**
 * The comic sound-effect words (systems/callouts.ts), drawn over the game: Bangers lettering with an ink outline
 * and a coloured drop, a burst behind, popping in and fading out (only fading with reduced motion). Also listens
 * for the game's own events that have no other hook: a patch found, a stunt done, a station discovered.
 */
export function Callouts() {
  const list = useCallouts((s) => s.list)

  useEffect(() => {
    const a = usePatches.subscribe((s, p) => s.found.length > p.found.length && callout('POP!', 'pink', { size: 1.1 }))
    const b = useStunts.subscribe((s, p) => s.done.length > p.done.length && callout('STUNT!', 'yellow', { size: 1.2 }))
    const c = useInteraction.subscribe((s, p) => s.discovered.length > p.discovered.length && callout('SIGNAL!', 'teal', { size: 1.15, y: 28 }))
    return () => {
      a()
      b()
      c()
    }
  }, [])

  return (
    <div className="callouts" aria-hidden="true">
      {list.map((c) => (
        <span
          key={c.key}
          className={`callout is-${c.tone}`}
          style={{ left: `${c.x}%`, top: `${c.y}%`, '--tilt': `${c.tilt}deg`, '--s': c.size } as React.CSSProperties}
          onAnimationEnd={() => useCallouts.getState().drop(c.key)}
        >
          {c.text}
        </span>
      ))}
    </div>
  )
}

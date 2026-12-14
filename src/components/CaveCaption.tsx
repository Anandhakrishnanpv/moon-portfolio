import { useCave } from '../stores/cave'
import { useMaze } from '../stores/maze'
import { Key } from './Key'
import { MOON_MYTHS } from '../content/moonMyths'
import '../styles/cave.css'

/**
 * Below, in the Deep: the keystones found (a small count, top right), a caption under the picture (a keystone
 * waking, the Heart's message line by line: experience/cave/heartMessage.ts) and, at the hologram, E for the
 * message again; at a Moon-myth set, its plaque (what is claimed, what the record shows).
 */
export function CaveCaption() {
  const phase = useCave((s) => s.phase)
  const awake = useMaze((s) => s.awake)
  const caption = useMaze((s) => s.caption)
  const here = useMaze((s) => s.holoHere)
  const lore = useMaze((s) => s.lore)
  if (phase !== 'below') return null
  const n = awake.filter(Boolean).length
  return (
    <>
      <div className="cave-keys" aria-label={`Keystones awake: ${n} of 3`}>
        <span className="cave-keys__label">{n === 0 ? 'Keystones' : 'The Heart is open'}</span>
        <span className="cave-keys__pips">
          {awake.map((a, i) => (
            <i key={i} className={a ? 'is-on' : ''} />
          ))}
        </span>
      </div>
      {lore !== null && (
        <aside className="cave-lore" aria-label="Moon myth">
          <p className="cave-lore__kicker">
            Moon myth {lore + 1} of {MOON_MYTHS.length}
          </p>
          <h2 className="cave-lore__title">{MOON_MYTHS[lore].title}</h2>
          <p className="cave-lore__label">The claim</p>
          <p className="cave-lore__text">{MOON_MYTHS[lore].claim}</p>
          <p className="cave-lore__label">The record</p>
          <p className="cave-lore__text">{MOON_MYTHS[lore].record}</p>
          {MOON_MYTHS[lore].photo && <p className="cave-lore__credit">In the frame: {MOON_MYTHS[lore].photo!.credit}</p>}
        </aside>
      )}
      {caption && (
        <p className="cave-caption" role="status" aria-live="polite">
          {caption}
        </p>
      )}
      {here && !caption && (
        <p className="prompt cave-lift" role="status">
          <Key action="interact" /> Play the message
        </p>
      )}
    </>
  )
}

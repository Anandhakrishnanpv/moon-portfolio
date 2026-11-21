import { TWINS } from '../content/twins'
import { useRadio } from '../systems/npc/twins'
import '../styles/radio.css'

/**
 * The twins' radio (systems/npc/twins.ts, content/twins.ts): what Percy and Opti say, as captions low in
 * the middle of the screen while you're within earshot — the speaker's name in mono with his colour, the
 * line in the text face. One at a time; each rises in and fades.
 */
export function RadioCaptions() {
  const { who, text, key } = useRadio()
  if (!who) return null
  const t = TWINS[who]
  return (
    <p className="twin-radio" key={key} role="status" aria-live="polite">
      <span className="twin-radio__who">
        <i style={{ background: t.dot }} aria-hidden />
        {t.name}
      </span>
      <span className="twin-radio__text">{text}</span>
    </p>
  )
}

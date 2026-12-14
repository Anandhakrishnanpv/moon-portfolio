import { useDevice } from '../systems/input/device'
import '../styles/keys.css'

/**
 * A button prompt for an action, drawn for the device in use (systems/input/device.ts): a keyboard key, or
 * an Xbox-style controller glyph once a gamepad is being used — the face buttons in their colours (A green,
 * B red, X blue, Y yellow), bumpers and triggers as rounded tabs, the sticks as rings, the D-pad as a cross
 * with the direction lit, View as its two-squares icon. The mapping matches systems/input/controls.ts.
 */
export type Action =
  | 'interact'
  | 'exit'
  | 'autodrive'
  | 'cinematic'
  | 'vehicle'
  | 'view'
  | 'turbo'
  | 'brake'
  | 'drive'
  | 'throttle'
  | 'look'
  | 'sections'
  | 'map'
  | 'radio'
  | 'photo'
  | 'garage'
  | 'reset'

const KEYBOARD: Record<Action, string[]> = {
  interact: ['E'],
  exit: ['Esc'],
  autodrive: ['Q'],
  cinematic: ['R'],
  vehicle: ['F'],
  view: ['C'],
  turbo: ['Shift'],
  brake: ['Space'],
  drive: ['W', 'A', 'S', 'D'],
  throttle: ['W'],
  look: ['Mouse'],
  sections: ['↑', '↓'],
  map: ['Tab'],
  radio: ['N'],
  photo: ['P'],
  garage: ['G'],
  reset: ['O'],
}

type Glyph =
  | { kind: 'face'; label: 'A' | 'B' | 'X' | 'Y' }
  | { kind: 'tab'; label: string }
  | { kind: 'stick'; label: 'LS' | 'RS' }
  | { kind: 'dpad'; dir: 'up' | 'down' | 'updown' | 'right' }
  | { kind: 'view' }
  | { kind: 'menu' }

const PAD: Record<Action, Glyph[]> = {
  interact: [{ kind: 'face', label: 'A' }],
  exit: [{ kind: 'face', label: 'B' }],
  autodrive: [{ kind: 'face', label: 'Y' }],
  cinematic: [{ kind: 'view' }],
  vehicle: [{ kind: 'dpad', dir: 'up' }],
  view: [{ kind: 'stick', label: 'LS' }],
  turbo: [{ kind: 'tab', label: 'RB' }],
  brake: [{ kind: 'face', label: 'X' }],
  drive: [{ kind: 'stick', label: 'LS' }],
  throttle: [
    { kind: 'tab', label: 'RT' },
    { kind: 'tab', label: 'LT' },
  ],
  look: [{ kind: 'stick', label: 'RS' }],
  sections: [{ kind: 'dpad', dir: 'updown' }],
  map: [{ kind: 'menu' }],
  radio: [{ kind: 'dpad', dir: 'right' }],
  photo: [{ kind: 'stick', label: 'RS' }],
  garage: [{ kind: 'tab', label: 'LB' }],
  reset: [{ kind: 'dpad', dir: 'down' }],
}

function PadGlyph({ g }: { g: Glyph }) {
  if (g.kind === 'face') return <span className={`key key--face key--${g.label.toLowerCase()}`}>{g.label}</span>
  if (g.kind === 'tab') return <span className="key key--tab">{g.label}</span>
  if (g.kind === 'stick') return <span className="key key--stick">{g.label}</span>
  if (g.kind === 'menu')
    return (
      <span className="key key--face key--view" aria-label="Menu">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 4.5h9M3.5 8h9M3.5 11.5h9" />
        </svg>
      </span>
    )
  if (g.kind === 'view')
    return (
      <span className="key key--face key--view" aria-label="View">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <rect x="2.5" y="2.5" width="7" height="7" rx="1.2" />
          <rect x="6.5" y="6.5" width="7" height="7" rx="1.2" />
        </svg>
      </span>
    )
  return (
    <span className="key key--dpad" aria-label={g.dir === 'up' ? 'D-pad up' : g.dir === 'down' ? 'D-pad down' : 'D-pad up and down'}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path className="key__arm" d="M6 1h4v5h5v4h-5v5H6v-5H1V6h5z" />
        {(g.dir === 'up' || g.dir === 'updown') && <path className="key__lit" d="M6 1h4v5H6z" />}
        {(g.dir === 'down' || g.dir === 'updown') && <path className="key__lit" d="M6 10h4v5H6z" />}
        {g.dir === 'right' && <path className="key__lit" d="M10 6h5v4h-5z" />}
      </svg>
    </span>
  )
}

/** The prompt for `action` on the device in use. */
export function Key({ action }: { action: Action }) {
  const device = useDevice((s) => s.device)
  if (device === 'touch') return null // (the buttons themselves are on the screen)
  if (device === 'gamepad')
    return (
      <span className="keys">
        {PAD[action].map((g, i) => (
          <PadGlyph key={i} g={g} />
        ))}
      </span>
    )
  return (
    <span className="keys">
      {KEYBOARD[action].map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
    </span>
  )
}

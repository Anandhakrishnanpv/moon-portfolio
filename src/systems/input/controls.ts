/**
 * Keyboard and gamepad controls: one map from inputs to actions, read every frame by the systems that
 * need them.
 *
 *   W / ↑ forward · S / ↓ reverse · A / ← steer left · D / → steer right
 *   Shift turbo · Space brake · E interact · Esc leave an interaction · Q autodrive · R cinematic camera
 *
 * Gamepad (standard mapping: Xbox, PlayStation and most others in the browser):
 *   RT accelerate · LT reverse/brake (both analogue) · left stick steer · right stick look around
 *   RB turbo · X brake · A interact · B back · Y autodrive · View/Share cinematic camera
 *
 * Held actions are polled (`controls.held`); E and Esc are one-shot presses, delivered to listeners so
 * the interaction system (Phase 9) can claim them. Keys are released when the window loses focus, so a
 * key held while switching tabs never sticks.
 */

export type HeldAction = 'forward' | 'back' | 'left' | 'right' | 'turbo' | 'brake'
export type PressAction = 'interact' | 'exit' | 'autodrive' | 'cinematic'

const HELD: Record<string, HeldAction> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'turbo',
  ShiftRight: 'turbo',
  Space: 'brake',
}
const PRESS: Record<string, PressAction> = { KeyE: 'interact', Escape: 'exit', KeyQ: 'autodrive', KeyR: 'cinematic' }

const held: Record<HeldAction, boolean> = { forward: false, back: false, left: false, right: false, turbo: false, brake: false }
const listeners = new Set<(a: PressAction) => void>()
const locks = new Set<string>() // reasons the rover isn't driven: the opening, an open panel
const locked = () => locks.size > 0

/** The gamepad's state, polled once a frame (`pollGamepad`). */
const pad = { connected: false, throttle: 0, steer: 0, turbo: false, brake: false, lookX: 0, lookY: 0, buttons: [] as boolean[] }
const PAD_PRESS: Record<number, PressAction> = { 0: 'interact', 1: 'exit', 3: 'autodrive', 8: 'cinematic' }
const dead = (v: number, d = 0.15) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d))
const press = (a: PressAction) => {
  for (const fn of listeners) fn(a)
}

/** Reads the first connected gamepad (call once a frame); its buttons fire the same presses as keys. */
export function pollGamepad() {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []
  const g = Array.from(pads).find((p) => p && p.connected)
  pad.connected = !!g
  if (!g) {
    pad.throttle = pad.steer = pad.lookX = pad.lookY = 0
    pad.turbo = pad.brake = false
    return
  }
  const b = (i: number) => g.buttons[i]?.value ?? 0
  pad.throttle = dead(b(7), 0.05) - dead(b(6), 0.05)
  pad.steer = -dead(g.axes[0] ?? 0) // stick right = steer right (negative)
  pad.lookX = dead(g.axes[2] ?? 0)
  pad.lookY = dead(g.axes[3] ?? 0)
  pad.turbo = b(5) > 0.5
  pad.brake = b(2) > 0.5
  for (const [i, a] of Object.entries(PAD_PRESS)) {
    const down = b(+i) > 0.5
    if (down && !pad.buttons[+i]) press(a)
    pad.buttons[+i] = down
  }
}

export const controls = {
  held: held as Readonly<Record<HeldAction, boolean>>,
  /** −1…1: forward minus reverse. */
  throttle: () => (locked() ? 0 : clamp1((held.forward ? 1 : 0) - (held.back ? 1 : 0) + pad.throttle)),
  /** −1…1: left minus right (positive turns left, counter-clockwise seen from above). */
  steer: () => (locked() ? 0 : clamp1((held.left ? 1 : 0) - (held.right ? 1 : 0) + pad.steer)),
  turbo: () => !locked() && (held.turbo || pad.turbo),
  brake: () => !locked() && (held.brake || pad.brake),
  /** The right stick (−1…1 each): looking around. */
  look: () => ({ x: pad.lookX, y: pad.lookY }),
  gamepad: () => pad.connected,
  /** Any driving key held (W/A/S/D, arrows, Space): the driver taking over. */
  locked: () => locked(),
  driving: () => held.forward || held.back || held.left || held.right || held.brake || Math.abs(pad.throttle) > 0.2 || Math.abs(pad.steer) > 0.3 || pad.brake,
  /** While any lock is held (the opening, an open panel), the rover isn't driven. */
  setLock(reason: string, on: boolean) {
    if (on) locks.add(reason)
    else locks.delete(reason)
  },
  onPress(fn: (a: PressAction) => void) {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  },
}

function clamp1(v: number) {
  return Math.max(-1, Math.min(1, v))
}

function typing(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  return !!t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (typing(e)) return
    const h = HELD[e.code]
    if (h) {
      held[h] = true
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault() // no page scrolling
    }
    const p = PRESS[e.code]
    if (p && !e.repeat) press(p)
  })
  window.addEventListener('keyup', (e) => {
    const h = HELD[e.code]
    if (h) held[h] = false
  })
  window.addEventListener('blur', () => {
    for (const k of Object.keys(held) as HeldAction[]) held[k] = false
  })
}

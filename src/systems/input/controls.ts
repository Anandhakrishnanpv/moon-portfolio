/**
 * Keyboard controls: one map from keys to actions, read every frame by the systems that need them.
 *
 *   W / ↑ forward · S / ↓ reverse · A / ← steer left · D / → steer right
 *   Shift turbo · Space brake · E interact · Esc leave an interaction
 *
 * Held actions are polled (`controls.held`); E and Esc are one-shot presses, delivered to listeners so
 * the interaction system (Phase 9) can claim them. Keys are released when the window loses focus, so a
 * key held while switching tabs never sticks.
 */

export type HeldAction = 'forward' | 'back' | 'left' | 'right' | 'turbo' | 'brake'
export type PressAction = 'interact' | 'exit' | 'autodrive'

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
const PRESS: Record<string, PressAction> = { KeyE: 'interact', Escape: 'exit', KeyQ: 'autodrive' }

const held: Record<HeldAction, boolean> = { forward: false, back: false, left: false, right: false, turbo: false, brake: false }
const listeners = new Set<(a: PressAction) => void>()
const locks = new Set<string>() // reasons the rover isn't driven: the opening, an open panel
const locked = () => locks.size > 0

export const controls = {
  held: held as Readonly<Record<HeldAction, boolean>>,
  /** −1…1: forward minus reverse. */
  throttle: () => (locked() ? 0 : (held.forward ? 1 : 0) - (held.back ? 1 : 0)),
  /** −1…1: left minus right (positive turns left, counter-clockwise seen from above). */
  steer: () => (locked() ? 0 : (held.left ? 1 : 0) - (held.right ? 1 : 0)),
  turbo: () => !locked() && held.turbo,
  brake: () => !locked() && held.brake,
  /** Any driving key held (W/A/S/D, arrows, Space): the driver taking over. */
  locked: () => locked(),
  driving: () => held.forward || held.back || held.left || held.right || held.brake,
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
    if (p && !e.repeat) for (const fn of listeners) fn(p)
  })
  window.addEventListener('keyup', (e) => {
    const h = HELD[e.code]
    if (h) held[h] = false
  })
  window.addEventListener('blur', () => {
    for (const k of Object.keys(held) as HeldAction[]) held[k] = false
  })
}

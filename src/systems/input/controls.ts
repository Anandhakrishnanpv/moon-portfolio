import { noteInput } from './device'
import { ROCKET_FLIGHT } from '../flight/flight'

/**
 * Keyboard and gamepad controls: one map from inputs to actions, read every frame by the systems that
 * need them.
 *
 *   W / ↑ forward · S / ↓ reverse · A / ← steer left · D / → steer right
 *   Shift turbo · Space brake · E interact · Esc leave an interaction · Q autodrive · Y autodrive to the cave · R cinematic camera
 *   F get out of the rover and walk, or back in · C first person / behind, on foot (systems/player/onFoot.ts)
 *   L day / night · Tab pause map · N radio · P photo mode
 *   V controller vibration on/off (systems/input/haptics.ts) · O reset the rover: upright on the ground where it is
 *   2 the Perseverance-class rover in place of the buggy, and back (stores/ride.ts)
 *
 * Gamepad (standard mapping: Xbox, PlayStation and most others in the browser):
 *   RT accelerate · LT reverse/brake (both analogue) · left stick steer · right stick look around
 *   RB turbo · X brake · A interact · B back · Y autodrive · View/Share cinematic camera
 *   D-pad up get out / in · left stick click first person / behind (on foot)
 *   Menu pause map · D-pad right radio · right stick click photo mode · D-pad down reset the rover · D-pad left the Perseverance rover
 *
 * Touch (phones, tablets: components/TouchControls.tsx): an on-screen stick (analogue drive and steer),
 * held Brake and Turbo buttons (Turbo drives on its own too), Auto, Open and a menu; drag elsewhere to look
 * around, pinch to zoom.
 *
 * Held actions are polled (`controls.held`); E and Esc are one-shot presses, delivered to listeners so
 * the interaction system (Phase 9) can claim them. Keys are released when the window loses focus, so a
 * key held while switching tabs never sticks.
 */

export type HeldAction = 'forward' | 'back' | 'left' | 'right' | 'turbo' | 'brake'
export type PressAction = 'interact' | 'exit' | 'autodrive' | 'cinematic' | 'vehicle' | 'view' | 'map' | 'radio' | 'photo' | 'garage' | 'reset' | 'night' | 'caverun' | 'ride'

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
const PRESS: Record<string, PressAction> = {
  KeyE: 'interact',
  Escape: 'exit',
  KeyQ: 'autodrive',
  KeyF: 'vehicle',
  KeyC: 'view',
  KeyY: 'caverun',
  KeyR: 'cinematic',
  Tab: 'map',
  KeyN: 'radio',
  KeyP: 'photo',
  KeyG: 'garage',
  KeyO: 'reset',
  KeyL: 'night',
  // (2 is the rocket's while it flies: experience/rocket/Rocket.tsx)
  ...(ROCKET_FLIGHT ? {} : { Digit2: 'ride', Numpad2: 'ride' }),
}

const held: Record<HeldAction, boolean> = { forward: false, back: false, left: false, right: false, turbo: false, brake: false }
const listeners = new Set<(a: PressAction) => void>()
const locks = new Set<string>() // reasons the rover isn't driven: the opening, an open panel
const locked = () => locks.size > 0

/** The gamepad's state, polled once a frame (`pollGamepad`). */
const pad = { connected: false, throttle: 0, steer: 0, turbo: false, brake: false, lookX: 0, lookY: 0, buttons: [] as boolean[], nav: [] as boolean[] }
const PAD_PRESS: Record<number, PressAction> = {
  0: 'interact',
  1: 'exit',
  3: 'autodrive',
  8: 'cinematic',
  12: 'vehicle', // (D-pad up)
  10: 'view', // (left stick click)
  9: 'map',
  15: 'radio',
  11: 'photo',
  4: 'garage',
  13: 'reset', // (D-pad down)
}
/** Touch's state, set by the on-screen controls. */
const touch = { throttle: 0, steer: 0, turbo: false, brake: false, lookX: 0, lookY: 0, zoom: 1 }
const dead = (v: number, d = 0.15) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d))
const press = (a: PressAction) => {
  for (const fn of listeners) fn(a)
}

let padRef: Gamepad | null = null
/** The gamepad read this frame, if any (its vibration actuator: systems/input/haptics.ts). */
export const activeGamepad = () => padRef

/** Reads the first connected gamepad (call once a frame); its buttons fire the same presses as keys. */
export function pollGamepad() {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []
  const g = Array.from(pads).find((p) => p && p.connected)
  padRef = g ?? null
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
  // The D-pad's up and down also step through an open station's sections (as ↑/↓ do: StationUI.tsx).
  for (const [i, key] of [
    [12, 'ArrowUp'],
    [13, 'ArrowDown'],
  ] as const) {
    const down = b(i) > 0.5
    if (down && !pad.nav[i]) dispatchEvent(new KeyboardEvent('keydown', { key }))
    pad.nav[i] = down
  }
  // D-pad left: to the rocket and back (as key 2: experience/rocket/Rocket.tsx).
  const dl = b(14) > 0.5
  if (dl && !pad.nav[14] && ROCKET_FLIGHT) {
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2' }))
    dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit2', key: '2' }))
  }
  else if (dl && !pad.nav[14]) press('ride') // (D-pad left: the Perseverance-class rover and back)
  pad.nav[14] = dl
  // A controller in use: the prompts show its buttons (systems/input/device.ts).
  if (g.buttons.some((x) => x.value > 0.5) || g.axes.some((x) => Math.abs(x) > 0.4)) noteInput('gamepad')
}

export const controls = {
  held: held as Readonly<Record<HeldAction, boolean>>,
  /** the controller as it is, unaffected by locks (the rocket flies on it: RT thrust, LT retro, RB boost, left stick
   *  yaw, right stick pitch and roll) */
  pad: () => pad as Readonly<typeof pad>,
  /** −1…1: forward minus reverse. */
  throttle: () => (locked() ? 0 : clamp1((held.forward ? 1 : 0) - (held.back ? 1 : 0) + pad.throttle + (touch.turbo && touch.throttle > -0.2 ? 1 : touch.throttle))),
  /** −1…1: left minus right (positive turns left, counter-clockwise seen from above). */
  steer: () => (locked() ? 0 : clamp1((held.left ? 1 : 0) - (held.right ? 1 : 0) + pad.steer + touch.steer)),
  turbo: () => !locked() && (held.turbo || pad.turbo || touch.turbo),
  brake: () => !locked() && (held.brake || pad.brake || touch.brake),
  /** The right stick (−1…1 each): looking around. */
  look: () => ({ x: pad.lookX, y: pad.lookY }),
  gamepad: () => pad.connected,
  /** Any driving key held (W/A/S/D, arrows, Space): the driver taking over. */
  locked: () => locked(),
  driving: () =>
    held.forward ||
    held.back ||
    held.left ||
    held.right ||
    held.brake ||
    Math.abs(pad.throttle) > 0.2 ||
    Math.abs(pad.steer) > 0.3 ||
    pad.brake ||
    Math.abs(touch.throttle) > 0.2 ||
    Math.abs(touch.steer) > 0.3 ||
    touch.turbo ||
    touch.brake,
  /** Touch input (components/TouchControls.tsx): the stick, the held buttons, look drags and presses. */
  touch: {
    /** the stick as it is (the rocket flies on it: experience/rocket/Rocket.tsx) */
    state: () => ({ throttle: touch.throttle, steer: touch.steer }),
    stick(throttle: number, steer: number) {
      touch.throttle = clamp1(throttle)
      touch.steer = clamp1(steer)
    },
    hold(what: 'turbo' | 'brake', on: boolean) {
      touch[what] = on
    },
    /** A look drag (screen pixels), taken by the camera once a frame. */
    look(dx: number, dy: number) {
      touch.lookX += dx
      touch.lookY += dy
    },
    takeLook() {
      const d = { dx: touch.lookX, dy: touch.lookY }
      touch.lookX = touch.lookY = 0
      return d
    },
    /** A pinch: the camera's distance is multiplied by `k` (taken by the camera once a frame). */
    pinch(k: number) {
      touch.zoom *= k
    },
    takeZoom() {
      const k = touch.zoom
      touch.zoom = 1
      return k
    },
    press,
    release() {
      touch.throttle = touch.steer = 0
      touch.turbo = touch.brake = false
    },
  },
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
  if (t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return true
  // Reading the portfolio as text (index.html #portfolio, over the world, or the "View the Work" page:
  // components/Tour.tsx): keys scroll and follow links.
  return !!document.querySelector('#portfolio:target, #portfolio :target, body.no-webgl, body.is-work')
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
    if (p === 'map') e.preventDefault() // (Tab: not the browser's focus move)
    if (p && !e.repeat) press(p)
  })
  window.addEventListener('keyup', (e) => {
    const h = HELD[e.code]
    if (h) held[h] = false
  })
  window.addEventListener('blur', () => {
    for (const k of Object.keys(held) as HeldAction[]) held[k] = false
    touch.throttle = touch.steer = 0
    touch.turbo = touch.brake = false
  })
}

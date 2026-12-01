/**
 * Mouse for the third-person camera and the gun, as in a driving-and-shooting game: click the game to
 * capture the pointer; then moving the mouse looks around, the right button aims, the left fires. Esc
 * (the browser's own) releases it. Movement is accumulated and taken by the camera once per frame.
 * (Mouse events, not pointer events: a second button pressed while one is held raises no pointerdown.)
 */
export const mouse = {
  locked: false,
  dx: 0,
  dy: 0,
  aim: false, // right button held
  fire: false, // left button held
  lastMove: 0, // performance.now() of the last movement
  /** Takes the movement since the last call. */
  take() {
    const d = { dx: this.dx, dy: this.dy }
    this.dx = this.dy = 0
    return d
  },
}

let target: HTMLElement | null = null
let allowed = () => true

/** Captures the pointer on clicks on `el` (when `canLock()` says the game is playable). */
export function attachMouse(el: HTMLElement, canLock: () => boolean) {
  target = el
  allowed = canLock
}

if (typeof window !== 'undefined') {
  addEventListener('mousedown', (e: MouseEvent) => {
    if (!target || e.target !== target) return
    // (not on the start page: the game isn't being played, the cursor is the page's)
    if (document.body.dataset.started === '0') return
    if (!mouse.locked) {
      if (allowed()) target.requestPointerLock?.()
      return // (the capturing click doesn't fire)
    }
    if (e.button === 0) mouse.fire = true
    if (e.button === 2) mouse.aim = true
  })
  addEventListener('mouseup', (e: MouseEvent) => {
    if (e.button === 0) mouse.fire = false
    if (e.button === 2) mouse.aim = false
  })
  addEventListener('contextmenu', (e: MouseEvent) => {
    if (mouse.locked) e.preventDefault()
  })
  addEventListener('mousemove', (e: MouseEvent) => {
    if (!mouse.locked) return
    mouse.dx += e.movementX
    mouse.dy += e.movementY
    mouse.lastMove = performance.now()
  })
  document.addEventListener('pointerlockchange', () => {
    mouse.locked = document.pointerLockElement === target && !!target
    if (!mouse.locked) mouse.aim = mouse.fire = false
  })
  addEventListener('blur', () => (mouse.aim = mouse.fire = false))
}

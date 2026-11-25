import { create } from 'zustand'
import { flag } from '../../stores/profileFlags'

/**
 * A phone or tablet (a coarse pointer; `?x=touch` acts as one on a desktop), and how it is held:
 * `body.is-touch` carries every touch layout (styles/touch.css). The game is played in landscape: starting it
 * goes full screen and locks the screen sideways where the browser can (Android); where it can't (iPhone), a
 * notice asks for the phone to be turned and the game waits (components/RotateNotice.tsx).
 */
const coarse = () => typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || flag('touch'))
const upright = () => typeof innerWidth !== 'undefined' && innerHeight > innerWidth

export const useTouchDevice = create<{ touch: boolean; portrait: boolean; full: boolean }>(() => ({ touch: coarse(), portrait: upright(), full: false }))

/** Upright on a touch screen: the game waits to be turned. */
export const waitingToTurn = (s: { touch: boolean; portrait: boolean }) => s.touch && s.portrait

type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void> }
export const canFullscreen = () => typeof document !== 'undefined' && !!document.documentElement.requestFullscreen

/** Full screen and sideways (called from a tap: browsers allow it only then). Quietly nothing where not allowed. */
export async function goLandscape() {
  if (!useTouchDevice.getState().touch || flag('touch')) return
  try {
    if (canFullscreen() && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    await (screen.orientation as Lockable | undefined)?.lock?.('landscape')
  } catch {
    // (not allowed here: the turn notice does the job)
  }
}
/** Back to any way up (the portfolio page reads well upright). */
export function freeOrientation() {
  try {
    screen.orientation?.unlock?.()
  } catch {
    // (never locked)
  }
}
export function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void goLandscape()
}

if (typeof window !== 'undefined') {
  const read = () => {
    const s = { touch: coarse(), portrait: upright(), full: !!document.fullscreenElement }
    const was = useTouchDevice.getState()
    if (s.touch !== was.touch || s.portrait !== was.portrait || s.full !== was.full) useTouchDevice.setState(s)
    document.body?.classList.toggle('is-touch', s.touch)
  }
  read()
  addEventListener('resize', read)
  addEventListener('orientationchange', () => setTimeout(read, 120)) // (iPhone reports the old size at first)
  document.addEventListener('fullscreenchange', read)
  matchMedia('(pointer: coarse)').addEventListener('change', read)
  // No page zoom over the game by a stray pinch (iPhone ignores the viewport's own setting).
  document.addEventListener('gesturestart', (e) => {
    if (useTouchDevice.getState().touch && !document.body.classList.contains('is-work')) e.preventDefault()
  })
}

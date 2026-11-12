import { create } from 'zustand'
import { roverInput, wheelContacts } from '../../experience/rover/telemetry'
import { useInteraction } from '../interaction/interaction'
import { useWaypoint } from '../interaction/waypoint'
import { useAutodrive } from '../autodrive/autopilot'
import { activeGamepad } from './controls'

/**
 * Controller vibration (force feedback), from what the physics is doing — the same signals as the rover's
 * sounds (systems/audio/roverAudio.ts), so what you feel matches what you hear.
 *
 * Two kinds of feel are mixed every frame:
 *  - continuous layers, from the drive:
 *    · motor: a low hum on the light (high-frequency) motor, rising with load and speed; turbo adds to it
 *      and, on controllers with trigger motors (Xbox), buzzes the right trigger with the throttle;
 *    · ground: the heavy (low-frequency) motor follows the springs' work, so rough ground feels rough
 *      and a smooth plain is calm;
 *    · brakes: the left trigger pulses like ABS while braking at speed (the light motor, softly,
 *      elsewhere);
 *    · in the air everything fades out: a jump feels weightless until the landing.
 *  - pulses, from events: a landing (stronger the longer the airtime), a hard hit to a spring, a
 *    collision (a sudden loss of speed), and interface moments (a station in reach, a panel opening or
 *    closing, a waypoint reached, autodrive on or off), each with its own shape.
 *
 * Sent to the Gamepad API's vibration actuator ~30 times a second as short overlapping effects
 * ('trigger-rumble' where the controller has trigger motors, else 'dual-rumble'); stopped when the tab is
 * hidden. On phones (touch, Android) the events become short buzzes (navigator.vibrate): the continuous
 * layers would only drain the battery there. V switches vibration on and off (remembered).
 */

const KEY = 'moon_poto.haptics'
function loadOn() {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}
export const useHaptics = create<{ on: boolean; toggle: () => void }>((set, get) => ({
  on: loadOn(),
  toggle: () => {
    const on = !get().on
    try {
      localStorage.setItem(KEY, on ? '1' : '0')
    } catch {
      // (no storage: this visit only)
    }
    if (!on) stop()
    set({ on })
  },
}))

/** A pulse's shape: magnitudes (0…1) for the heavy and light motors and the triggers, over `dur` s. */
interface Pulse {
  t0: number
  dur: number
  strong: number
  weak: number
  lt: number
  rt: number
  attack: number // s to full
  /** Repeats inside the pulse (taps), 0 for one smooth shape. */
  taps: number
}
const pulses: Pulse[] = []
const now = () => performance.now() / 1000

function pulse(p: Partial<Omit<Pulse, 't0'>> & { dur: number }, phoneMs = 0) {
  if (!useHaptics.getState().on) return
  pulses.push({ t0: now(), strong: 0, weak: 0, lt: 0, rt: 0, attack: 0.008, taps: 0, ...p })
  if (pulses.length > 16) pulses.shift()
  if (phoneMs > 0) phoneBuzz(phoneMs)
}

/** The value of a pulse's envelope at time t (0…1): a fast attack, then an eased decay; taps chop it. */
function envelope(p: Pulse, t: number) {
  const x = t - p.t0
  if (x < 0 || x > p.dur) return 0
  const a = p.attack > 0 ? Math.min(1, x / p.attack) : 1
  const d = 1 - (x - Math.min(x, p.attack)) / Math.max(1e-3, p.dur - p.attack)
  let e = a * d * d
  if (p.taps > 0) {
    const ph = ((x / p.dur) * p.taps) % 1
    e = ph < 0.45 ? Math.max(e, 0.6) * (1 - x / p.dur) + 0.4 : 0
  }
  return e
}

// ── Events ──────────────────────────────────────────────────────────────────────────────────────────
/** Shapes for interface moments, kept light so they read as information, not impacts. */
export const hapticEvents = {
  landing: (k: number) => pulse({ dur: 0.18 + 0.2 * k, strong: 0.45 + 0.55 * k, weak: 0.3 + 0.4 * k, attack: 0.006 }, Math.round(25 + 35 * k)),
  springHit: (k: number) => pulse({ dur: 0.09 + 0.07 * k, strong: 0.25 + 0.45 * k, weak: 0.15, attack: 0.004 }, k > 0.5 ? 18 : 0),
  collision: (k: number) => pulse({ dur: 0.22 + 0.15 * k, strong: 0.6 + 0.4 * k, weak: 0.5 + 0.3 * k, lt: 0.3 * k, rt: 0.3 * k, attack: 0.003 }, Math.round(30 + 40 * k)),
  inReach: () => pulse({ dur: 0.16, weak: 0.32, taps: 2 }, 12),
  panelOpen: () => pulse({ dur: 0.32, weak: 0.28, strong: 0.12, attack: 0.16 }, 20),
  panelClose: () => pulse({ dur: 0.1, weak: 0.22, attack: 0.004 }, 10),
  waypoint: () => pulse({ dur: 0.42, weak: 0.4, strong: 0.15, taps: 3 }, 0),
  autodrive: (on: boolean) => pulse({ dur: on ? 0.12 : 0.08, weak: on ? 0.3 : 0.18, rt: on ? 0.25 : 0, attack: 0.004 }, 10),
}

function phoneBuzz(ms: number) {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return
  if (!document.body.classList.contains('is-touch')) return
  try {
    navigator.vibrate(ms)
  } catch {
    // (not allowed yet: needs a user gesture first)
  }
}

if (typeof window !== 'undefined') {
  useInteraction.subscribe((s, prev) => {
    if (s.nearby && s.nearby !== prev.nearby && !s.open) hapticEvents.inReach()
    if (s.open && !prev.open) hapticEvents.panelOpen()
    if (!s.open && prev.open) hapticEvents.panelClose()
  })
  useWaypoint.subscribe((s, prev) => {
    if (s.reached.length > prev.reached.length) hapticEvents.waypoint()
  })
  useAutodrive.subscribe((s, prev) => {
    if (s.on !== prev.on) hapticEvents.autodrive(s.on)
  })
  addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.code === 'KeyV' && !e.repeat && !(e.target instanceof HTMLInputElement)) useHaptics.getState().toggle()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
}

// ── The drive, per frame ────────────────────────────────────────────────────────────────────────────
const last = new Float32Array(6)
let primed = false,
  lastOn = 6,
  air = 0,
  lastSpeed = 0,
  sent = 0,
  silent = true,
  absPhase = 0
const layer = { strong: 0, weak: 0, lt: 0, rt: 0 }
const SEND_EVERY = 1 / 30 // s
const EFFECT_MS = 100 // each effect overlaps the next send: no gaps

/** Per frame (the rover's useFrame, after the physics): follows the drive and sends the mix. */
export function updateHaptics(dt: number, driving: boolean) {
  dt = Math.min(Math.max(dt, 0), 0.1)
  const t = now()
  const v = Math.abs(wheelContacts[0].speed)
  let work = 0,
    hit = 0,
    on = 0
  for (let i = 0; i < 6; i++) {
    const w = wheelContacts[i]
    if (w.contact) on++
    const sv = primed && dt > 0 ? (last[i] - w.susp) / dt : 0 // + compressing
    last[i] = w.susp
    work += Math.abs(sv)
    if (w.contact) hit = Math.max(hit, sv)
  }
  primed = true

  // Events from the drive.
  if (driving) {
    if (on === 0) air += dt
    if (on > 0 && lastOn === 0 && air > 0.25) hapticEvents.landing(Math.min(1, (air - 0.25) / 1.2))
    else if (hit > 0.9) hapticEvents.springHit(Math.min(1, (hit - 0.9) * 0.7))
    // A collision: speed lost far faster than the brakes can (≥ 6 m/s² beyond braking's ~2.5).
    const dv = dt > 0 ? (lastSpeed - v) / dt : 0
    if (on > 0 && lastSpeed > 1.5 && dv > 9) hapticEvents.collision(Math.min(1, (dv - 9) / 25 + 0.3))
  }
  if (on > 0) air = 0
  lastOn = on
  lastSpeed = v

  // Continuous layers (eased so they swell and settle rather than switch).
  const grounded = on > 0 && driving
  const load = Math.min(1, Math.abs(roverInput.throttle) * (0.5 + Math.min(1, v / 4)))
  const rough = Math.min(1, work / 6)
  const turbo = roverInput.turbo && roverInput.throttle > 0
  const braking = (roverInput.brake || roverInput.throttle * Math.sign(wheelContacts[0].speed) < 0) && v > 1 && on > 0
  absPhase = (absPhase + dt * 11) % 1 // ABS: ~11 pulses a second
  const target = {
    weak: grounded ? Math.min(0.5, (v > 0.2 || load > 0 ? 0.03 : 0) + 0.11 * load + 0.025 * Math.min(1, v / 8) + (turbo ? 0.12 : 0) + (braking ? 0.08 : 0)) : 0,
    strong: grounded ? Math.min(0.7, rough * 0.5 * Math.min(1, v / 2.5 + 0.2)) : 0,
    lt: braking ? (absPhase < 0.5 ? 0.55 : 0.12) * Math.min(1, v / 4) : 0,
    rt: grounded && turbo ? 0.25 + 0.2 * roverInput.throttle : 0,
  }
  const k = 1 - Math.exp(-dt / 0.06)
  layer.weak += (target.weak - layer.weak) * k
  layer.strong += (target.strong - layer.strong) * k
  layer.lt = target.lt // (the ABS pulse is its own shape)
  layer.rt += (target.rt - layer.rt) * k

  send(t)
}

/** Mixes layers and pulses and sends them to the controller (throttled). Also called with no rover. */
function send(t: number) {
  if (t - sent < SEND_EVERY) return
  sent = t
  const pad = activeGamepad()
  const act = pad?.vibrationActuator as (GamepadHapticActuator & { effects?: string[] }) | undefined
  for (let i = pulses.length - 1; i >= 0; i--) if (t - pulses[i].t0 > pulses[i].dur) pulses.splice(i, 1)
  if (!act || !useHaptics.getState().on) return
  let strong = layer.strong,
    weak = layer.weak,
    lt = layer.lt,
    rt = layer.rt
  for (const p of pulses) {
    const e = envelope(p, t)
    strong = Math.max(strong, p.strong * e)
    weak = Math.max(weak, p.weak * e)
    lt = Math.max(lt, p.lt * e)
    rt = Math.max(rt, p.rt * e)
  }
  const c = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 1000) / 1000
  if (strong + weak + lt + rt < 0.01) {
    if (!silent) void act.reset?.().catch(() => {})
    silent = true
    return
  }
  silent = false
  const triggers = Array.isArray(act.effects) && act.effects.includes('trigger-rumble')
  const params = { startDelay: 0, duration: EFFECT_MS, strongMagnitude: c(strong), weakMagnitude: c(weak) }
  try {
    if (triggers) void act.playEffect('trigger-rumble' as GamepadHapticEffectType, { ...params, leftTrigger: c(lt), rightTrigger: c(rt) } as GamepadEffectParameters).catch(() => {})
    else void act.playEffect('dual-rumble', params).catch(() => {})
  } catch {
    // (the controller went away mid-call)
  }
}

/** Stops all vibration at once. */
export function stop() {
  pulses.length = 0
  layer.strong = layer.weak = layer.lt = layer.rt = 0
  const act = activeGamepad()?.vibrationActuator as GamepadHapticActuator | undefined
  void act?.reset?.().catch(() => {})
  silent = true
}

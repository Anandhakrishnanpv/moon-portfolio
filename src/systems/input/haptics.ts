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
 * Tuned to feel physical rather than mechanical (2026-11-20: the first tuning felt flat and harsh on an
 * Xbox controller — a constant buzz on the light motor, hard-edged pulses, a square-wave ABS):
 *  - continuous layers, from the drive, mostly on the heavy (low-frequency) motor, where a rumble reads as
 *    ground rather than as a buzz:
 *    · ground: the springs' work and the speed, with a slow organic texture (rolling over regolith), so
 *      rough ground rumbles and a smooth plain is nearly still;
 *    · motor: only a faint texture on the light motor at speed, a little more at turbo; on controllers
 *      with trigger motors (Xbox) turbo hums softly in the right trigger with the throttle;
 *    · brakes: a gentle ABS wave in the left trigger while braking at speed;
 *    · in the air everything fades out: a jump feels weightless until the landing.
 *  - pulses, from events: a landing, a hard hit to a spring, a collision, footsteps on foot, and interface
 *    moments (a station in reach, a panel opening or closing, a waypoint, autodrive), each with a soft
 *    rise (15–40 ms) and a smooth fall; taps are rounded bumps.
 * Everything goes through one mild master curve. Sent to the Gamepad API's vibration actuator as long
 * overlapping effects (200 ms), resent only when the feel changes or the effect is half used (at most 30
 * times a second), so it flows instead of stepping; 'trigger-rumble' where the controller has trigger
 * motors, else 'dual-rumble'; stopped when the tab is hidden. On phones (touch, Android) the events become
 * short buzzes (navigator.vibrate). V switches vibration on and off (remembered).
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

/** A pulse's envelope at time t (0…1): a soft rise (smoothstep), then a smooth fall; taps are rounded bumps. */
function envelope(p: Pulse, t: number) {
  const x = t - p.t0
  if (x < 0 || x > p.dur) return 0
  if (p.taps > 0) {
    // Each tap a sin² bump; later ones a little softer.
    const ph = ((x / p.dur) * p.taps) % 1
    return Math.sin(Math.PI * ph) ** 2 * (1 - 0.35 * (x / p.dur))
  }
  const u = p.attack > 0 ? Math.min(1, x / p.attack) : 1
  const rise = u * u * (3 - 2 * u)
  const f = (x - Math.min(x, p.attack)) / Math.max(1e-3, p.dur - p.attack)
  const fall = 0.5 + 0.5 * Math.cos(Math.PI * f) // (eases out to zero: no click at the end)
  return rise * fall
}

// ── Events ──────────────────────────────────────────────────────────────────────────────────────────
/** Shapes for the drive's impacts and the interface's moments: impacts weighty but soft-edged, interface
 * moments light, so they read as information. */
export const hapticEvents = {
  landing: (k: number) => pulse({ dur: 0.26 + 0.24 * k, strong: 0.32 + 0.38 * k, weak: 0.08 + 0.14 * k, attack: 0.025 }, Math.round(20 + 30 * k)),
  springHit: (k: number) => pulse({ dur: 0.13 + 0.07 * k, strong: 0.14 + 0.24 * k, weak: 0.04, attack: 0.018 }, k > 0.5 ? 14 : 0),
  collision: (k: number) =>
    pulse({ dur: 0.3 + 0.15 * k, strong: 0.38 + 0.32 * k, weak: 0.16 + 0.18 * k, lt: 0.12 * k, rt: 0.12 * k, attack: 0.015 }, Math.round(25 + 30 * k)),
  footstep: (k: number) => pulse({ dur: 0.1 + 0.04 * k, strong: 0.07 + 0.09 * k, weak: 0.015, attack: 0.02 }),
  inReach: () => pulse({ dur: 0.26, weak: 0.14, strong: 0.05, taps: 2 }, 12),
  panelOpen: () => pulse({ dur: 0.36, weak: 0.12, strong: 0.07, attack: 0.14 }, 18),
  panelClose: () => pulse({ dur: 0.16, weak: 0.1, strong: 0.03, attack: 0.025 }, 10),
  waypoint: () => pulse({ dur: 0.54, weak: 0.16, strong: 0.09, taps: 3 }, 0),
  autodrive: (on: boolean) => pulse({ dur: on ? 0.18 : 0.12, weak: on ? 0.12 : 0.08, rt: on ? 0.1 : 0, attack: 0.03 }, 10),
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
const SEND_MIN = 1 / 30 // s between sends at most
const SEND_KEEP = 0.1 // s: resend at least this often (the effect is twice as long: never a gap)
const EFFECT_MS = 200
const CHANGE = 0.025 // resend sooner once any channel has moved this much
const sentMix = { strong: 0, weak: 0, lt: 0, rt: 0 }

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

  // Continuous layers (eased: they swell and settle rather than switch; quicker up than down).
  const grounded = on > 0 && driving
  const load = Math.min(1, Math.abs(roverInput.throttle) * (0.5 + Math.min(1, v / 4)))
  const rough = Math.min(1, work / 6)
  const speed = Math.min(1, v / 8)
  const turbo = roverInput.turbo && roverInput.throttle > 0
  const braking = (roverInput.brake || roverInput.throttle * Math.sign(wheelContacts[0].speed) < 0) && v > 1 && on > 0
  absPhase = (absPhase + dt * 8) % 1 // ABS: ~8 soft pulses a second
  // The regolith's texture: a slow, uneven swell (two incommensurate waves), only while rolling.
  const texture = 0.55 + 0.25 * Math.sin(t * 2 * Math.PI * 6.3) + 0.2 * Math.sin(t * 2 * Math.PI * 9.7 + 1.3)
  const target = {
    strong: grounded ? Math.min(0.45, rough * 0.3 * Math.min(1, v / 2.5 + 0.2) + speed * 0.07 * texture + 0.03 * load) : 0,
    weak: grounded ? Math.min(0.2, speed * 0.025 * texture + (turbo ? 0.045 : 0)) : 0,
    lt: braking ? 0.2 * (0.5 + 0.5 * Math.sin(absPhase * 2 * Math.PI)) * Math.min(1, v / 4) : 0,
    rt: grounded && turbo ? 0.08 + 0.08 * roverInput.throttle : 0,
  }
  const ease = (from: number, to: number) => from + (to - from) * (1 - Math.exp(-dt / (to > from ? 0.09 : 0.22)))
  layer.strong = ease(layer.strong, target.strong)
  layer.weak = ease(layer.weak, target.weak)
  layer.lt = ease(layer.lt, target.lt)
  layer.rt = ease(layer.rt, target.rt)

  send(t)
}

/** One mild master curve: small values stay as they are, strong ones are compressed (never a jolt). */
const master = (x: number) => (x <= 0 ? 0 : Math.min(0.75, 0.82 * Math.pow(x, 1.12)))

/** Mixes layers and pulses and sends them to the controller (only when needed). Also called with no rover. */
function send(t: number) {
  if (t - sent < SEND_MIN) return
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
  const c = (x: number) => Math.round(master(x) * 1000) / 1000
  if (strong + weak + lt + rt < 0.01) {
    if (!silent) void act.reset?.().catch(() => {})
    silent = true
    sent = t
    return
  }
  // Resend only when the feel has changed, or the running effect is half used.
  const moved = Math.max(Math.abs(strong - sentMix.strong), Math.abs(weak - sentMix.weak), Math.abs(lt - sentMix.lt), Math.abs(rt - sentMix.rt))
  if (!silent && moved < CHANGE && t - sent < SEND_KEEP) return
  sent = t
  sentMix.strong = strong
  sentMix.weak = weak
  sentMix.lt = lt
  sentMix.rt = rt
  silent = false
  const triggers = Array.isArray(act.effects) && act.effects.includes('trigger-rumble')
  const params = { startDelay: 0, duration: EFFECT_MS, strongMagnitude: c(strong), weakMagnitude: c(weak) }
  try {
    if (triggers)
      void act
        .playEffect('trigger-rumble' as GamepadHapticEffectType, { ...params, leftTrigger: c(lt), rightTrigger: c(rt) } as GamepadEffectParameters)
        .catch(() => {})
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

import * as THREE from 'three'
import { create } from 'zustand'
import { createNpc, stepNpc, type Npc } from './npcDriver'
import { GREET, MEETINGS, SCIENCE, SHOW, TAG, TAG_END, VISIT, YIELD, type Line, type Who } from '../../content/twins'

/**
 * The twins' story (content/twins.ts) played on top of their survey (npcDriver.ts): Percy, the careful
 * elder, and Opti, the restless younger. Story beats take a rover over with an `override` for a while and
 * let it go back to its survey after.
 *
 *  - Meeting: when their routes cross (within 28 m, neither busy), both stop, drive to a few metres apart,
 *    turn to face each other, look at each other, and talk over the radio; Opti sometimes spins for joy.
 *  - Visiting: every few minutes Opti breaks off to go and find his brother (and a meeting follows).
 *  - The player: Percy stops, turns his mast to look and says a polite line; Opti either shows off (a full
 *    turn on the spot) or tags along behind the player for a while, then goes back to scouting.
 *  - Asides: a line at a survey site, a line while waiting for the player to move.
 * Lines play as radio captions (components/RadioCaptions.tsx) when the player is within earshot.
 */

// (every loop takes in all seven stations; speeds up a little since 2026-12-01)
export const percy = createNpc({ id: 'percy', order: [3, 5, 1, 6, 2, 7, 4], start: [0, -26, 18], cruise: 2.8, science: 10 })
export const opti = createNpc({ id: 'opti', order: [6, 2, 4, 7, 1, 5, 3], start: [0, 18, -26], cruise: 3.5, science: 6 })
// the relay: the mapper round the stations in order, the courier the other way round
export const vega = createNpc({ id: 'vega', order: [1, 2, 3, 4, 5, 6, 7], start: [3, -16, 14], cruise: 3.1, science: 5 })
export const juno = createNpc({ id: 'juno', order: [7, 6, 5, 4, 3, 2, 1], start: [5, -15, -14], cruise: 3.4, science: 4 })
export const TWIN_NPCS: Record<Who, Npc> = { percy, opti, vega, juno }
const BOTH = [percy, opti, vega, juno]
const RELAY = [vega, juno]

/** The radio caption now: who speaks and what (null: silence). */
export const useRadio = create<{ who: Who | null; text: string; key: number }>(() => ({ who: null, text: '', key: 0 }))

const EARSHOT = 45 // m
const LINE_S = 3.6 // s a line stays up

type Beat =
  | { kind: 'none' }
  | { kind: 'meet'; t: number; lines: Line[]; spin: boolean; endAt: number; spun: boolean }
  | { kind: 'visit'; t: number }
  | { kind: 'show'; t: number }
  | { kind: 'tag'; t: number }
  | { kind: 'greet'; t: number }

export const story = {
  beat: { kind: 'none' } as Beat, // (Opti's, or both during a meeting)
  percyBeat: { kind: 'none' } as Beat,
  meetCool: 40, // s until they may meet again
  visitCool: 150,
  playerCool: { percy: 0, opti: 0, vega: 0, juno: 0 } as Record<Who, number>,
  asideCool: 0,
  meetings: 0,
  queue: [] as { at: number; who: Who; text: string }[],
  t: 0,
  player: null as THREE.Vector3 | null,
}

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]

/** Say a line (if the player can hear whoever says it), now or `delay` s from now. */
function say(who: Who, text: string, delay = 0) {
  story.queue.push({ at: story.t + delay, who, text })
}
function heard(who: Who) {
  const p = story.player
  return !!p && p.distanceTo(TWIN_NPCS[who].pos) < EARSHOT
}

const v = new THREE.Vector3()

/** Advance both rovers and their story by dt. */
export function stepTwins(dt: number, player: THREE.Vector3 | null) {
  story.t += dt
  story.player = player
  story.meetCool -= dt
  story.visitCool -= dt
  story.playerCool.percy -= dt
  story.playerCool.opti -= dt
  story.playerCool.vega -= dt
  story.playerCool.juno -= dt
  story.asideCool -= dt
  const world = { player, others: BOTH }
  const d = percy.pos.distanceTo(opti.pos)
  const busy = (n: Npc) => n.mode === 'science' || n.mode === 'planning'
  const near = (n: Npc, r: number) => !!player && player.distanceTo(n.pos) < r

  // ── Opti's (and the pair's) beats ──
  const b = story.beat
  if (b.kind === 'none') {
    if (d < 28 && story.meetCool <= 0 && !busy(percy) && !busy(opti)) {
      // Their routes cross: a meeting.
      const lines = MEETINGS[story.meetings++ % MEETINGS.length]
      story.beat = { kind: 'meet', t: 0, lines, spin: Math.random() < 0.5, endAt: -1, spun: false }
      story.percyBeat = { kind: 'none' }
    } else if (near(opti, 16) && story.playerCool.opti <= 0 && opti.mode !== 'science') {
      // The player: show off, or tag along.
      if (Math.random() < 0.5) {
        story.beat = { kind: 'show', t: 0 }
        opti.override = { kind: 'face', target: player!.clone() }
        say('opti', pick(GREET.opti))
      } else {
        story.beat = { kind: 'tag', t: 0 }
        say('opti', pick(TAG))
      }
      story.playerCool.opti = 75
    } else if (story.visitCool <= 0 && d > 40 && !busy(opti)) {
      story.beat = { kind: 'visit', t: 0 }
      say('opti', pick(VISIT))
      story.visitCool = 210
    }
  } else if (b.kind === 'meet') {
    b.t += dt
    if (b.endAt < 0 || b.t < b.endAt) {
      // Drive to a few metres apart, face each other, look at each other.
      for (const [n, other] of [
        [percy, opti],
        [opti, percy],
      ] as [Npc, Npc][]) {
        if (b.endAt < 0 && n.pos.distanceTo(other.pos) > 6.5) n.override = { kind: 'goto', target: other.pos.clone(), within: 6 }
        else n.override = { kind: 'face', target: other.pos.clone() }
        n.look = v.copy(other.pos).addScaledVector(other.up, 2.1).clone()
      }
      // Close enough: talk.
      if (b.endAt < 0 && percy.pos.distanceTo(opti.pos) < 8) {
        b.lines.forEach(([who, text], i) => say(who, text, 0.6 + i * (LINE_S + 0.4)))
        b.endAt = b.t + 0.6 + b.lines.length * (LINE_S + 0.4) + 0.6
      }
    } else if (b.spin && !b.spun) {
      // Opti, pleased: a spin on the spot before they part.
      percy.override = null
      opti.override = { kind: 'spin', left: Math.PI * 2 }
      b.spun = true
    } else if (!b.spin || opti.override?.kind !== 'spin') end()
    if (b.t > 70) end() // (they couldn't get together: give up)
  } else if (b.kind === 'visit') {
    b.t += dt
    opti.override = { kind: 'goto', target: percy.pos.clone(), within: 9 }
    if (d < 12 || b.t > 90) {
      story.beat = { kind: 'none' }
      opti.override = null
      story.meetCool = Math.min(story.meetCool, 0)
    }
  } else if (b.kind === 'show') {
    b.t += dt
    if (b.t > 1.8 && b.t < 2) {
      opti.override = { kind: 'spin', left: Math.PI * 2 }
      say('opti', pick(SHOW), 0.4)
    }
    if (b.t > 2 && opti.override?.kind === 'hold') opti.override = null
    if (b.t > 2 && !opti.override) story.beat = { kind: 'none' }
    if (player) opti.look = player
  } else if (b.kind === 'tag') {
    b.t += dt
    if (player) {
      opti.override = { kind: 'goto', target: player.clone(), within: 8 }
      opti.look = player
    }
    if (b.t > 26 || !near(opti, 60)) {
      say('opti', pick(TAG_END))
      opti.override = null
      story.beat = { kind: 'none' }
    }
  }

  // ── Percy's own beats (outside meetings): the player near — stop, look, a polite word ──
  const pb = story.percyBeat
  if (story.beat.kind !== 'meet') {
    if (pb.kind === 'none' && near(percy, 14) && story.playerCool.percy <= 0 && percy.mode !== 'science') {
      story.percyBeat = { kind: 'greet', t: 0 }
      say('percy', pick(GREET.percy))
      story.playerCool.percy = 80
    } else if (pb.kind === 'greet') {
      pb.t += dt
      percy.override = pb.t < 4 && player ? { kind: 'face', target: player.clone() } : null
      if (player) percy.look = player
      if (pb.t >= 4) story.percyBeat = { kind: 'none' }
    }
  }

  // ── Asides: at a site, waiting for the player ──
  // the relay: a greeting when you come near (they don't stop: they've a loop to run)
  for (const n of RELAY) {
    const who = n.cfg.id as Who
    if (story.playerCool[who] <= 0 && near(n, 14) && heard(who)) {
      say(who, pick(GREET[who]))
      story.playerCool[who] = 75
    }
  }
  for (const who of ['percy', 'opti', 'vega', 'juno'] as Who[]) {
    const n = TWIN_NPCS[who]
    if (story.asideCool > 0 || !heard(who)) continue
    if (n.mode === 'science' && n.modeT > 2 && n.modeT < 2 + dt * 1.5) {
      say(who, pick(SCIENCE[who]))
      story.asideCool = 20
    } else if (n.mode === 'yielding' && n.modeT > 1.5 && n.modeT < 1.5 + dt * 1.5) {
      say(who, pick(YIELD[who]))
      story.asideCool = 12
    }
  }

  stepNpc(percy, dt, world)
  stepNpc(opti, dt, world)
  stepNpc(vega, dt, world)
  stepNpc(juno, dt, world)

  // ── The radio: due lines, if within earshot ──
  for (let i = 0; i < story.queue.length; i++) {
    const q = story.queue[i]
    if (q.at > story.t) continue
    story.queue.splice(i--, 1)
    if (heard(q.who)) useRadio.setState((s) => ({ who: q.who, text: q.text, key: s.key + 1 }))
  }
  const r = useRadio.getState()
  if (r.who && story.t - lastLineAt(r.key) > LINE_S) useRadio.setState({ who: null })
}

const lineTimes = new Map<number, number>()
function lastLineAt(key: number) {
  if (!lineTimes.has(key)) lineTimes.set(key, story.t)
  if (lineTimes.size > 50) lineTimes.clear()
  return lineTimes.get(key)!
}

function end() {
  for (const n of BOTH) n.override = null
  story.beat = { kind: 'none' }
  story.meetCool = 150
}

// (for the QA scripts)
if (import.meta.env.DEV) (globalThis as unknown as { __twins: typeof TWIN_NPCS }).__twins = TWIN_NPCS

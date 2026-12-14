import * as THREE from 'three'
import { CRACK, VILLAGES, VILLAGE_R } from '../../content/villages'
import { CENTRE, chartPoint, groundPoint } from '../../experience/world/planet'
import { KEEP, rng } from '../workers/layout'
import { DAY as DAY_LEN } from '../../experience/world/sunClock'

/**
 * The mini workers (docs/MINI-WORKERS.md): a people of small one-wheeled bots, half the worker rovers' size, with
 * children a third, living in six villages on the open ground (content/villages.ts). By day they work and play in
 * routines — small loops with a start, a middle and an end — picked by their role, their village, the hour and
 * what's near: inspecting, digging, recharging facing the Sun, gossiping in pairs, carrying crates to the Market,
 * listening to the storyteller, and games (races to a rock and back, tag, follow-the-leader, dancing in a ring).
 * They wave at the player who stops by, and scatter from one who drives through fast. At night they go to the
 * Crack (systems/crowd/ritual.ts takes them from their village at dusk and brings them back at dawn).
 *
 * The simulation only: drawn by experience/minis/Minis.tsx, heard by systems/audio/miniVoices.ts. Near the camera
 * every frame, further every other, far off a few times a second (as the worker rovers: systems/workers/fleet.ts).
 */
export type Role = 'worker' | 'child' | 'elder' | 'teller'
/** Faces on the screen (experience/minis/miniLook): what they feel. */
export const MOOD = { calm: 0, happy: 1, surprised: 2, sleepy: 3, cross: 4, rapt: 5, talk: 6, red: 7 } as const
export type Act =
  | 'idle'
  | 'wander'
  | 'inspect'
  | 'dig'
  | 'recharge'
  | 'gossip'
  | 'listen'
  | 'tell'
  | 'game'
  | 'carry'
  | 'wave'
  | 'scatter'
  | 'sleep'
  | 'ritual'
  | 'trail'
  | 'curious'

export interface Game {
  kind: 'race' | 'tag' | 'follow' | 'dance'
  village: number
  members: Mini[]
  phase: number
  t: number
  /** race: the start and the rock; tag: who's it; dance: the ring's centre */
  a: THREE.Vector3
  b: THREE.Vector3
  it: number
  winner: number
}

export interface Mini {
  id: number
  home: number
  role: Role
  /** scale against the worker rovers' model (1.63 m): ~0.9 m grown, ~0.6 m a child */
  size: number
  name: string
  pos: THREE.Vector3
  fwd: THREE.Vector3
  up: THREE.Vector3
  speed: number
  /** pose */
  wheel: number
  lean: number
  leanV: number
  roll: number
  yawRate: number
  headYaw: number
  headPitch: number
  /** a hop: height off the ground (m, own scale) and its speed; and a squash on landing */
  hop: number
  hopV: number
  squash: number
  /** a spin for joy (rad left) */
  spinLeft: number
  mood: number
  /** how much it's chattering (0…1), and a queue of voice events for the audio */
  talk: number
  scanning: number
  act: Act
  actT: number
  actLen: number
  target: THREE.Vector3
  look: THREE.Vector3 | null
  lookPlayer: boolean
  game: Game | null
  partner: Mini | null
  carry: number
  /** carrying: where to (a village) */
  dest: number
  stuck: number
  /** far ones are stepped a few times a second: seconds owed, and how long since */
  owed: number
  ext: number
  /** the ritual's bookkeeping (systems/crowd/ritual.ts) */
  line: number
  /**
   * What it wants, 0…1, rising and falling with what it does (decide() weighs them): energy (spent moving and
   * working, back recharging or asleep), company (lonely alone, met by talk, stories and games), fun (games, a
   * wave, the fan club) and work (an itch to do its trade, eased by doing it).
   */
  need: { energy: number; company: number; fun: number; work: number }
  /** Who it is, 0…1, fixed: how much it seeks company, how hard it works, how curious, how bold. */
  trait: { social: number; diligent: number; curious: number; bold: number }
  /** What it thinks of the player, −1…1: down when they scatter it, up when they stop by, wave, are followed. */
  trust: number
  /** filing through the stair's door (ritual.ts): in single file, they don't shoulder each other off it */
  file?: boolean
  r: () => number
}

export interface VillagePlace {
  centre: THREE.Vector3
  up: THREE.Vector3
  /** places in it, chart offsets from its centre (props: Minis.tsx draws them there) */
  crates: THREE.Vector3[]
  lamps: THREE.Vector3[]
  stone: THREE.Vector3
  rock: THREE.Vector3
  chart: { x: number; z: number }
}

/** Somewhere not the ground (the Crack's causeway: systems/crowd/ritual.ts): puts p on it and says so. */
export const ground = { fix: null as null | ((p: THREE.Vector3) => boolean) }
export const minis: Mini[] = []
export const villages: VillagePlace[] = []
export const crack = { p: new THREE.Vector3() }
let ready = false
export const minisReady = () => ready

export interface CrowdWorld {
  cam: THREE.Vector3
  player: THREE.Vector3 | null
  playerSpeed: number
  /** the hour (world/daynight.ts clock.t, s since sunrise) */
  clock: number
  night: number
}

/** Voice events for the audio (miniVoices.ts): who, and what. Consumed each frame. */
export type Voice = 'chat' | 'giggle' | 'squeak' | 'cheer' | 'sigh' | 'hum' | 'chirp'
export const voices: { m: Mini; v: Voice }[] = []
const say = (m: Mini, v: Voice) => voices.length < 32 && voices.push({ m, v })

const SYL = ['pa', 'ti', 'ko', 'mu', 'bi', 'lo', 'ze', 'nu', 'ra', 'fi', 'do', 'wu']
const nameOf = (r: () => number) => {
  const a = SYL[Math.floor(r() * SYL.length)],
    b = SYL[Math.floor(r() * SYL.length)]
  return (a[0].toUpperCase() + a.slice(1) + b + (r() < 0.4 ? '-' + (1 + Math.floor(r() * 9)) : '')).replace(/(.)\1/, '$1')
}

const v1 = new THREE.Vector3(),
  v2 = new THREE.Vector3(),
  v3 = new THREE.Vector3(),
  want = new THREE.Vector3()

/** A point in village vi at chart offset (dx east, dz south) m. */
export function villagePoint(vi: number, dx: number, dz: number, out = new THREE.Vector3()) {
  const v = VILLAGES[vi]
  return chartPoint(v.x + dx, v.z + dz, 0, out)
}

/** Lays the villages out and peoples them (once). */
export function createMinis() {
  if (ready) return
  ready = true
  chartPoint(CRACK.x, CRACK.z, 0, crack.p)
  const r = rng(4242)
  VILLAGES.forEach((v) => {
    const centre = chartPoint(v.x, v.z)
    const ring = (n: number, rad: number, off = 0) =>
      Array.from({ length: n }, (_, k) => {
        const a = off + (k / n) * Math.PI * 2
        return new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad)
      })
    villages.push({
      centre,
      up: centre.clone().sub(CENTRE).normalize(),
      crates: ring(5, 15, 0.4).map((p) => p.add(new THREE.Vector3((r() - 0.5) * 4, 0, (r() - 0.5) * 4))),
      lamps: ring(6, VILLAGE_R - 2, 0.15),
      stone: new THREE.Vector3(-9, 0, 6),
      rock: new THREE.Vector3(20, 0, -10),
      chart: { x: v.x, z: v.z },
    })
  })
  // The people: in each village 22 grown, 2 elders, 6 children; the Nursery 18 children more; a storyteller at
  // the Market and at the Lookout. 200 in all.
  let id = 0
  const add = (vi: number, role: Role) => {
    const rr = rng(1000 + id * 7919)
    const a = rr() * Math.PI * 2,
      d = 4 + rr() * (VILLAGE_R - 6)
    const pos = villagePoint(vi, Math.cos(a) * d, Math.sin(a) * d)
    const up = pos.clone().sub(CENTRE).normalize()
    const fwd = new THREE.Vector3(rr() - 0.5, 0, rr() - 0.5)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    const size = role === 'child' ? 0.36 + rr() * 0.05 : role === 'elder' ? 0.6 : 0.52 + rr() * 0.06
    minis.push({
      id: id++,
      home: vi,
      role,
      size,
      name: nameOf(rr),
      pos,
      fwd,
      up,
      speed: 0,
      wheel: rr() * 6,
      lean: 0,
      leanV: 0,
      roll: 0,
      yawRate: 0,
      headYaw: 0,
      headPitch: 0,
      hop: 0,
      hopV: 0,
      squash: 0,
      spinLeft: 0,
      mood: MOOD.calm,
      talk: 0,
      scanning: 0,
      act: 'idle',
      actT: 0,
      actLen: 1 + rr() * 4,
      target: pos.clone(),
      look: null,
      lookPlayer: false,
      game: null,
      partner: null,
      carry: 0,
      dest: -1,
      stuck: 0,
      owed: 0,
      ext: 0,
      line: -1,
      need: { energy: 0.5 + rr() * 0.5, company: rr() * 0.6, fun: rr() * 0.6, work: rr() * 0.7 },
      trait: { social: rr(), diligent: role === 'child' ? rr() * 0.3 : 0.3 + rr() * 0.7, curious: role === 'child' ? 0.5 + rr() * 0.5 : rr(), bold: rr() },
      trust: 0,
      r: rr,
    })
  }
  VILLAGES.forEach((v, vi) => {
    for (let k = 0; k < 22; k++) add(vi, 'worker')
    for (let k = 0; k < 2; k++) add(vi, 'elder')
    for (let k = 0; k < (v.kind === 'nursery' ? 24 : 6); k++) add(vi, 'child')
    if (v.kind === 'market' || v.kind === 'lookout') add(vi, 'teller')
  })
}

// ── Choosing what to do ──

/** Who's following the player now (the fan club, routine 19). */
export const trailers: Mini[] = []
function setAct(m: Mini, a: Act, len: number) {
  if (m.act === 'trail' && a !== 'trail') trailers.splice(trailers.indexOf(m), 1)
  m.act = a
  m.actT = 0
  m.actLen = len
  m.look = null
  m.lookPlayer = false
  if (a !== 'gossip') m.partner = null
}

function randomSpot(m: Mini, vi: number, rad = VILLAGE_R - 4, out = m.target) {
  const a = m.r() * Math.PI * 2,
    d = 3 + Math.sqrt(m.r()) * rad
  return villagePoint(vi, Math.cos(a) * d, Math.sin(a) * d, out)
}

const free = (o: Mini) => o.act !== 'trail' && o.act !== 'game' && o.act !== 'gossip' && o.act !== 'carry' && o.act !== 'tell' && o.act !== 'listen' && o.act !== 'ritual' && o.act !== 'sleep' && o.act !== 'scatter'

function startGame(vi: number, kind: Game['kind'], who: Mini[]) {
  const g: Game = { kind, village: vi, members: who, phase: 0, t: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), it: 0, winner: -1 }
  const V = villages[vi]
  if (kind === 'race') {
    villagePoint(vi, -14, 8, g.a)
    villagePoint(vi, V.rock.x, V.rock.z, g.b)
  } else if (kind === 'dance') villagePoint(vi, 6, 10, g.a)
  for (const m of who) {
    setAct(m, 'game', 999)
    m.game = g
  }
}

/** A grown-up's day: work and talk, by its village's trade. */
function decide(m: Mini, w: CrowdWorld) {
  m.game = null
  const r = m.r()
  const kind = VILLAGES[m.home].kind
  const V = villages[m.home]
  m.mood = MOOD.calm
  if (m.role === 'teller') {
    setAct(m, 'tell', 40 + m.r() * 20)
    villagePoint(m.home, V.stone.x, V.stone.z, m.target)
    return
  }
  if (m.role === 'child') {
    // children: a game with the others about, or running about
    const kids = minis.filter((o) => o.home === m.home && o.role === 'child' && o !== m && o.act !== 'game' && free(o) && o.pos.distanceToSquared(m.pos) < 30 * 30)
    if (kids.length >= 3 && r < 0.4) {
      const kinds: Game['kind'][] = ['race', 'tag', 'follow', 'dance']
      startGame(m.home, kinds[Math.floor(m.r() * kinds.length)], [m, ...kids.slice(0, 2 + Math.floor(m.r() * 3))])
      return
    }
    setAct(m, 'wander', 4 + m.r() * 6)
    randomSpot(m, m.home)
    return
  }
  // Grown-ups: each choice scored by what it wants now, who it is and the hour, plus a little chance; the best
  // one that can be done here and now wins.
  const N = m.need,
    T = m.trait
  const hour = w.clock / DAY_LEN // (0 sunrise … 1 sunset)
  const workK = hour < 0.35 ? 1.2 : hour > 0.75 ? 0.7 : 1 // (work in the morning, talk toward evening)
  const talkK = hour > 0.75 ? 1.35 : 1
  const market = VILLAGES.findIndex((v) => v.kind === 'market')
  const teller = minis.find((o) => o.home === m.home && o.act === 'tell')
  const mate = minis.find((o) => o !== m && o.home === m.home && o.role !== 'child' && free(o) && o.act !== 'game' && o.pos.distanceToSquared(m.pos) < 22 * 22)
  const near = m.role === 'worker' ? minis.filter((o) => o.home === m.home && o !== m && o.role === 'worker' && free(o) && o.act !== 'game' && o.pos.distanceToSquared(m.pos) < 25 * 25) : []
  const carriers = minis.reduce((n, o) => n + (o.act === 'carry' ? 1 : 0), 0)
  const opts: [string, number][] = [
    ['rest', (1 - N.energy) ** 2 * 1.8 + (N.energy < 0.2 ? 1 : 0)],
    ['talk', mate ? N.company * (0.5 + T.social) * talkK : -1],
    ['listen', teller ? N.company * 0.6 + T.curious * 0.5 : -1],
    ['play', near.length >= 3 ? N.fun * (0.4 + T.bold * 0.6) * talkK : -1],
    ['carry', m.role === 'worker' && carriers < 10 ? N.work * T.diligent * 0.8 * workK * Math.min(1, N.energy * 2) : -1],
    ['trade', N.work * (0.5 + T.diligent) * workK * Math.min(1, N.energy * 2.5)],
    ['wander', 0.12 + T.curious * 0.22],
  ]
  let pick = 'wander',
    best = -1
  for (const [k, s] of opts) {
    const sc = s < 0 ? -1 : s + m.r() * 0.25
    if (sc > best) {
      best = sc
      pick = k
    }
  }
  if (pick === 'rest') {
    setAct(m, 'recharge', 14 + (1 - N.energy) * 30)
    randomSpot(m, m.home)
    return
  }
  if (pick === 'carry') {
    setAct(m, 'carry', 600)
    m.dest = m.home === market ? (m.id * 7) % VILLAGES.length : market
    if (m.dest === m.home) m.dest = (m.home + 1) % VILLAGES.length
    m.carry = 1
    villagePoint(m.dest, 0, 0, m.target)
    return
  }
  if (pick === 'play') {
    startGame(m.home, kind === 'yard' || kind === 'quarry' ? 'race' : 'dance', [m, ...near.slice(0, 3 + Math.floor(m.r() * 3))])
    return
  }
  if (pick === 'listen' && teller) {
    setAct(m, 'listen', 25 + m.r() * 30)
    m.partner = teller
    return
  }
  if (pick === 'talk' && mate) {
    const o = mate
    setAct(m, 'gossip', 8 + m.r() * 10 + T.social * 8)
    setAct(o, 'gossip', m.actLen)
    m.partner = o
    o.partner = m
    v1.copy(m.pos).lerp(o.pos, 0.5)
    m.target.copy(v1).addScaledVector(v2.copy(m.pos).sub(o.pos).normalize(), 0.9)
    o.target.copy(v1).addScaledVector(v2.negate(), 0.9)
    return
  }
  if (pick === 'wander') {
    setAct(m, 'wander', 3 + m.r() * 5)
    randomSpot(m, m.home)
    return
  }
  // the trades
  const work: Act[] =
    kind === 'quarry' ? ['dig', 'dig', 'inspect'] : kind === 'lookout' ? ['recharge', 'inspect', 'inspect'] : kind === 'tinker' ? ['inspect', 'inspect', 'dig'] : ['inspect', 'dig', 'inspect']
  const a = work[Math.floor(m.r() * work.length)]
  setAct(m, a, a === 'recharge' ? 14 + m.r() * 16 : a === 'dig' ? 10 + m.r() * 8 + T.diligent * 6 : 7 + m.r() * 5)
  if (a === 'inspect') {
    // a crate or a lamp, to look over
    const ps = m.r() < 0.6 ? V.crates : V.lamps
    const p = ps[Math.floor(m.r() * ps.length)]
    villagePoint(m.home, p.x + (m.r() - 0.5) * 3, p.z + 2 + m.r(), m.target)
    m.look = villagePoint(m.home, p.x, p.z)
  } else randomSpot(m, m.home)
  void r
}

/**
 * What each thing it does takes from or gives to its wants (per second), and the slow drift of them all: tired as
 * it goes, lonely alone, bored, an itch to work.
 */
function stepNeeds(m: Mini, dt: number) {
  const N = m.need
  const moving = Math.abs(m.speed) > 0.3
  let e = -(moving ? 0.004 : 0.0012),
    c = 0.003 * (0.5 + m.trait.social),
    f = m.role === 'child' ? 0.006 : 0.002,
    k = m.role === 'child' ? 0 : 0.003 * (0.4 + m.trait.diligent)
  switch (m.act) {
    case 'recharge':
      e = 0.03
      break
    case 'sleep':
      e = 0.012
      break
    case 'dig':
    case 'carry':
      e -= 0.004
      k = -0.015
      break
    case 'inspect':
      k = -0.012
      break
    case 'gossip':
    case 'listen':
    case 'tell':
      c = -0.025
      break
    case 'game':
      c = -0.012
      f = -0.03
      e -= 0.003
      break
    case 'wave':
    case 'trail':
    case 'curious':
      f = -0.02
      c = -0.006
      break
  }
  N.energy = Math.min(1, Math.max(0, N.energy + e * dt))
  N.company = Math.min(1, Math.max(0, N.company + c * dt))
  N.fun = Math.min(1, Math.max(0, N.fun + f * dt))
  N.work = Math.min(1, Math.max(0, N.work + k * dt))
}

// ── Moving ──

const ACCEL = 2.2,
  BRAKE = 4,
  SPIN = 2.4

function bearing(m: Mini, to: THREE.Vector3) {
  const f = to.dot(m.fwd),
    l = to.dot(v3.crossVectors(m.up, m.fwd))
  return Math.atan2(l, f)
}

/** Push the wanted direction away from what's near; never inside a keep-out, the player, or another. */
function avoid(m: Mini, dir: THREE.Vector3, w: CrowdWorld, near: Mini[]) {
  const push = (p: THREE.Vector3, r: number, reach: number) => {
    v2.copy(m.pos).sub(p)
    v2.addScaledVector(m.up, -v2.dot(m.up))
    const d = v2.length()
    if (d > r + reach || d < 1e-3) return
    dir.addScaledVector(v2, (((r + reach - d) / reach) * 1.5) / d)
  }
  // (a keep-out: pushed off it, and round it — along its edge on the side the way lies, so nobody stalls head-on
  // against one, or circles behind it for ever)
  for (const k of KEEP)
    if (Math.abs(k.p.x - m.pos.x) < k.r + 10 && Math.abs(k.p.z - m.pos.z) < k.r + 10) {
      v2.copy(m.pos).sub(k.p)
      v2.addScaledVector(m.up, -v2.dot(m.up))
      const d = v2.length()
      if (d > k.r + 6 || d < 1e-3) continue
      v2.divideScalar(d)
      const into = -dir.dot(v2)
      push(k.p, k.r, 6)
      if (into > 0) {
        v3.crossVectors(m.up, v2)
        if (v3.dot(dir) < 0) v3.negate()
        dir.addScaledVector(v3, into * 2 * ((k.r + 6 - d) / 6))
      }
    }
  for (const o of near) if (o !== m && !(m.file && o.file) && Math.abs(o.pos.x - m.pos.x) < 3 && Math.abs(o.pos.z - m.pos.z) < 3) push(o.pos, (o.size + m.size) * 0.7, 1.2)
  if (w.player) push(w.player, 3, 4)
  dir.addScaledVector(m.up, -dir.dot(m.up)).normalize()
}
function keepOut(m: Mini, w: CrowdWorld, near: Mini[]) {
  const out = (p: THREE.Vector3, r: number) => {
    v2.copy(m.pos).sub(p)
    v2.addScaledVector(m.up, -v2.dot(m.up))
    const d = v2.length()
    if (d >= r || d < 1e-4) return
    m.pos.addScaledVector(v2, (r - d) / d)
  }
  for (const k of KEEP) if (Math.abs(k.p.x - m.pos.x) < k.r && Math.abs(k.p.z - m.pos.z) < k.r && Math.abs(k.p.y - m.pos.y) < k.r) out(k.p, k.r)
  if (w.player) out(w.player, 3.1) // (the rover is ~3 m long: at 2.4 m they stood inside its ends — owner, "glitches", 2026-12-14)
  for (const o of near) if (o !== m && !(m.file && o.file) && Math.abs(o.pos.x - m.pos.x) < 1.2 && Math.abs(o.pos.z - m.pos.z) < 1.2) out(o.pos, (o.size + m.size) * 0.55)
}

/** Drive toward `to` at up to `top` m/s, stopping within `within`; true once there. */
function driveTo(m: Mini, to: THREE.Vector3, top: number, within: number, c: Ctl) {
  want.copy(to).sub(m.pos)
  const d = want.length()
  if (d < within) return true
  c.steer = want
  c.spd = Math.min(top, Math.max(0.5, (d - within) * 1.2))
  return false
}
interface Ctl {
  steer: THREE.Vector3 | null
  spd: number
  spin: number
}
const ctl: Ctl = { steer: null, spd: 0, spin: 0 }

/** Face a point (turning on the spot); true once facing it. */
function face(m: Mini, p: THREE.Vector3, c: Ctl) {
  const a = bearing(m, v1.copy(p).sub(m.pos))
  if (Math.abs(a) > 0.15) {
    c.spin = Math.sign(a) * SPIN
    return false
  }
  return true
}

function hop(m: Mini, v = 1.6) {
  if (m.hop <= 0.001) m.hopV = v
}

// ── Each routine, a frame ──

function stepAct(m: Mini, dt: number, w: CrowdWorld, c: Ctl) {
  const top = m.role === 'child' ? 3.2 : m.role === 'elder' ? 1.4 : 2.4
  const V = villages[m.home]
  switch (m.act) {
    case 'idle':
      m.look = null
      if (Math.sin(m.actT * 0.9 + m.id) > 0.97) m.headYaw += 0
      break
    case 'wander':
      if (driveTo(m, m.target, top * 0.7, 0.8, c)) m.actT = Math.max(m.actT, m.actLen)
      break
    case 'inspect':
      if (driveTo(m, m.target, top * 0.7, 0.9, c)) {
        if (m.look && face(m, m.look, c)) {
          m.scanning = Math.min(1, m.scanning + dt * 3)
          if (m.r() < dt * 0.3) say(m, 'hum')
        }
      } else m.actT = Math.min(m.actT, 1)
      break
    case 'dig':
      if (driveTo(m, m.target, top * 0.7, 0.8, c)) {
        // the body dips and digs: a quick bob forward, a puff of dust (Minis.tsx), now and then a pleased hop
        m.lean = 0.32 + Math.sin(m.actT * 9) * 0.12
        m.headPitch = 0.4
        if (m.r() < dt * 0.15) hop(m, 1.1)
      } else m.actT = Math.min(m.actT, 1)
      break
    case 'recharge':
      // turned to the Sun, eyes half shut, a slow fill (the face: sleepy)
      if (driveTo(m, m.target, top * 0.6, 0.8, c)) {
        m.mood = MOOD.sleepy
        if (m.r() < dt * 0.05) say(m, 'sigh')
      }
      break
    case 'gossip': {
      const o = m.partner
      if (!o || o.act !== 'gossip') {
        m.actT = m.actLen
        break
      }
      if (driveTo(m, m.target, top * 0.7, 0.5, c) && face(m, o.pos, c)) {
        // turns to talk: one, then the other; glances at the player passing
        const mine = Math.sin(m.actT * 0.8 + (m.id < o.id ? 0 : Math.PI)) > 0
        m.talk = mine ? 1 : 0
        m.mood = mine ? MOOD.talk : m.r() < dt * 0.4 ? MOOD.surprised : m.mood === MOOD.surprised ? MOOD.surprised : MOOD.calm
        if (mine && m.r() < dt * 1.4) say(m, 'chat')
        if (m.r() < dt * 0.08) say(m, 'giggle')
      }
      m.look = o.pos
      break
    }
    case 'tell':
      if (driveTo(m, m.target, 1.2, 0.6, c)) {
        // the storyteller: speaking with its whole body, turning from one side of its listeners to the other
        m.talk = Math.sin(m.actT * 0.35) > -0.6 ? 1 : 0
        m.mood = m.talk ? MOOD.talk : MOOD.calm
        const a = Math.sin(m.actT * 0.3) * 0.9
        m.headYaw = a
        if (m.talk && m.r() < dt * 1.6) say(m, 'chat')
        if (m.r() < dt * 0.05) hop(m, 1.2)
      }
      break
    case 'listen': {
      const t = m.partner
      if (!t || t.act !== 'tell') {
        m.actT = m.actLen
        break
      }
      // an arc in front of the teller, facing it
      if (m.actT < dt * 1.5) {
        const k = (m.id % 9) / 8 - 0.5
        const ring = 3.2 + (m.id % 3) * 1.3
        v1.copy(t.fwd).applyAxisAngle(t.up, k * 2.2).multiplyScalar(ring)
        m.target.copy(t.pos).add(v1)
      }
      if (driveTo(m, m.target, top * 0.6, 0.6, c) && face(m, t.pos, c)) {
        m.mood = t.talk && Math.sin(m.actT * 0.5 + m.id) > 0.92 ? MOOD.surprised : MOOD.rapt
        if (m.mood === MOOD.surprised && m.r() < dt * 0.6) say(m, 'squeak')
      }
      m.look = t.pos
      break
    }
    case 'carry':
      if (driveTo(m, m.target, top, 3, c)) {
        // delivered: set it down, a happy hop, and home again (empty)
        if (m.carry) {
          m.carry = 0
          hop(m)
          say(m, 'chirp')
          m.dest = m.home
          villagePoint(m.home, 0, 0, m.target)
        } else m.actT = m.actLen
      }
      break
    case 'trail': {
      // the fan club: a few follow the player about, a few metres behind, in a loose line; home when they're
      // too far from it, or the player's off too fast
      if (m.line !== -3 && (!w.player || m.pos.distanceTo(V.centre) > 140 || m.pos.distanceTo(w.player) > 45)) {
        setAct(m, 'wander', 0.1)
        villagePoint(m.home, 0, 0, m.target)
        break
      }
      if (!w.player) break
      const k = trailers.indexOf(m)
      want.copy(w.player).addScaledVector(v3.copy(m.pos).sub(w.player).normalize(), 4 + k * 1.8)
      m.look = w.player
      m.mood = MOOD.happy
      const d = m.pos.distanceTo(want)
      driveTo(m, want, Math.min(top * 2.2, 1 + d * 0.9), 1.2, c)
      if (m.r() < dt * 0.12) say(m, m.role === 'child' ? 'giggle' : 'chirp')
      if (d < 1.5 && m.r() < dt * 0.08) hop(m, 1.4)
      break
    }
    case 'wave':
      if (w.player) {
        face(m, w.player, c)
        m.look = w.player
        m.lookPlayer = true
        m.mood = MOOD.happy
        if (m.actT > 0.4 && m.actT < 0.5) {
          hop(m, 2)
          say(m, m.role === 'child' ? 'giggle' : 'chirp')
        }
      }
      break
    case 'curious':
      // a slow orbit round the stopped rover at arm's length, scanning it; off if it moves
      if (!w.player || w.playerSpeed > 2) {
        m.actT = m.actLen
        break
      }
      {
        const ang = m.actT * 0.35 + m.id
        v1.copy(m.pos).sub(w.player)
        v1.addScaledVector(m.up, -v1.dot(m.up)).normalize().applyAxisAngle(m.up, 0.5)
        want.copy(w.player).addScaledVector(v1, 3.6)
        driveTo(m, want, top * 0.5, 0.5, c)
        m.look = w.player
        m.lookPlayer = true
        m.scanning = 1
        m.mood = Math.sin(ang * 3) > 0.7 ? MOOD.surprised : MOOD.happy
        if (m.r() < dt * 0.3) say(m, 'chirp')
      }
      break
    case 'scatter':
      if (w.player) {
        want.copy(m.pos).sub(w.player)
        want.addScaledVector(m.up, -want.dot(m.up))
        c.steer = want
        c.spd = top * 1.4
        m.mood = MOOD.surprised
      }
      break
    case 'sleep':
      // night, at home: in a ring round the village's middle, screens dimmed
      if (driveTo(m, m.target, top * 0.6, 0.6, c)) m.mood = MOOD.sleepy
      break
    case 'game':
      stepGame(m, dt, c, top)
      break
    case 'ritual':
      // (ritual.ts sets where: the way to the Crack, up the causeway, and home at dawn)
      m.mood = MOOD.rapt
      if (driveTo(m, m.target, 6, 1.2, c)) m.actT = Math.max(m.actT, 1e6)
      break
  }
  void V
}

function stepGame(m: Mini, dt: number, c: Ctl, top: number) {
  const g = m.game
  if (!g) {
    m.act = 'idle'
    m.actT = m.actLen = 0
    return
  }
  const i = g.members.indexOf(m)
  m.mood = MOOD.happy
  if (g.kind === 'race') {
    // line up at the start; a count of three; to the rock and back; the winner spins
    const lane = (i - (g.members.length - 1) / 2) * 1.6
    v1.copy(g.b).sub(g.a)
    v2.crossVectors(m.up, v1).normalize()
    if (g.phase === 0) {
      want.copy(g.a).addScaledVector(v2, lane)
      if (driveTo(m, want, top * 0.6, 0.5, c)) face(m, g.b, c)
      m.talk = 0.4
    } else if (g.phase === 1) {
      m.mood = MOOD.surprised
      face(m, g.b, c)
    } else if (g.phase === 2 && m.line !== 1) {
      want.copy(g.b).addScaledVector(v2, lane)
      if (driveTo(m, want, top * 1.25, 1.2, c)) m.line = 1
    } else if (g.phase === 2) {
      want.copy(g.a).addScaledVector(v2, lane)
      if (driveTo(m, want, top * 1.25, 1.2, c) && g.winner < 0) {
        g.winner = m.id
        m.spinLeft = Math.PI * 4
        say(m, 'cheer')
        hop(m, 2.2)
      }
    }
    if (g.phase === 3) {
      m.mood = g.winner === m.id ? MOOD.happy : MOOD.sleepy
      if (g.winner === m.id && m.r() < dt * 2) hop(m, 1.6)
    }
  } else if (g.kind === 'tag') {
    const it = g.members[g.it]
    if (m === it) {
      m.mood = MOOD.cross
      let best: Mini | null = null,
        bd = Infinity
      for (const o of g.members)
        if (o !== m && o.pos.distanceToSquared(m.pos) < bd) {
          bd = o.pos.distanceToSquared(m.pos)
          best = o
        }
      if (best && g.t > 1.5) {
        driveTo(m, best.pos, top * 1.15, 0.2, c)
        if (bd < 1.1) {
          g.it = g.members.indexOf(best)
          g.t = 0
          say(best, 'squeak')
          hop(best, 2)
        }
      }
    } else {
      want.copy(m.pos).sub(it.pos)
      want.addScaledVector(m.up, -want.dot(m.up))
      const d = want.length()
      // run from it, but stay in the village
      v1.copy(villages[g.village].centre).sub(m.pos)
      if (v1.length() > VILLAGE_R - 6) want.addScaledVector(v1.normalize(), 6)
      if (d < 9) {
        c.steer = want
        c.spd = top * (d < 4 ? 1.1 : 0.6)
        if (d < 3 && m.r() < dt * 2) say(m, 'giggle')
      }
    }
  } else if (g.kind === 'follow') {
    // in a line behind the first, wherever it goes
    if (i === 0) {
      if (driveTo(m, m.target, top * 0.8, 1.2, c)) randomSpot(m, g.village, VILLAGE_R - 6)
      if (m.r() < dt * 0.3) say(m, 'chirp')
    } else {
      const ahead = g.members[i - 1]
      want.copy(ahead.pos).addScaledVector(ahead.fwd, -1.3)
      driveTo(m, want, top * 1.1, 0.4, c)
    }
  } else if (g.kind === 'dance') {
    // round a ring, hopping in time, singing
    const n = g.members.length
    const a = g.t * 0.45 + (i / n) * Math.PI * 2
    villagePoint(g.village, 6 + Math.cos(a) * 3.6, 10 + Math.sin(a) * 3.6, want)
    driveTo(m, want, top, 0.15, c)
    if (Math.floor(g.t / 0.8) !== Math.floor((g.t - dt) / 0.8) && (i + Math.floor(g.t / 0.8)) % 2 === 0) hop(m, 1.4)
    m.talk = 0.6
    if (m.r() < dt * 0.5) say(m, 'hum')
  }
}

function stepGames(dt: number) {
  const seen = new Set<Game>()
  for (const m of minis) {
    const g = m.game
    if (!g || seen.has(g)) continue
    seen.add(g)
    g.t += dt
    if (g.kind === 'race') {
      if (g.phase === 0 && g.t > 7) {
        g.phase = 1
        g.t = 0
        for (const o of g.members) o.line = 0
      } else if (g.phase === 1 && g.t > 3) {
        g.phase = 2
        g.t = 0
        say(g.members[0], 'cheer')
      } else if (g.phase === 2 && (g.winner >= 0 ? g.t > 6 : g.t > 40)) {
        g.phase = 3
        g.t = 0
      } else if (g.phase === 3 && g.t > 4) end(g)
    } else if (g.t > (g.kind === 'dance' ? 30 : 35)) end(g)
  }
}
function end(g: Game) {
  for (const m of g.members) {
    if (m.game !== g) continue
    m.game = null
    m.line = -1
    m.act = 'idle'
    m.actT = m.actLen = 0
  }
}

// ── One mini, one step ──

function stepMini(m: Mini, dt: number, w: CrowdWorld, near: Mini[]) {
  m.actT += dt
  const c = ctl
  c.steer = null
  c.spd = 0
  c.spin = 0
  m.talk *= Math.max(0, 1 - dt * 2)
  if (m.act !== 'inspect') m.scanning = Math.max(0, m.scanning - dt * 3)

  stepNeeds(m, dt)
  // the player close by: a wave if they've stopped; out of the way if they come fast. What they did before counts:
  // one scattered keeps further off and frowns, one waved at and visited comes closer, looks the rover over, follows.
  if (w.player && m.act !== 'ritual' && m.act !== 'sleep') {
    const d = m.pos.distanceTo(w.player)
    const wary = Math.max(0, -m.trust)
    if (w.playerSpeed > 6 - wary * 2 && d < 11 + wary * 8 && m.act !== 'scatter' && m.act !== 'carry') {
      if (m.game) end(m.game)
      setAct(m, 'scatter', 2 + m.r() * 1.5 + wary * 2)
      say(m, 'squeak')
      if (d < 8) m.trust = Math.max(-1, m.trust - 0.3) // (nearly run down: it remembers)
    } else if (w.playerSpeed < 1.5 && d < 13 + Math.max(0, m.trust) * 8) {
      m.trust = Math.min(1, m.trust + dt * 0.01) // (they stopped by, quietly)
      const keen = (0.5 + m.trait.bold * 0.5) * (1 + m.trust)
      if (d > 4 && free(m) && m.act !== 'wave' && m.act !== 'trail' && m.act !== 'curious' && m.r() < dt * 0.25 * keen) {
        if (m.trust < -0.35) {
          // still cross about last time: a look, a frown, and on with its day
          setAct(m, 'wave', 1.5)
          m.mood = MOOD.cross
        } else if (trailers.length < 6 && m.role !== 'elder' && m.role !== 'teller' && m.r() < (m.role === 'child' ? 0.5 : 0.15) * (1 + m.trust)) {
          // the fan club
          setAct(m, 'trail', 40 + m.r() * 50)
          trailers.push(m)
          say(m, 'cheer')
          m.trust = Math.min(1, m.trust + 0.1)
        } else if (m.r() < m.trait.curious * 0.7) {
          // up close to look the rover over, round it, then back to what it was at
          setAct(m, 'curious', 6 + m.r() * 6)
          m.target.copy(m.pos)
        } else {
          setAct(m, 'wave', 2.5)
          m.trust = Math.min(1, m.trust + 0.05)
        }
      }
    }
  }
  // the hour and its wants, on its face when it's at a loose end
  if ((m.act === 'idle' || m.act === 'wander') && m.need.energy < 0.2) m.mood = MOOD.sleepy
  if (m.actT > m.actLen && m.act !== 'game' && m.act !== 'ritual' && m.act !== 'sleep') decide(m, w)

  stepAct(m, dt, w, c)

  // steer (stepAct sets c.steer)
  let turn = 0
  let st: THREE.Vector3 | null
  if (m.spinLeft > 0) {
    const s = Math.min(m.spinLeft, dt * 9)
    m.spinLeft -= s
    turn = s
    c.spd = 0
  } else if ((st = c.steer as THREE.Vector3 | null) && st.lengthSq() > 1e-6) {
    st.addScaledVector(m.up, -st.dot(m.up)).normalize()
    avoid(m, st, w, near)
    const ang = bearing(m, st)
    if (Math.abs(ang) > 1.3 && Math.abs(m.speed) < 0.5) {
      c.spd = 0
      c.spin = Math.sign(ang) * SPIN
    } else {
      turn = THREE.MathUtils.clamp(ang * 4 * dt, -2.6 * dt, 2.6 * dt)
      c.spd *= THREE.MathUtils.clamp(1 - Math.abs(ang) / 1.5, 0.3, 1)
    }
  }
  if (c.spin) {
    turn = THREE.MathUtils.clamp(c.spin * dt, -1, 1)
    c.spd = 0
  }
  m.fwd.applyAxisAngle(m.up, turn)
  m.yawRate = THREE.MathUtils.lerp(m.yawRate, turn / Math.max(dt, 1e-4), Math.min(1, dt * 6))
  m.stuck = c.spd > 0.3 && Math.abs(m.speed) < 0.1 ? m.stuck + dt : 0
  if (m.stuck > 3 && m.act !== 'game' && m.act !== 'ritual') {
    m.stuck = 0
    m.actT = m.actLen
  }

  // move
  const v0 = m.speed
  const a = c.spd > m.speed ? ACCEL : BRAKE
  m.speed += THREE.MathUtils.clamp(c.spd - m.speed, -a * dt, a * dt)
  if (Math.abs(m.speed) > 1e-3) m.pos.addScaledVector(m.fwd, m.speed * dt)
  keepOut(m, w, near)
  // (the ground's finest relief only where it shows: past 60 m from the camera the 2 m features, past 160 m — over the
  // horizon on this moon — the 6 m ones; each finer level costs several times more, and this runs for every mini moving)
  const cd2 = m.pos.distanceToSquared(w.cam)
  if (!ground.fix?.(m.pos)) groundPoint(m.pos, m.pos, cd2 < 3600 ? 0.45 : cd2 < 25600 ? 2 : 6)
  m.up.copy(m.pos).sub(CENTRE).normalize()
  m.fwd.addScaledVector(m.up, -m.fwd.dot(m.up)).normalize()

  // pose: the wheel, lean and bank (it balances on one wheel), the hop and its squash, the head
  const acc = (m.speed - v0) / Math.max(dt, 1e-4)
  m.wheel += (m.speed * dt) / (0.38 * m.size) + turn * 0.4
  if (m.act !== 'dig') {
    const leanTo = THREE.MathUtils.clamp(acc * 0.07 + m.speed * 0.04, -0.25, 0.3)
    m.leanV += ((leanTo - m.lean) * 70 - m.leanV * 9) * Math.min(dt, 0.05)
    m.lean = THREE.MathUtils.clamp(m.lean + m.leanV * Math.min(dt, 0.05), -0.32, 0.4)
  }
  m.roll = THREE.MathUtils.lerp(m.roll, THREE.MathUtils.clamp(-m.yawRate * m.speed * 0.09, -0.25, 0.25), Math.min(1, dt * 6))
  if (m.hopV !== 0 || m.hop > 0) {
    m.hopV -= 9 * dt
    m.hop += m.hopV * dt
    if (m.hop <= 0) {
      m.hop = 0
      if (m.hopV < -0.5) m.squash = Math.min(0.25, -m.hopV * 0.08)
      m.hopV = 0
    }
  }
  m.squash *= Math.max(0, 1 - dt * 7)
  let yaw = 0,
    pitch = m.act === 'recharge' ? -0.25 : m.act === 'sleep' ? 0.45 : 0
  if (m.act !== 'tell' && m.act !== 'dig') {
    const look = m.look ?? (m.act === 'idle' ? null : null)
    if (look) {
      v1.copy(look).sub(m.pos)
      yaw = THREE.MathUtils.clamp(bearing(m, v1), -1.4, 1.4)
      pitch = THREE.MathUtils.clamp(-Math.atan2(v1.dot(m.up) - 0.6, Math.max(1, v1.length())), -0.5, 0.5)
    } else if (m.act === 'idle') yaw = Math.sin(m.actT * 0.6 + m.id) * 0.8
    if (m.scanning > 0.1) yaw += Math.sin(m.actT * 1.6 + m.id) * 0.5 * m.scanning
    const k = Math.min(1, dt * 5)
    m.headYaw += (yaw - m.headYaw) * k
    m.headPitch += (pitch - m.headPitch) * k
  }
}

/** Steps the people dt s: near the camera every frame, further every other, far a few times a second. */
let frame = 0
let farCursor = 0
const byVillage: Mini[][] = []
export function stepMinis(rawDt: number, w: CrowdWorld, hooks?: { before?: (dt: number, w: CrowdWorld) => void; act?: (m: Mini, dt: number, w: CrowdWorld) => boolean }) {
  if (!ready) return
  const dt = Math.min(rawDt, 0.1)
  frame++
  hooks?.before?.(dt, w)
  stepGames(dt)
  if (!byVillage.length) for (let i = 0; i < VILLAGES.length; i++) byVillage.push(minis.filter((m) => m.home === i))
  const farBudget = 24
  let far = 0
  for (let k = 0; k < minis.length; k++) {
    const m = minis[k]
    const d2 = m.pos.distanceToSquared(w.cam)
    m.owed += dt
    let go = false
    if (d2 < 60 * 60) go = true
    else if (d2 < 160 * 160) go = (frame + m.id) % 2 === 0
    else {
      const idx = (k - farCursor + minis.length) % minis.length
      go = idx < farBudget
      if (go) far++
    }
    if (!go) {
      m.ext += dt
      continue
    }
    const step = Math.min(m.owed, 0.5)
    m.owed = 0
    m.ext = 0
    if (hooks?.act?.(m, step, w)) continue
    stepMini(m, step, w, byVillage[m.home])
  }
  farCursor = (farCursor + farBudget) % minis.length
  void far
}

/** For QA and the map: what they're doing. */
export function minisSummary() {
  const acts: Record<string, number> = {}
  for (const m of minis) acts[m.act] = (acts[m.act] ?? 0) + 1
  return acts
}

/** A side mission's escort (systems/missions/side.ts): a child of village vi (or anyone) rides along behind the
 * player until released. */
export function recruit(vi: number): Mini | null {
  const m = minis.find((o) => o.home === vi && o.role === 'child' && o.act !== 'sleep' && o.act !== 'ritual') ?? minis.find((o) => o.home === vi && o.act !== 'sleep')
  if (!m) return null
  if (m.game) end(m.game)
  if (!trailers.includes(m)) trailers.unshift(m)
  m.act = 'trail'
  m.actT = 0
  m.actLen = 1e9
  m.line = -3 // (escorting: the trail never lets go on its own)
  return m
}
export function release(m: Mini) {
  m.line = -1
  setAct(m, 'wander', 0.1)
}

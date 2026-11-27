import type { Bone, BodySpec, Prim, V } from './matronBody'

/**
 * The Keepers: the people of the nest, who keep it working. An original creature: tall (2.1 m) and spare, a long
 * skull swept back over a narrow face, two large dark eyes and slit nostrils, gill-frills down the neck, long
 * three-fingered hands with an opposed thumb, digitigrade legs, and a tail that balances them. Modelled like the
 * Matron (matronBody.ts): one body of muscle and bone as a distance field over the skeleton, meshed and weighted
 * from that field. +z forward, y up, metres.
 */
const B: [string, string | null, V][] = [
  ['hips', null, [0, 1.06, 0]],
  ['spine1', 'hips', [0, 1.24, -0.01]],
  ['spine2', 'spine1', [0, 1.43, 0.0]],
  ['chest', 'spine2', [0, 1.6, 0.03]],
  ['neck', 'chest', [0, 1.78, 0.06]],
  ['head', 'neck', [0, 1.93, 0.1]],
  ['jaw', 'head', [0, 1.9, 0.17]],
  ['tail1', 'hips', [0, 1.0, -0.13]],
  ['tail2', 'tail1', [0, 0.86, -0.42]],
  ['tail3', 'tail2', [0, 0.66, -0.74]],
  ['tail4', 'tail3', [0, 0.42, -1.0]],
]
for (const [s, S] of [['L', 1], ['R', -1]] as [string, number][]) {
  B.push(
    ['clav' + s, 'chest', [S * 0.06, 1.68, 0.05]],
    ['arm' + s, 'clav' + s, [S * 0.21, 1.69, 0.0]],
    ['fore' + s, 'arm' + s, [S * 0.26, 1.36, -0.03]],
    ['hand' + s, 'fore' + s, [S * 0.28, 1.06, 0.05]],
    ['f0' + s, 'hand' + s, [S * 0.27, 0.96, 0.09]],
    ['f1' + s, 'hand' + s, [S * 0.31, 0.95, 0.07]],
    ['th' + s, 'hand' + s, [S * 0.25, 1.0, 0.11]],
    ['thigh' + s, 'hips', [S * 0.11, 1.02, 0.0]],
    ['shin' + s, 'thigh' + s, [S * 0.14, 0.6, 0.14]],
    ['meta' + s, 'shin' + s, [S * 0.14, 0.22, -0.09]],
    ['toe' + s, 'meta' + s, [S * 0.14, 0.04, 0.05]],
  )
}
export const KEEPER_BONES: Bone[] = B.map(([name, parent, p]) => ({ name, parent: parent === null ? -1 : B.findIndex((x) => x[0] === parent), p }))
const ix = (n: string) => KEEPER_BONES.findIndex((b) => b.name === n)
const at = (n: string): V => KEEPER_BONES[ix(n)].p
const P: Prim[] = []
const add = (bone: string, a: V, c: V, r0: number, r1: number, k = 0.04, flat?: V, hard = false) => P.push({ b: ix(bone), a, c, r0, r1, k, flat, hard })
const mix = (a: V, b: V, t: number, o: V = [0, 0, 0]): V => [a[0] + (b[0] - a[0]) * t + o[0], a[1] + (b[1] - a[1]) * t + o[1], a[2] + (b[2] - a[2]) * t + o[2]]

// trunk: a narrow waist under a deep, keeled chest
add('hips', [-0.1, 1.05, -0.01], [0.1, 1.05, -0.01], 0.1, 0.1, 0.08)
add('hips', [0, 1.04, 0.0], [0, 1.2, 0.0], 0.1, 0.075, 0.07)
add('spine1', [0, 1.18, 0.0], [0, 1.42, 0.02], 0.075, 0.095, 0.08)
add('spine2', [0, 1.4, 0.02], [0, 1.58, 0.05], 0.12, 0.15, 0.09)
add('chest', [0, 1.52, 0.06], [0, 1.68, 0.05], 0.15, 0.13, 0.08)
add('chest', [-0.15, 1.66, 0.03], [0.15, 1.66, 0.03], 0.09, 0.09, 0.08)
add('chest', [0, 1.62, 0.12], [0, 1.44, 0.14], 0.03, 0.02, 0.06, undefined, true) // the keel
for (let i = 0; i < 5; i++) {
  // ribs, faint under the skin
  const y = 1.42 + i * 0.045
  for (const s of [-1, 1]) add(i > 2 ? 'chest' : 'spine2', [s * 0.07, y, 0.13], [s * 0.15, y - 0.03, 0.02], 0.016, 0.014, 0.03)
}
for (let i = 0; i < 9; i++) {
  // the spine's ridge down the back
  const u = i / 8
  const y = 1.08 + u * 0.68,
    z = -0.08 - Math.sin(u * Math.PI) * 0.03 + u * 0.06
  add(u < 0.25 ? 'hips' : u < 0.5 ? 'spine1' : u < 0.75 ? 'spine2' : 'chest', [0, y, z], [0, y + 0.02, z - 0.035], 0.02, 0.006, 0.02, undefined, true)
}
// neck, with the gill-frills down each side
add('neck', [0, 1.66, 0.04], [0, 1.88, 0.09], 0.06, 0.05, 0.05)
for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add('neck', [s * 0.045, 1.72 + i * 0.035, 0.03], [s * 0.075, 1.7 + i * 0.035, -0.02], 0.009, 0.004, 0.012)
// head: the long skull swept back, a narrow face, brow ridges, cheekbones; the jaw under it
add('head', [0, 1.95, 0.11], [0, 1.99, -0.24], 0.086, 0.058, 0.07, [1.05, 0.9, 1])
add('head', [0, 1.935, 0.13], [0, 1.9, 0.226], 0.058, 0.036, 0.05, [1, 1.12, 1])
for (const s of [-1, 1]) {
  add('head', [s * 0.035, 1.99, 0.2], [s * 0.065, 1.98, 0.13], 0.02, 0.018, 0.02, undefined, true)
  add('head', [s * 0.06, 1.93, 0.17], [s * 0.075, 1.92, 0.09], 0.02, 0.016, 0.02, undefined, true)
}
for (let i = 0; i < 4; i++) add('head', [0, 2.025 - i * 0.012, 0.06 - i * 0.075], [0, 2.045 - i * 0.012, 0.0 - i * 0.075], 0.012, 0.005, 0.02, undefined, true) // a crest
add('jaw', [0, 1.88, 0.13], [0, 1.865, 0.21], 0.045, 0.028, 0.03)
// arms: long, lean, the forearm's two bones showing
for (const [s, S] of [['L', 1], ['R', -1]] as [string, number][]) {
  const sh = at('arm' + s),
    el = at('fore' + s),
    wr = at('hand' + s)
  add('clav' + s, [S * 0.06, 1.68, 0.04], sh, 0.06, 0.065, 0.07)
  add('arm' + s, sh, mix(sh, el, 0.55), 0.062, 0.046, 0.05)
  add('arm' + s, mix(sh, el, 0.5), el, 0.046, 0.038, 0.04)
  add('fore' + s, el, mix(el, wr, 0.5), 0.04, 0.03, 0.03)
  add('fore' + s, mix(el, wr, 0.15, [S * 0.012, 0, -0.01]), mix(el, wr, 0.85, [S * 0.01, 0, 0]), 0.022, 0.015, 0.02)
  add('fore' + s, mix(el, wr, 0.5), wr, 0.03, 0.024, 0.02)
  add('fore' + s, el, [el[0] + S * 0.005, el[1] + 0.02, el[2] - 0.045], 0.024, 0.01, 0.02, undefined, true) // the elbow
  add('hand' + s, wr, mix(wr, at('f0' + s), 0.75), 0.024, 0.028, 0.02, [1.25, 1, 0.75])
  for (const f of ['f0', 'f1', 'th']) {
    const a = at(f + s)
    const len = f === 'th' ? 0.6 : 1
    const out = (f === 'f1' ? 1 : f === 'th' ? -1 : 0) * S
    const j1: V = [a[0] + out * 0.01, a[1] - 0.075 * len, a[2] + 0.02]
    const j2: V = [a[0] + out * 0.014, a[1] - 0.14 * len, a[2] + 0.015]
    const j3: V = [a[0] + out * 0.014, a[1] - 0.2 * len, a[2] - 0.005]
    add(f + s, mix(wr, a, 0.5), a, 0.014, 0.013, 0.015)
    add(f + s, a, j1, 0.013, 0.012, 0.008)
    add(f + s, j1, j2, 0.012, 0.01, 0.006)
    add(f + s, j2, j3, 0.01, 0.004, 0.005, undefined, true)
  }
  // legs: a long thigh, the hock behind, a long foot of two toes and a spur
  const hp = at('thigh' + s),
    kn = at('shin' + s),
    an = at('meta' + s),
    to = at('toe' + s)
  add('thigh' + s, hp, mix(hp, kn, 0.55), 0.085, 0.062, 0.06)
  add('thigh' + s, mix(hp, kn, 0.5), kn, 0.062, 0.042, 0.04)
  add('shin' + s, kn, mix(kn, an, 0.45), 0.045, 0.038, 0.03)
  add('shin' + s, mix(kn, an, 0.05, [0, -0.02, -0.03]), mix(kn, an, 0.6, [0, 0, -0.01]), 0.034, 0.014, 0.03)
  add('shin' + s, mix(kn, an, 0.45), an, 0.036, 0.026, 0.02)
  add('meta' + s, an, to, 0.026, 0.026, 0.02)
  add('meta' + s, an, [an[0], an[1] + 0.03, an[2] - 0.06], 0.018, 0.005, 0.015, undefined, true)
  for (const f of [-1, 1]) {
    const t: V = [to[0] + f * 0.035, 0.024, to[2] + 0.11]
    add('toe' + s, to, t, 0.022, 0.016, 0.015)
    add('toe' + s, t, [t[0] + f * 0.01, 0.008, t[2] + 0.06], 0.013, 0.003, 0.008, undefined, true)
  }
}
// the tail
const T: [string, V, V, number, number][] = [
  ['tail1', [0, 1.02, -0.08], at('tail2'), 0.075, 0.055],
  ['tail2', at('tail2'), at('tail3'), 0.055, 0.04],
  ['tail3', at('tail3'), at('tail4'), 0.04, 0.024],
  ['tail4', at('tail4'), [0, 0.2, -1.2], 0.024, 0.006],
]
for (const [b, a, c, r0, r1] of T) add(b, a, c, r0, r1, 0.04)

const EYES: V[] = [
  [0.05, 1.956, 0.198],
  [-0.05, 1.956, 0.198],
]
/** Where the eyes sit (in the bind pose: keeper.ts sets the eyes in them). */
export const KEEPER_EYES = EYES
export const KEEPER: BodySpec = {
  prims: P,
  bones: KEEPER_BONES,
  lo: [-0.6, -0.03, -1.3],
  hi: [0.6, 2.15, 0.42],
  pits: EYES,
  pitR: 0.021,
  fold: [0.006, 0.0025],
  // hard (bone, nails); closed-in; the frills; the tail
  look: (bone, _x, _y, _z, hard, occ) => [Math.round(hard * 255), Math.round(occ * 255), bone === 'neck' ? 120 : 0, bone.startsWith('tail') ? 255 : 0],
}

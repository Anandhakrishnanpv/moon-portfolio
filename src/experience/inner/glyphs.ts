import * as THREE from 'three'
import { CENTRE } from '../world/planet'

/**
 * The builders' writing. It is a real cipher: one glyph for each letter A–Z (and for a space, a small stop), so
 * every inscription in the hollow says something and can be read by a player who works the alphabet out. A
 * glyph is a ring broken in one of five places, a stem, and marks inside it.
 */
const CELL = 128,
  COLS = 8,
  ROWS = 4
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
let atlas: THREE.CanvasTexture | null = null
export function glyphAtlas() {
  if (atlas) return atlas
  const cv = document.createElement('canvas')
  cv.width = CELL * COLS
  cv.height = CELL * ROWS
  const c = cv.getContext('2d')!
  c.fillStyle = '#000'
  c.fillRect(0, 0, cv.width, cv.height)
  c.strokeStyle = c.fillStyle = '#fff'
  c.lineCap = 'round'
  for (let i = 0; i < 26; i++) {
    c.save()
    c.translate((i % COLS) * CELL + CELL / 2, Math.floor(i / COLS) * CELL + CELL / 2)
    const R = 40
    const turn = (Math.floor(i / 6) / 5) * Math.PI * 2 - 0.6
    const mark = i % 6
    // the broken ring
    c.lineWidth = 7
    c.beginPath()
    c.arc(0, 0, R, turn + 0.55, turn + Math.PI * 2 - 0.35)
    c.stroke()
    // the bead in its gap
    c.beginPath()
    c.arc(Math.cos(turn + 0.1) * R, Math.sin(turn + 0.1) * R, 6.5, 0, 7)
    c.fill()
    c.lineWidth = 5.5
    const line = (...p: number[]) => {
      c.beginPath()
      c.moveTo(p[0], p[1])
      for (let j = 2; j < p.length; j += 2) c.lineTo(p[j], p[j + 1])
      c.stroke()
    }
    if (mark === 0) line(0, -58, 0, 22)
    if (mark === 1) {
      line(-18, 10, 0, -22, 18, 10)
      c.beginPath()
      c.arc(0, 18, 5, 0, 7)
      c.fill()
    }
    if (mark === 2) {
      c.beginPath()
      c.arc(0, 0, 17, 0, 7)
      c.stroke()
      line(0, 17, 0, 58)
    }
    if (mark === 3) {
      for (const x of [-15, 0, 15]) line(x, -16, x, 16)
    }
    if (mark === 4) {
      c.beginPath()
      c.arc(0, 8, 20, Math.PI, 0)
      c.stroke()
      c.beginPath()
      c.arc(0, 8, 5, 0, 7)
      c.fill()
      line(-58, 0, -24, 0)
    }
    if (mark === 5) {
      line(-17, -17, 17, 17)
      line(17, -17, -17, 17)
      line(24, 0, 58, 0)
    }
    c.restore()
  }
  // (cell 26: the stop between words)
  c.beginPath()
  c.arc(2 * CELL + CELL / 2, 3 * CELL + CELL / 2, 9, 0, 7)
  c.fill()
  atlas = new THREE.CanvasTexture(cv)
  atlas.colorSpace = THREE.NoColorSpace
  atlas.generateMipmaps = true
  atlas.anisotropy = 8
  return atlas
}

/** Text set as quads: `at(i, n)` gives each glyph's frame (x along the line, y up the glyph, z out of the stone). */
export function inscribe(text: string, size: number, at: (i: number, n: number) => THREE.Matrix4) {
  const pos: number[] = [],
    uv: number[] = [],
    run: number[] = []
  const t = text.toUpperCase().replace(/[^A-Z ]/g, '')
  const v = new THREE.Vector3()
  const s = size / 2
  for (let i = 0; i < t.length; i++) {
    const g = t[i] === ' ' ? 26 : LETTERS.indexOf(t[i])
    const m = at(i, t.length)
    const u0 = (g % COLS) / COLS,
      v1 = 1 - Math.floor(g / COLS) / ROWS
    const u1 = u0 + 1 / COLS,
      v0 = v1 - 1 / ROWS
    for (const [x, y, uu, vv] of [
      [-s, -s, u0, v0],
      [s, -s, u1, v0],
      [s, s, u1, v1],
      [-s, -s, u0, v0],
      [s, s, u1, v1],
      [-s, s, u0, v1],
    ]) {
      v.set(x, y, 0).applyMatrix4(m)
      pos.push(v.x, v.y, v.z)
      uv.push(uu, vv)
      run.push(i / t.length)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 1))
  return g
}

/**
 * Cut into the stone: a dark groove with one lit edge. Come close and it wakes — a slow, dim ember of light
 * travels along the line. `reach`: how near (m) wakes it; `rest`: its faint light when asleep.
 */
export function glyphMaterial(uT: { value: number }, light: THREE.Vector3, reach = 26, rest = 0.03) {
  return new THREE.ShaderMaterial({
    uniforms: { uT, uMap: { value: glyphAtlas() }, uLight: { value: light }, uReach: { value: reach }, uRest: { value: rest }, uC: { value: CENTRE } },
    vertexShader: `attribute float aRun; varying vec2 vUv; varying float vRun, vNear; uniform float uReach;
void main(){ vUv = uv; vRun = aRun; vec4 w = modelMatrix * vec4(position, 1.0); vNear = 1.0 - smoothstep(uReach * 0.25, uReach, distance(w.xyz, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uT, uRest; uniform vec3 uLight; varying vec2 vUv; varying float vRun, vNear;
void main(){
  float a = texture2D(uMap, vUv).r; float e = texture2D(uMap, vUv + vec2(-0.0018, 0.0036)).r;
  float edge = clamp(e - a, 0.0, 1.0);
  float wave = pow(0.5 + 0.5 * sin((vRun - uT * 0.045) * 12.566), 6.0);
  float lit = uRest + vNear * (0.1 + 0.9 * wave);
  vec3 col = vec3(0.012) + uLight * lit * 0.85;
  float al = max(a * 0.94, edge * 0.5);
  if (al < 0.02) discard;
  gl_FragColor = vec4(mix(col, vec3(0.32), edge * (1.0 - a)), al);
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  })
}

/** What is written at each chamber (by its key). */
export const WRITTEN: Record<string, string> = {
  command: 'we do not steer it any more it remembers the way',
  navigation: 'the course was set before your sea had fish',
  core: 'it slowed when we stopped listening',
  engine: 'do not wake the third engine',
  lifesupport: 'someone is still breathing this air',
  comms: 'we called for nine thousand years one answered',
  ai: 'it was made to keep us it kept only itself',
  science: 'every answer was a door we should have left shut',
  bio: 'two of every thing and one of you',
  medical: 'the small bed was made before we met you',
  cryo: 'count the sleepers then count again',
  surveillance: 'we watched the small blue world and it looked up',
  intel: 'their wars have a shape we have seen it before',
  weapons: 'one target never fired never forgiven',
  shield: 'not to keep them out',
  hangar: 'all ships returned not all crews',
  shuttle: 'the empty cradle left last night',
  dormitories: 'sleep facing the wall it cannot see you there',
  alientech: 'we did not build this we found it building us',
  heart: 'it is not beneath the moon the moon is around it',
}
/** The standing stones' story, in the order the roads take you. */
export const STONES = [
  'welcome traveller the sky here is stone',
  'we came inside when the sun grew loud',
  'the first city was above the second is beneath the third is dreaming',
  'what hangs from the roof is looking for the floor',
  'we gave the moon a heart so that it would stay',
  'the heart asked what it was for',
  'count the towers when you come and when you leave',
  'those who crossed the rift wrote only this do not answer it',
  'the crystals ring when one of us is near they have not stopped',
  'the black lake has no bottom we lowered the lamp for a year',
  'it learned our names then it learned to say them',
  'you were expected',
]

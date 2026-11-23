import * as THREE from 'three'
import { CENTRE } from '../world/planet'

/**
 * The guiding wind: the way to the destination shown as a stream of glowing moon dust carried along the
 * planned route — no ribbon painted on the ground. There's no air here; it's the game's own breath, a
 * current that knows where you're going.
 *
 *  - ~140 wisps: thin, tapered streaks (a strip of SEG segments each, its head bright, its tail thinning
 *    away), each following the route's curve from just past the player to ~60 m ahead, 0.4–2.2 m over
 *    the ground, weaving a little side to side and up and down; one in five winds round in a corkscrew,
 *    an eddy in the current.
 *  - It blows in gusts: every few seconds a swell runs through it (the wisps quicken and brighten), then
 *    it settles to a steady drift.
 *  - Pale silver-white, tinted by the speed advice (blue, then amber and red when the bends ahead are too
 *    sharp for the speed: WaypointGuide.tsx).
 *  - Drawn as additive light: hidden by the hills in front of it, faded by the camera (it would sweep
 *    across the lens) and toward the far end.
 */
const N = 140 // wisps
const SEG = 20 // segments per wisp (smooth curves)
const VERTS = N * (SEG + 1) * 2

export type RouteLike = { points: THREE.Vector3[]; cum: number[] }
type Wisp = { s: number; len: number; lat: number; h: number; ph: number; v: number; curl: number; life: number; age: number }

export function createWindGuide() {
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(VERTS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const tan = new THREE.BufferAttribute(new Float32Array(VERTS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const col = new THREE.BufferAttribute(new Float32Array(VERTS * 4), 4).setUsage(THREE.DynamicDrawUsage) // rgb, alpha
  const side = new THREE.BufferAttribute(new Float32Array(VERTS * 2), 2) // (side ±1, width) — width per vertex
  geo.setAttribute('position', pos)
  geo.setAttribute('aTan', tan)
  geo.setAttribute('aCol', col)
  geo.setAttribute('aSide', side)
  const idx: number[] = []
  for (let w = 0; w < N; w++)
    for (let j = 0; j < SEG; j++) {
      const a = (w * (SEG + 1) + j) * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  geo.setIndex(idx)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)

  const mat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
attribute vec3 aTan; attribute vec4 aCol; attribute vec2 aSide;
varying vec4 vCol; varying float vX;
void main() {
  vec3 p = position;
  // Turned to face the camera across its width (a ribbon of light seen from anywhere).
  vec3 toCam = normalize(cameraPosition - p);
  vec3 s = normalize(cross(aTan, toCam) + 1e-5);
  p += s * aSide.x * aSide.y;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // (faded right by the lens: a wisp sweeping across the screen would flash)
  float near = smoothstep(2.0, 5.5, -mv.z);
  vCol = vec4(aCol.rgb, aCol.a * near);
  vX = aSide.x;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
varying vec4 vCol; varying float vX;
void main() {
  float edge = 1.0 - smoothstep(0.15, 1.0, abs(vX));
  float a = vCol.a * edge;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol.rgb * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 3

  const rnd = Math.random
  const wisps: Wisp[] = []
  const spawn = (w: Wisp, L: number, anywhere: boolean) => {
    w.len = 4 + rnd() * 7 // (long sweeping strokes)
    w.s = anywhere ? rnd() * L : -w.len * 0.4 + rnd() * 6
    w.lat = (rnd() * 2 - 1) * (rnd() < 0.6 ? 1.6 : 3.2)
    w.h = 0.3 + Math.pow(rnd(), 1.8) * 1.4 // (hugging the ground, a few higher)
    w.ph = rnd() * 100
    w.v = 6.5 + rnd() * 4.5
    w.curl = rnd() < 0.12 ? 0.3 + rnd() * 0.35 : 0
    w.life = 3 + rnd() * 4
    w.age = anywhere ? rnd() * w.life : 0
  }
  for (let i = 0; i < N; i++) {
    const w = {} as Wisp
    spawn(w, 60, true)
    wisps.push(w)
  }

  // Sampling the route at distance s (from the player's spot): point on the ground, its tangent and up.
  const P = new THREE.Vector3(),
    T = new THREE.Vector3(),
    U = new THREE.Vector3(),
    S = new THREE.Vector3(),
    prev = new THREE.Vector3(),
    cur = new THREE.Vector3(),
    tint = new THREE.Color()
  let lastSeg = 0
  const sample = (r: RouteLike, i0: number, s0: number, s: number) => {
    const cum = r.cum,
      pts = r.points
    const target = s0 + Math.max(0, s)
    let i = Math.max(i0, Math.min(lastSeg, pts.length - 2))
    while (i > i0 && cum[i] > target) i--
    while (i < pts.length - 2 && cum[i + 1] < target) i++
    lastSeg = i
    const a = pts[i],
      b = pts[i + 1]
    const seg = cum[i + 1] - cum[i] || 1
    const u = Math.min(1, Math.max(0, (target - cum[i]) / seg))
    P.copy(a).lerp(b, u)
    T.copy(b).sub(a).normalize()
    U.copy(P).sub(CENTRE).normalize()
    S.crossVectors(T, U).normalize()
    // (behind the player — negative s — continued straight back along the first stretch)
    if (s < 0) P.addScaledVector(T, s)
  }

  return {
    mesh,
    /**
     * Per frame. `r` the route, `i0` the player's index on it, `L` how far ahead to draw (m), `t` time,
     * `colorAt(s)` the speed advice's colour at distance s ahead.
     */
    update(r: RouteLike, i0: number, L: number, t: number, dt: number, colorAt: (s: number, out: THREE.Color) => void) {
      const s0 = r.cum[i0]
      // Gusts: a swell every 3.5–6 s.
      const g = Math.pow(Math.max(0, Math.sin(t * 0.55) * 0.6 + Math.sin(t * 1.37 + 1.7) * 0.4), 3)
      const gust = 0.75 + 0.9 * g
      const parr = pos.array as Float32Array,
        tarr = tan.array as Float32Array,
        carr = col.array as Float32Array,
        sarr = side.array as Float32Array
      for (let w = 0; w < N; w++) {
        const ws = wisps[w]
        ws.s += ws.v * gust * dt
        ws.age += dt
        if (ws.s - ws.len > L || ws.age > ws.life) spawn(ws, L, false)
        const lifeK = Math.min(1, ws.age / 0.6) * Math.min(1, (ws.life - ws.age) / 0.8)
        colorAt(Math.max(0, ws.s), tint)
        // Pale silver with a little of the advice's colour.
        const cr = 0.62 + 0.38 * tint.r,
          cg = 0.66 + 0.34 * tint.g,
          cb = 0.72 + 0.28 * tint.b
        lastSeg = i0
        for (let j = 0; j <= SEG; j++) {
          const f = j / SEG // 0 head … 1 tail
          const sj = ws.s - ws.len * f
          sample(r, i0, s0, sj)
          // Weave and curl.
          let lat = ws.lat + 0.6 * Math.sin(sj * 0.22 + ws.ph) + 0.15 * Math.sin(sj * 0.55 + ws.ph * 1.7)
          let h = ws.h + 0.22 * Math.sin(sj * 0.3 + ws.ph * 0.7)
          if (ws.curl > 0) {
            const th = sj * 0.62 + ws.ph
            lat += ws.curl * Math.cos(th)
            h += ws.curl * Math.sin(th) + ws.curl
          }
          cur.copy(P).addScaledVector(S, lat).addScaledVector(U, h)
          const k = (w * (SEG + 1) + j) * 2
          for (let e = 0; e < 2; e++) {
            parr[(k + e) * 3] = cur.x
            parr[(k + e) * 3 + 1] = cur.y
            parr[(k + e) * 3 + 2] = cur.z
          }
          if (j > 0) {
            prev.sub(cur)
            for (let e = 0; e < 2; e++) {
              tarr[(k + e) * 3] = prev.x
              tarr[(k + e) * 3 + 1] = prev.y
              tarr[(k + e) * 3 + 2] = prev.z
              if (j === 1) {
                tarr[(k - 2 + e) * 3] = prev.x
                tarr[(k - 2 + e) * 3 + 1] = prev.y
                tarr[(k - 2 + e) * 3 + 2] = prev.z
              }
            }
          }
          prev.copy(cur)
          // Bright at the head, thinning to nothing at the tail; in at the player, out toward the end.
          const along = Math.min(1, Math.max(0, (sj - 1.5) / 5)) * (1 - Math.min(1, Math.max(0, (sj - (L - 14)) / 14)))
          const a = Math.pow(1 - f, 1.4) * along * lifeK * (0.42 + 0.45 * g) * Math.min(1, f * 6 + 0.35)
          const width = 0.038 * (1 - 0.8 * f)
          for (let e = 0; e < 2; e++) {
            carr[(k + e) * 4] = cr
            carr[(k + e) * 4 + 1] = cg
            carr[(k + e) * 4 + 2] = cb
            carr[(k + e) * 4 + 3] = a
            sarr[(k + e) * 2] = e ? 1 : -1
            sarr[(k + e) * 2 + 1] = width
          }
        }
      }
      pos.needsUpdate = tan.needsUpdate = col.needsUpdate = side.needsUpdate = true
    },
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}

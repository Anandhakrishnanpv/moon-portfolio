import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NOISE_GLSL, PERTURB_GLSL } from '../../shaders/common'
import { CENTRE, PLANET_R } from './planet'
import { heightAtDir } from '../terrain/heightfield'
import { dirOfLocal, EYES_AT, localOf, nearestOnTube, ROOF_END, TUBE } from './cavePlace'
import { ALIEN_GLOW, cinema } from './cinema'
import type { RoverPose } from '../rover/pose'

/**
 * The cave (world/cavePlace.ts lays it out): a lava tube's rock walls and roof laid in the trench the
 * terrain cuts for it, rubble heaped round its mouths, a faint alien moss glowing in the chamber — and the
 * eyes that watch from its far wall, and withdraw when the light finds them.
 *
 * Inside, the world goes dark (cinema.cave: Lighting.tsx dims the fill, the grade deepens): the rover's
 * headlamp comes on (also here: one spot light, always in the scene so turning it on compiles nothing).
 */

// ── Small deterministic noise (value noise, 3D) for the rock ──
const h3 = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz)
  const L = (a: number, b: number, t: number) => a + (b - a) * t
  return L(
    L(L(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), L(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v),
    L(L(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), L(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v),
    w,
  )
}
const fbm = (x: number, y: number, z: number) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.17

/** The ground point (world) at crater-local (e, s), and its up. */
function groundLocal(e: number, s: number, lift = 0) {
  const [dx, dy, dz] = dirOfLocal(e, s)
  const k = PLANET_R + heightAtDir(dx, dy, dz, 0.25) + lift
  return { p: new THREE.Vector3(dx * k, dy * k, dz * k).add(CENTRE), up: new THREE.Vector3(dx, dy, dz) }
}
/** The path, Catmull-Rom through TUBE, at fractional index i: e, s, half-width, height. */
function pathAt(i: number) {
  const k = Math.max(0, Math.min(TUBE.length - 1.0001, i))
  const j = Math.floor(k),
    t = k - j
  const P = (n: number) => TUBE[Math.max(0, Math.min(TUBE.length - 1, n))]
  const out = [0, 0, 0, 0, 0]
  for (let c = 0; c < 5; c++) {
    const p0 = P(j - 1)[c],
      p1 = P(j)[c],
      p2 = P(j + 1)[c],
      p3 = P(j + 2)[c]
    out[c] = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
  }
  return { e: out[0], s: out[1], w: out[3], h: out[4] }
}

/** Where the eyes are (world), on the chamber's wall, and which way they look (into the passage). */
function eyesPlace() {
  // The passage's centre nearest the eyes' mark, then out toward the wall to just short of it.
  let best = { i: 0, d: Infinity }
  for (let i = 0; i <= ROOF_END; i += 0.02) {
    const q = pathAt(i)
    const d = Math.hypot(q.e - EYES_AT[0], q.s - EYES_AT[1])
    if (d < best.d) best = { i, d }
  }
  const c = pathAt(best.i)
  const ox = (EYES_AT[0] - c.e) / best.d,
    oz = (EYES_AT[1] - c.s) / best.d
  const wall = c.w * 0.86
  const g = groundLocal(c.e + ox * wall, c.s + oz * wall, EYES_AT[2])
  const centre = groundLocal(c.e, c.s, EYES_AT[2])
  return { p: g.p, look: centre.p.clone().sub(g.p).normalize(), up: g.up, i: best.i }
}

function buildCave() {
  const pos: number[] = [],
    glow: number[] = [],
    col: number[] = [],
    idx: number[] = []
  const SEG = 44
  const step = 0.35
  const eyes = eyesPlace()
  let rows = 0
  const tangent = new THREE.Vector3(),
    side = new THREE.Vector3()
  for (let i = 0; i <= ROOF_END + 1e-6; i += step / 9) {
    const q = pathAt(i)
    const q2 = pathAt(i + 0.01)
    const a = groundLocal(q.e, q.s)
    const b = groundLocal(q2.e, q2.s)
    tangent.copy(b.p).sub(a.p)
    tangent.addScaledVector(a.up, -tangent.dot(a.up)).normalize()
    side.crossVectors(tangent, a.up).normalize()
    for (let j = 0; j <= SEG; j++) {
      // From one wall's foot (dug in below the floor) over the roof to the other's.
      const th = -0.2 + (j / SEG) * (Math.PI + 0.4)
      const sn = Math.sin(th)
      const x = q.w * Math.cos(th) * (1 + 0.06 * Math.sin(th * 3 + i))
      const y = q.h * Math.sign(sn) * Math.pow(Math.abs(sn), 0.78)
      const p = a.p.clone().addScaledVector(side, x).addScaledVector(a.up, y)
      // Rock: big lumps and fine roughness, out from the passage's axis.
      const n = fbm(p.x * 0.35, p.y * 0.35, p.z * 0.35) - 0.5
      const fine = fbm(p.x * 1.6, p.y * 1.6, p.z * 1.6) - 0.5
      const out = p
        .clone()
        .sub(a.p)
        .addScaledVector(a.up, -Math.min(y, q.h * 0.3))
        .normalize()
      p.addScaledVector(out, n * 1.4 + fine * 0.35)
      pos.push(p.x, p.y, p.z)
      // Colour: dark basalt, darker in the crevices, a few pale mineral streaks along the strata.
      const strata = Math.pow(Math.abs(Math.sin(y * 3.1 + n * 4)), 30)
      const v = 0.16 + 0.12 * (n + 0.5) + 0.15 * strata
      col.push(v * 0.98, v * 0.97, v)
      // The moss: patches near the eyes' chamber, a faint scatter elsewhere deeper in.
      const near = Math.max(0, 1 - p.distanceTo(eyes.p) / 6.5)
      const patch = Math.max(0, fbm(p.x * 1.3 + 7, p.y * 1.3, p.z * 1.3) - 0.6) * 6
      glow.push(Math.min(1, patch * (near * 1.2 + (i > 1 && i < 5 ? 0.12 : 0)) * (y < q.h * 0.5 ? 1 : 0.4)))
    }
    rows++
  }
  for (let r = 0; r < rows - 1; r++)
    for (let j = 0; j < SEG; j++) {
      const a = r * (SEG + 1) + j,
        b = a + 1,
        c = a + SEG + 1,
        d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1))
  g.setIndex(idx)
  g.computeVertexNormals()

  // Rubble round both mouths and along the cutting's lips: lumpy rocks half sunk in the ground.
  const rocks: THREE.BufferGeometry[] = []
  let seed = 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const rubbleAt = (i: number, n: number, spread: number) => {
    const q = pathAt(i)
    for (let k = 0; k < n; k++) {
      const sgn = rnd() < 0.5 ? -1 : 1
      const off = q.w + 0.3 + rnd() * spread
      const along = (rnd() - 0.5) * 3
      const q2 = pathAt(i + 0.01)
      const te = q2.e - q.e,
        ts = q2.s - q.s,
        tl = Math.hypot(te, ts)
      const e = q.e + (te / tl) * along + (-ts / tl) * off * sgn,
        s = q.s + (ts / tl) * along + (te / tl) * off * sgn
      const gp = groundLocal(e, s)
      const size = 0.35 + rnd() * rnd() * 1.5
      const ico = new THREE.IcosahedronGeometry(size, 3)
      ico.deleteAttribute('normal')
      ico.deleteAttribute('uv')
      const rock = mergeVertices(ico)
      ico.dispose()
      const pa = rock.attributes.position as THREE.BufferAttribute
      for (let v = 0; v < pa.count; v++) {
        const x = pa.getX(v),
          y = pa.getY(v),
          z = pa.getZ(v)
        const f = 0.75 + 0.5 * fbm(x * 1.3 + k, y * 1.3, z * 1.3)
        const g2 = 0.92 + 0.16 * vnoise(x * 6 + k, y * 6, z * 6)
        pa.setXYZ(v, x * f * g2, y * f * 0.7 * g2, z * f * g2)
      }
      rock.computeVertexNormals()
      const q4 = new THREE.Quaternion()
        .setFromUnitVectors(new THREE.Vector3(0, 1, 0), gp.up)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28))
      rock.applyMatrix4(new THREE.Matrix4().compose(gp.p.clone().addScaledVector(gp.up, -size * 0.3), q4, new THREE.Vector3(1, 1, 1)))
      const n = rock.attributes.position.count
      const c = new Float32Array(n * 3)
      const v0 = 0.13 + rnd() * 0.06
      for (let v = 0; v < n; v++) c.set([v0, v0 * 0.98, v0 * 0.95], v * 3)
      rock.setAttribute('color', new THREE.BufferAttribute(c, 3))
      rock.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1))
      rocks.push(rock.index ? rock.toNonIndexed() : rock)
    }
  }
  rubbleAt(0.05, 18, 2.2)
  rubbleAt(ROOF_END - 0.05, 14, 2.2)
  for (let i = ROOF_END; i < TUBE.length - 1.2; i += 0.4) rubbleAt(i, 4, 1.2)
  const rubble = mergeGeometries(rocks)!
  for (const r of rocks) r.dispose()
  return { tube: g, rubble, eyes }
}

/** An eye: an almond of light with a slit pupil, a soft halo round it; `uOpen` lids it, `uK` fades it. */
function makeEyeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpen: { value: 1 }, uK: { value: 0 }, uCol: { value: ALIEN_GLOW.clone() }, uT: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uOpen; uniform float uK; uniform vec3 uCol; uniform float uT; varying vec2 vUv;
void main() {
  vec2 p = vUv;
  // The almond: two arcs, its height the lid's opening.
  float lid = max(uOpen, 0.02) * 0.42;
  float almond = 1.0 - p.x * p.x;
  float inside = smoothstep(0.02, -0.02, abs(p.y) - lid * almond);
  // Iris glow brightest in the middle; the slit pupil black, breathing a little.
  float iris = inside * (0.55 + 0.45 * (1.0 - length(p * vec2(1.0, 2.2))));
  float slit = smoothstep(0.07 + 0.02 * sin(uT * 1.7), 0.03, abs(p.x)) * inside;
  float halo = exp(-dot(p * vec2(0.8, 2.0), p * vec2(0.8, 2.0)) * 2.5) * 0.25 * max(uOpen, 0.15);
  vec3 c = uCol * (iris * (1.0 - slit * 0.95) + halo);
  gl_FragColor = vec4(c * uK, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
}

const PAIRS: [number, number, number, number][] = [
  // (offset across the wall, up, eye spacing, size) — one pair close and level, two half-hidden behind
  [0, 0, 0.34, 0.2],
  [-1.3, 0.75, 0.26, 0.14],
  [1.1, -0.45, 0.24, 0.13],
]

export function Cave({ pose }: { pose: React.RefObject<RoverPose> }) {
  const built = useMemo(buildCave, [])
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.0, side: THREE.DoubleSide })
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMossT = mossT
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying vec3 vRockP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow; vRockP = (modelMatrix * vec4(position, 1.0)).xyz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow; varying vec3 vRockP; uniform float uMossT;\n' + NOISE_GLSL + PERTURB_GLSL)
        // Rock relief: knobbly at a hand's breadth, grainy finer, as a bump on the normal; the dents darker.
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
float rh = vnoise3(vRockP * 2.3) * 0.06 + vnoise3(vRockP * 7.0) * 0.018 + vnoise3(vRockP * 19.0) * 0.006;
normal = perturbNormalH(-vViewPosition, normal, vec2(dFdx(rh), dFdy(rh)), faceDirection);`,
        )
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.75 + 0.5 * vnoise3(vRockP * 2.3);')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(${ALIEN_GLOW.r.toFixed(3)}, ${ALIEN_GLOW.g.toFixed(3)}, ${ALIEN_GLOW.b.toFixed(3)}) * vGlow * (0.05 + 0.025 * sin(uMossT * 0.8 + vGlow * 9.0));`,
        )
    }
    m.customProgramCacheKey = () => 'cave-rock'
    return m
  }, [])
  const eyeMats = useMemo(() => PAIRS.map(makeEyeMaterial), [])
  const eyeGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  useEffect(
    () => () => {
      built.tube.dispose()
      built.rubble.dispose()
      mat.dispose()
      eyeGeo.dispose()
      for (const m of eyeMats) m.dispose()
    },
    [built, mat, eyeMats, eyeGeo],
  )

  const lamp = useRef<THREE.SpotLight>(null)
  const lampTarget = useMemo(() => new THREE.Object3D(), [])
  const eyes = useRef<THREE.Group>(null)
  const beam = useRef<THREE.Mesh>(null)
  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uK: { value: 0 } },
        vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { vL = position.z / 16.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uK; varying float vL; varying vec3 vN; varying vec3 vV; void main() { float c = pow(abs(dot(normalize(vN), normalize(vV))), 3.0); gl_FragColor = vec4(vec3(1.0, 0.82, 0.58) * c * (1.0 - vL) * smoothstep(0.0, 0.06, vL) * 0.07 * uK, 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  )
  // (apex at the lamp, opening along +z: Object3D.lookAt points +z at the target)
  const beamGeo = useMemo(() => new THREE.ConeGeometry(3.6, 16, 32, 1, true).translate(0, -8, 0).rotateX(-Math.PI / 2), [])
  useEffect(() => () => (beamMat.dispose(), beamGeo.dispose()), [beamMat, beamGeo])
  const st = useRef({ seen: 0, gone: 0, away: 0, blink: [2, 3.5, 5], k: [0, 0, 0] })
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), r: new THREE.Vector3() }), [])

  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    mossT.value = t
    const P = pose.current
    // How deep in the cave the rover is: on the passage, under its roof, faded in over the mouths.
    let inside = 0
    let along = -1
    if (P.ready) {
      const p = P.position
      const d = tmp.v.copy(p).sub(CENTRE).normalize()
      const l = localOf(d.x, d.y, d.z)
      if (l) {
        const n = nearestOnTube(l[0], l[1])
        along = n.i
        if (n.d < n.w + 0.5) inside = Math.min(1, n.i / 0.9, Math.max(0, (ROOF_END - n.i) / 0.8))
      }
    }
    cinema.cave += (Math.max(0, inside) - cinema.cave) * (1 - Math.exp(-dt * 1.4))
    cinema.wants.cave = cinema.cave > 0.3 ? 0.6 : 0

    // The headlamp: on as the light fails, from the rover's nose, ahead and a little down.
    const L = lamp.current
    if (L && P.ready) {
      const k = THREE.MathUtils.clamp((cinema.cave - 0.05) / 0.4, 0, 1)
      L.intensity = 170 * k * (1 + 0.03 * Math.sin(t * 37) * k) // (the faintest flicker)
      L.position.copy(P.position).addScaledVector(P.frame.up, 1.35).addScaledVector(P.forward, 1.6)
      lampTarget.position.copy(L.position).addScaledVector(P.forward, 10).addScaledVector(P.frame.up, -1.6)
      lampTarget.updateMatrixWorld()
      // The beam in the dust the wheels stir.
      const bm = beam.current
      if (bm) {
        bm.position.copy(L.position)
        bm.lookAt(lampTarget.position)
        bm.scale.setScalar(k > 0.01 ? 1 : 1e-6)
        beamMat.uniforms.uK.value = k
      }
    }

    // The eyes: they open when the rover is deep in (past the first bend), stare, blink now and then; when
    // the light comes close they narrow and sink back into the rock, and stay gone until it has left.
    const g = eyes.current
    if (!g) return
    const s = st.current
    const dEyes = P.ready ? P.position.distanceTo(built.eyes.p) : 99
    if (cinema.cave < 0.05) {
      s.away += dt
      if (s.away > 20) {
        s.gone = 0
        s.seen = 0
      }
    } else s.away = 0
    const watching = cinema.cave > 0.5 && along > 0.9 && along < built.eyes.i + 0.6 && s.gone === 0
    if (watching) s.seen += dt
    if (watching && dEyes < 8.5 && s.seen > 2.5) s.gone = t
    const leaving = s.gone > 0 ? Math.min(1, (t - s.gone) / 1.6) : 0
    cinema.wants.eyes = watching || (s.gone > 0 && leaving < 1) ? 1 : 0
    g.position.copy(built.eyes.p).addScaledVector(built.eyes.look, -leaving * 0.8)
    g.quaternion.copy(camera.quaternion)
    eyeMats.forEach((m, i) => {
      const want = watching || (s.gone > 0 && leaving < 1) ? (s.gone > 0 ? 1 - leaving : 1) : 0
      s.k[i] += (want * (i === 0 ? 1 : 0.7) - s.k[i]) * (1 - Math.exp(-dt * (want > s.k[i] ? 0.8 + i * 0.3 : 3)))
      // Blinks: each pair on its own beat, quick; narrowing as they go.
      s.blink[i] -= dt
      if (s.blink[i] < -0.16) s.blink[i] = 2.5 + ((i * 1.7 + t) % 3.2)
      const blink = s.blink[i] < 0 ? Math.abs(Math.sin((s.blink[i] / 0.16) * Math.PI)) : 1
      m.uniforms.uOpen.value = (s.blink[i] < 0 ? 1 - blink : 1) * (1 - leaving * 0.8)
      m.uniforms.uK.value = s.k[i] * 2.2
      m.uniforms.uT.value = t + i
    })
  })

  return (
    <>
      <mesh geometry={built.tube} material={mat} castShadow receiveShadow />
      <mesh geometry={built.rubble} material={mat} castShadow receiveShadow />
      <group ref={eyes}>
        {PAIRS.map(([x, y, sp, size], i) =>
          [-1, 1].map((sgn) => (
            <mesh
              key={`${i}${sgn}`}
              geometry={eyeGeo}
              material={eyeMats[i]}
              position={[x + sgn * sp, y, 0]}
              scale={[size * 1.7, size, 1]}
              rotation={[0, 0, sgn * -0.12]}
              renderOrder={20}
            />
          )),
        )}
      </group>
      <mesh ref={beam} geometry={beamGeo} material={beamMat} renderOrder={21} frustumCulled={false} scale={1e-6} />
      <primitive object={lampTarget} />
      <spotLight ref={lamp} target={lampTarget} color="#ffd39a" intensity={0} distance={42} angle={0.5} penumbra={0.55} decay={1.6} />
    </>
  )
}
const mossT = { value: 0 }

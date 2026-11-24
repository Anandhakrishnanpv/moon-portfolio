import * as THREE from 'three'
import { NOISE_GLSL } from '../../../shaders/common'
import type { ChamberBuilder } from '../kit'
import { beam, Bin, box, cyl, DOOR_A, hoop, offDoor, onRing, pipe, shell, tf, TAU, v3, VERT } from './c03-core'

/**
 * 11 · CRYOGENIC CHAMBER — THE CRYOGENIC VAULT (Energy District, the Deep). Where the crew went, or was put:
 * hundreds of frosted pods racked in rings up the walls, tier over tier into the dark, each with a dim
 * shape inside and a status light; gantries along every tier; a monitoring spire in the middle; and on the
 * floor, pods that fell — and were opened from inside, their glass bent outward.
 * Moment (near): one pod's light dies. Across the vault, another occupant shifts.
 */
export const c11: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1
  shell(k, { R, bays: 14, doorHalf: 0.36, pierH: 26, wallH: 24, vault: 'dome', apex: 37, oculus: 5 })

  // ── The pod racks: rings of pods up the walls ──
  const PR = 16.6 // the pods' ring
  const TIERS = 9
  const TIER_H = 3.4
  const PER = 52
  const DOOR_GAP = 0.42
  type Pod = { a: number; y: number }
  const pods: Pod[] = []
  for (let t = 0; t < TIERS; t++)
    for (let i = 0; i < PER; i++) {
      const a = ((i + (t % 2) * 0.5) / PER) * TAU
      if (t < 3 && offDoor(a) < DOOR_GAP) continue
      pods.push({ a, y: 1.4 + t * TIER_H })
    }
  const N = pods.length
  // the pod's parts, in its own frame (y up, -z toward the vault's centre)
  const shellG = new THREE.CapsuleGeometry(0.62, 1.3, 3, 10)
  shellG.scale(1, 1, 0.78)
  shellG.translate(0, 0, 0.12)
  const cradle = new Bin()
  cradle.add(tf(box(1.5, 2.9, 0.25), 0, 0, 0.7), mat.dark)
  cradle.add(tf(box(1.45, 0.3, 1.0), 0, -1.35, 0.25), mat.dark)
  cradle.add(tf(box(1.2, 0.25, 0.8), 0, 1.38, 0.3), mat.dark)
  const cradleG = (() => {
    const g = new THREE.Group()
    cradle.into(g)
    return (g.children[0] as THREE.Mesh).geometry
  })()
  const glassG = new THREE.CylinderGeometry(0.6, 0.6, 1.5, 10, 6, true, Math.PI / 2 + 0.25, Math.PI - 0.5)
  glassG.translate(0, 0, 0.02)
  const lightG = box(0.18, 0.12, 0.08)
  lightG.translate(0, 1.15, -0.5)
  const frost = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uShiftId: { value: -1 }, uShift: { value: 0 } },
      vertexShader: /* glsl */ `varying vec3 vP; varying float vId; varying vec3 vN; varying vec3 vV;
void main(){ vP = position; vId = float(gl_InstanceID); vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
p = instanceMatrix * p;
#endif
vec4 mv = modelViewMatrix * p; vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform float uT; uniform float uShiftId; uniform float uShift; varying vec3 vP; varying float vId; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
void main(){
  float h = hash12(vec2(vId, 7.1));
  float empty = step(0.82, h);
  // the shape inside: a head, shoulders, a body (in the glass's own x / y), dim and blue
  float sx = vP.x + (vId == uShiftId ? uShift * 0.18 : 0.0);
  float sy = vP.y - (vId == uShiftId ? uShift * 0.08 : 0.0);
  float head = smoothstep(0.17, 0.12, length(vec2(sx * 1.1, sy - 0.5)));
  float body = smoothstep(0.05, -0.04, abs(sx) - (0.22 - 0.06 * smoothstep(0.2, -0.7, sy))) * step(sy, 0.33) * step(-0.75, sy);
  float fig = max(head, body) * (1.0 - empty);
  float fr = vnoise3(vP * 9.0 + h * 10.0) * 0.6 + vnoise3(vP * 26.0) * 0.4;
  float edge = smoothstep(0.35, 0.75, abs(vP.y) / 0.75) * 0.6 + 0.4 * smoothstep(0.55, 0.9, fr);
  float fres = pow(1.0 - abs(dot(normalize(vN), vV)), 2.0);
  vec3 inner = vec3(0.16, 0.22, 0.27) * (0.55 + 0.45 * sin(uT * 0.25 + h * 6.0));
  vec3 c = mix(inner, vec3(0.02, 0.025, 0.03), fig * 0.85);
  c = mix(c, vec3(0.58, 0.64, 0.7), clamp(edge * 0.55 + fres * 0.5, 0.0, 0.9));
  gl_FragColor = vec4(c, 1.0);
}`,
    }),
  )
  const statusMat = k.own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
  const shells = new THREE.InstancedMesh(shellG, mat.hull, N)
  const cradles = new THREE.InstancedMesh(cradleG, mat.dark, N)
  const glass = new THREE.InstancedMesh(glassG, frost, N)
  const lights = new THREE.InstancedMesh(lightG, statusMat, N)
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler()
  const ON = new THREE.Color(0.5, 1.15, 0.6)
  const OFF = new THREE.Color(0.02, 0.02, 0.02)
  const WARN = new THREE.Color(1.7, 0.95, 0.35)
  const FAULT = new THREE.Color(1.8, 0.2, 0.16)
  pods.forEach((p, i) => {
    // facing the centre, leaning back a little
    e.set(-0.08, Math.PI / 2 - p.a, 0, 'YXZ')
    q.setFromEuler(e)
    m4.compose(v3(Math.cos(p.a) * PR, p.y + 1.45, Math.sin(p.a) * PR), q, new THREE.Vector3(1, 1, 1))
    for (const im of [shells, cradles, glass, lights]) im.setMatrixAt(i, m4)
    const r = k.rnd()
    lights.setColorAt(i, r < 0.12 ? OFF : r < 0.2 ? WARN : r < 0.24 ? FAULT : ON)
  })
  for (const im of [shells, cradles, glass, lights]) {
    im.instanceMatrix.needsUpdate = true
    im.castShadow = im === shells || im === cradles
    im.receiveShadow = im === shells || im === cradles
    k.moving(im)
  }
  if (lights.instanceColor) lights.instanceColor.needsUpdate = true

  // the racks: stanchions, gantry decks with rails in front of every tier, coolant lines
  for (let t = 0; t <= TIERS; t++) {
    const y = 1.2 + t * TIER_H
    const lower = t < 3
    // deck (an annulus, open at the door for the lower tiers)
    const a0 = lower ? DOOR_A + DOOR_GAP : 0
    const len = lower ? TAU - 2 * DOOR_GAP : TAU
    if (t === 0) continue
    // (a ring's bearing θ lands at −θ once it's laid flat face-up)
    const d = new THREE.RingGeometry(PR - 2.3, PR + 0.8, 96, 1, -(a0 + len), len)
    d.rotateX(-Math.PI / 2)
    d.translate(0, y, 0)
    k.add(d, mat.metal)
    k.add(hoop(PR - 2.3, 0.05, y + 1.05, 128, 4, len).rotateY(-a0), mat.metal)
    k.add(hoop(PR - 2.3, 0.12, y - 0.2, 128, 4, len).rotateY(-a0), mat.dark)
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + 0.06
    const low = offDoor(a) < DOOR_GAP ? 1.2 + 3 * TIER_H : 0
    k.add(onRing(tf(box(0.35, 33 - low, 0.5), 0, low + (33 - low) / 2, 0.6), a, PR), mat.worn)
    if (offDoor(a) > DOOR_GAP + 0.05) {
      for (let t = 1; t <= TIERS; t++) k.add(onRing(tf(box(0.08, 1.05, 0.08), 0, 1.2 + t * TIER_H + 0.52, 0), a, PR - 2.3), mat.metal)
    }
  }
  for (let t = 1; t <= TIERS; t++) for (let i = 0; i < 6; i++) k.add(onRing(tf(box(0.35, 0.18, 0.2), 0, 1.2 + t * TIER_H + 2.6, -0.2), (i / 6) * TAU + t, PR + 0.9), mat.cyan)
  // the curb at the foot of the racks (the rover stops here)
  for (let i = 0; i < 48; i++) {
    const a = ((i + 0.5) / 48) * TAU
    if (offDoor(a) < DOOR_GAP + 0.04) continue
    const w = 2 * (PR - 1.3) * Math.sin(TAU / 96) + 0.05
    k.add(onRing(tf(box(w, 1.3, 0.8), 0, 0.65, 0), a, PR - 1.3), mat.hull, { solid: true })
  }
  // over the door: a lintel gantry carrying the upper tiers
  k.add(onRing(tf(box(2 * PR * Math.sin(DOOR_GAP) + 1, 1.6, 2.4), 0, 1.2 + 3 * TIER_H - 0.4, 0), DOOR_A, PR - 0.6), mat.hull)
  // coolant: pipes up behind the racks, and a header ring round the top
  k.add(hoop(PR + 1.6, 0.45, 33.5, 96, 8), mat.gold)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.13
    if (offDoor(a) < DOOR_GAP) continue
    k.add(onRing(tf(cyl(0.3, 0.3, 33, 8), 0, 16.8, 0), a, PR + 1.6), mat.gold)
  }
  // frost: pale drifts at the foot of the racks
  for (let i = 0; i < 40; i++) {
    const a = k.rnd() * TAU
    if (offDoor(a) < 0.6) continue
    const g = new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI / 2)
    g.scale(1.2 + k.rnd() * 1.6, 0.18 + k.rnd() * 0.2, 0.8 + k.rnd())
    k.add(onRing(g, a, PR - 2.4 - k.rnd() * 1.5), mat.hull)
  }

  // ── The monitoring spire ──
  k.add(tf(cyl(4.2, 4.6, 0.9, 48), 0, 0.45, 0), mat.stone, { solid: true })
  k.add(tf(cyl(2.2, 2.8, 4, 32), 0, 2.9, 0), mat.hull, { solid: true })
  k.add(tf(cyl(1.5, 2.1, 10, 24), 0, 9.9, 0), mat.hull)
  k.add(tf(cyl(0.8, 1.4, 14, 20), 0, 21.9, 0), mat.hull)
  k.add(tf(cyl(0.12, 0.6, 6, 12), 0, 31.9, 0), mat.metal)
  for (const y of [4.9, 9, 14.9, 19, 25]) k.add(tf(cyl(y < 15 ? 2.3 : 1.5, y < 15 ? 2.3 : 1.5, 0.5, 24), 0, y, 0), mat.gold)
  // the observation cupola, windows lit
  k.add(tf(cyl(3.6, 3.0, 2.8, 32), 0, 16.4, 0), mat.metal)
  k.add(tf(cyl(3.62, 3.62, 0.9, 32, true), 0, 16.6, 0), mat.cyanDim)
  for (let i = 0; i < 16; i++) k.add(onRing(tf(box(0.25, 1.0, 0.2), 0, 16.6, 0), (i / 16) * TAU, 3.65), mat.dark)
  k.add(tf(cyl(3.0, 3.6, 0.8, 32), 0, 18.2, 0), mat.hull)
  // ribs from the spire to the cupola, and its beacon
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    k.add(beam(v3(Math.cos(a) * 2.0, 6, Math.sin(a) * 2.0), v3(Math.cos(a) * 3.2, 15, Math.sin(a) * 3.2), 0.25), mat.worn)
  }
  k.add(tf(box(0.3, 0.3, 0.3), 0, 35, 0), mat.red)
  // consoles round its foot, screens on
  const scr = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT },
      vertexShader: VERT,
      fragmentShader: `uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
void main(){
  vec2 p = vUv;
  vec2 cell = floor(p * vec2(12.0, 6.0));
  float on = step(0.18, hash12(cell + 3.0));
  float pulse = 0.6 + 0.4 * sin(uT * 0.7 + hash12(cell) * 6.0);
  vec2 f = fract(p * vec2(12.0, 6.0));
  float dot_ = smoothstep(0.38, 0.3, length(f - 0.5));
  vec3 c = mix(vec3(0.3, 0.75, 0.4), vec3(1.4, 0.3, 0.2), step(0.93, hash12(cell + 9.0))) * dot_ * on * pulse;
  gl_FragColor = vec4(c * 0.9 + vec3(0.02, 0.03, 0.03), 1.0);
}`,
      toneMapped: false,
    }),
  )
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6
    const b = new Bin()
    b.add(tf(box(1.8, 1.0, 0.8), 0, 0.5, 0), mat.dark)
    b.add(tf(box(2.0, 0.12, 1.1), 0, 1.05, -0.1, 0, 0.35), mat.metal)
    const s = new THREE.PlaneGeometry(1.7, 0.8)
    s.rotateX(-Math.PI / 2 + 0.35)
    s.translate(0, 1.13, -0.08)
    b.add(s, scr)
    const g = b.into(new THREE.Group())
    g.position.set(Math.cos(a) * 5.6, 0, Math.sin(a) * 5.6)
    g.lookAt(0, 0, 0)
    g.rotateY(Math.PI)
    k.moving(g)
    k.solidGroup(g.children[0])
  }

  // ── The fallen pods, opened from inside ──
  const shard = (len: number, w: number) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0, len, 0.02, w / 2, 0, 0, -w / 2, 0, 0, 0, len, -0.02], 3))
    g.computeVertexNormals()
    return g
  }
  const fallen: [number, number, number][] = [
    [Math.PI * 0.18, 11.5, 0.7],
    [Math.PI * 0.95, 12.5, -0.4],
    [Math.PI * 1.32, 10.5, 1.9],
    [Math.PI * 1.7, 12.2, 0.3],
  ]
  fallen.forEach(([a, r, yaw], n) => {
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const body = new THREE.CapsuleGeometry(0.62, 1.3, 3, 10)
    body.scale(1, 1, 0.78)
    const pr = (g: THREE.BufferGeometry) => tf(g, x, 0.55, z, yaw, Math.PI / 2)
    // the shell, torn open: only its back half
    const back = new THREE.CylinderGeometry(0.64, 0.64, 1.7, 12, 1, true, -Math.PI / 2, Math.PI)
    back.scale(1, 1, 0.8)
    k.add(pr(back), mat.hull, { solid: true })
    k.add(pr(tf(box(1.5, 2.9, 0.25), 0, 0, 0.55)), mat.dark, { solid: true })
    for (const s of [-1, 1]) k.add(pr(tf(new THREE.SphereGeometry(0.64, 10, 6, 0, TAU, 0, Math.PI / 2), 0, s * 0.85, 0, 0, s < 0 ? Math.PI : 0)), mat.hull)
    // the glass: shards round the rim, bent outward
    for (let i = 0; i < 12; i++) {
      const u = (i / 11) * 2 - 1 // along the rim, end to end
      for (const side of [-1, 1]) {
        const g = shard(0.35 + k.rnd() * 0.45, 0.16 + k.rnd() * 0.1)
        g.rotateX(-0.4 - k.rnd() * 0.6) // (outward)
        g.rotateZ(side * (1.2 + k.rnd() * 0.3))
        g.translate(side * 0.6, u * 0.8, -0.05)
        k.add(pr(g), mat.glass)
      }
    }
    // frost spilled out, and from one, marks dragged across the floor to the dark
    k.add(tf(new THREE.CircleGeometry(2.2, 16), x, 0.05, z, 0, -Math.PI / 2), mat.hull)
    if (n === 2) {
      for (let i = 0; i < 9; i++) {
        const t0 = i / 9
        const px = x + (Math.cos(a) * 18 - x) * t0 * 0.45,
          pz = z + (Math.sin(a) * 18 - z) * t0 * 0.45
        for (const s of [-0.3, 0.3]) k.add(tf(box(0.12, 0.02, 0.9), px + s * Math.sin(a), 0.06, pz - s * Math.cos(a), Math.PI / 2 - a), mat.dark)
      }
    }
  })
  // vapour lines: thin coolant pipes overhead from the header to the spire
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.8
    k.add(pipe([v3(Math.cos(a) * (PR + 1.6), 33.5, Math.sin(a) * (PR + 1.6)), v3(Math.cos(a) * 9, 30, Math.sin(a) * 9), v3(Math.cos(a) * 1.4, 27, Math.sin(a) * 1.4)], 0.25, 20, 6), mat.gold)
  }

  // ── The moment ──
  let next = 10,
    phase = -1,
    died = -1,
    shifter = -1
  const tmp = new THREE.Color()
  k.onUpdate((_t, dt, near) => {
    next -= dt
    if (near && next < 0 && phase < 0) {
      // a lit pod low enough to see dies; one across the vault (an occupied one) is chosen to move
      for (let tries = 0; tries < 40; tries++) {
        const i = Math.floor(Math.random() * Math.min(N, PER * 4))
        lights.getColorAt(i, tmp)
        if (tmp.g > 0.9) {
          died = i
          break
        }
      }
      shifter = Math.floor(Math.random() * Math.min(N, PER * 5))
      phase = 0
      next = 50 + Math.random() * 50
    }
    if (phase >= 0) {
      phase += dt
      if (died >= 0) {
        // a stutter, then dark
        const v = phase < 1.2 ? (Math.sin(phase * 40) > 0 ? 1 : 0.1) : 0
        lights.setColorAt(died, tmp.copy(ON).multiplyScalar(v))
        if (lights.instanceColor) lights.instanceColor.needsUpdate = true
      }
      frost.uniforms.uShiftId.value = shifter
      frost.uniforms.uShift.value = THREE.MathUtils.smoothstep(phase, 2.5, 3.4)
      if (phase > 4) phase = -1 // (the dead light stays dead; the one that moved stays moved)
    }
  })
}

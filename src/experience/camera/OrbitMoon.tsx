import { useEffect, useImperativeHandle, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE, PLANET_R } from '../world/planet'
import { fly } from '../../systems/flight/flight'
import { EARTH_DIR, SUN_DIR } from '../world/constants'
import { GPU } from '../../app/gpu'
import { orbit } from '../../stores/orbit'
import { flag } from '../../stores/profileFlags'
import { asset } from '../../utils/asset'

/**
 * The moon seen from orbit (the launch page's opening, camera/CameraShot.tsx): a true sphere, the size of the world's
 * datum, its surface made once on the GPU into two cube maps — the albedo (bright cratered highlands, dark smooth
 * maria flooding the old basins, fresh craters with bright rims and long rays) and the relief's normals (craters at
 * nine scales: bowls, raised rims, ejecta, flat floors and central peaks in the large ones). Lit as the Moon is lit:
 * Lommel–Seeliger regolith, a hard terminator, earthshine on the night side, the Sun where the game's Sun is.
 *
 * Drawn over the terrain (whatever its depth: from that far the streamed terrain is coarse; this is what a moon looks like
 * from orbit), it dissolves into the real ground as the camera comes down, and is gone once the visitor has landed.
 * Made in strips over a second or two of frames (never a long frame); the launch page shows the moon only once
 * it's made (`orbit.baked`).
 */
const R = PLANET_R

// (every loop's count is read from a uniform, \`uZero\` = 0: with fixed counts, Direct3D's compiler unrolled
// them all, into a program that took ~50 s to compile — the page frozen while it did)
const NOISE = /* glsl */ `
uniform int uZero;
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), u.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), u.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
float fbm(vec3 p, int oct) {
  float s = 0.0, a = 0.5, w = 0.0;
  for (int i = 0; i < oct + uZero; i++) { s += a * vnoise(p); w += a; p = p * 2.07 + 17.3; a *= 0.5; }
  return s / w;
}`

// the surface, as a function of the direction from the centre
const SURFACE = /* glsl */ `
${NOISE}
// the great basins, flooded: the maria (direction, angular radius)
const int NB = 7;
const vec4 BASIN[NB] = vec4[NB](
  vec4(normalize(vec3(-0.55, 0.62, -0.56)), 0.5),
  vec4(normalize(vec3(-0.15, 0.35, -0.92)), 0.30),
  vec4(normalize(vec3(0.42, 0.78, -0.46)), 0.33),
  vec4(normalize(vec3(-0.92, 0.1, -0.36)), 0.36),
  vec4(normalize(vec3(0.74, 0.3, -0.6)), 0.3),
  vec4(normalize(vec3(-0.3, -0.42, -0.86)), 0.24),
  vec4(normalize(vec3(0.6, -0.65, 0.45)), 0.2)
);
// the young craters whose rays run out across the face
const int NR = 4;
const vec4 RAYC[NR] = vec4[NR](
  vec4(normalize(vec3(0.38, 0.55, 0.74)), 0.030),
  vec4(normalize(vec3(-0.62, 0.48, 0.1)), 0.022),
  vec4(normalize(vec3(0.15, -0.2, -0.97)), 0.026),
  vec4(normalize(vec3(-0.2, 0.92, 0.33)), 0.018)
);
float mareAt(vec3 p) {
  float e = fbm(p * 3.1 + 4.0, 4) - 0.5;
  float m = 0.0;
  for (int i = 0; i < NB + uZero; i++) {
    float th = acos(clamp(dot(p, BASIN[i].xyz), -1.0, 1.0));
    m = max(m, smoothstep(BASIN[i].w + 0.05, BASIN[i].w - 0.07, th + e * 0.22));
  }
  // and the irregular lava plains between
  m = max(m, smoothstep(0.55, 0.62, fbm(p * 1.7 + 9.0, 5)));
  return m;
}
// craters at nine scales (each looked up in its own cell only: one whose rim would cross the cell is left out)
float craters(vec3 p, float mare, inout float fresh) {
  float h = 0.0, f = 2.6;
  for (int o = 0; o < 9 + uZero; o++) {
    float fo = float(o) / 8.0;
    for (int g = 0; g < 2 + uZero; g++) {
      float gg = float(g);
      vec3 q = p * f + gg * vec3(0.5, 0.31, 0.77) + float(o) * 7.13;
      vec3 c = floor(q);
      float pr = hash13(c * 1.7 + 3.1 + gg * 5.0 + float(o));
      float dens = mix(0.4, 0.9, fo) * (1.0 - mare * mix(0.6, 0.85, fo));
      if (pr > dens) continue;
      vec3 rnd = hash33(c + gg * 19.0 + float(o) * 3.0);
      float r = mix(0.07, 0.2, pow(hash13(c + 11.0 + gg), 1.6));
      // the centre, on the sphere
      vec3 ctr = c + 0.25 + 0.5 * rnd - gg * vec3(0.5, 0.31, 0.77) - float(o) * 7.13;
      ctr = normalize(ctr) * f + gg * vec3(0.5, 0.31, 0.77) + float(o) * 7.13;
      vec3 lo = ctr - c, hi = c + 1.0 - ctr;
      float room = min(min(min(lo.x, lo.y), lo.z), min(min(hi.x, hi.y), hi.z));
      if (room < 1.9 * r) continue;
      float d = length(q - ctr) / r;
      if (d > 1.9) continue;
      float age = hash13(c + 5.0 + gg * 2.0);
      float big = 1.0 - smoothstep(1.0, 3.0, float(o));
      // the bowl, a raised rim, the ejecta apron
      float hc = d < 1.0 ? d * d - 1.0 : 0.0;
      hc = mix(hc, max(hc, -0.62) + 0.42 * exp(-d * d / 0.025), big); // flat floors, central peaks
      hc += 0.32 * exp(-pow((d - 1.0) / 0.2, 2.0));
      hc += d > 1.0 ? 0.1 * exp(-(d - 1.0) * 3.5) : 0.0;
      hc *= 1.0 - smoothstep(1.5, 1.9, d);
      float depth = r / f * mix(0.42, 0.1, age);
      h += hc * depth;
      fresh += (1.0 - age) * (1.0 - age) * (0.55 * exp(-pow((d - 1.0) / 0.25, 2.0)) + 0.4 * exp(-max(d - 1.0, 0.0) * 2.5) * step(0.0, d)) * smoothstep(1.9, 1.2, d) * (0.4 + 0.6 * big);
    }
    f *= 1.72;
  }
  return h;
}
float raysAt(vec3 p, inout float h) {
  float ray = 0.0;
  for (int i = 0; i < NR + uZero; i++) {
    vec3 C = RAYC[i].xyz;
    float rc = RAYC[i].w;
    float th = acos(clamp(dot(p, C), -1.0, 1.0));
    vec3 e1 = normalize(cross(C, vec3(0.3, 1.0, 0.2)));
    vec3 e2 = cross(C, e1);
    float ph = atan(dot(p, e2), dot(p, e1));
    vec3 cp = vec3(cos(ph), sin(ph), float(i) * 3.0);
    float streak = pow(fbm(cp * 9.0, 3), 3.0) * 6.0 + pow(vnoise(cp * 31.0), 4.0) * 2.0;
    streak *= 0.6 + 0.8 * fbm(p * 22.0 + float(i), 3);
    ray += streak * exp(-th / (rc * 14.0)) * smoothstep(rc * 1.2, rc * 2.2, th);
    // the crater itself
    float d = th / rc;
    float hc = d < 1.0 ? d * d - 1.0 : 0.0;
    hc = max(hc, -0.6) + 0.4 * exp(-d * d / 0.03) + 0.35 * exp(-pow((d - 1.0) / 0.2, 2.0));
    h += hc * rc * 0.3 * (1.0 - smoothstep(1.4, 2.0, d));
    ray += 1.2 * exp(-pow((d - 1.0) / 0.5, 2.0));
  }
  return ray;
}
float heightAt(vec3 p) {
  float m = mareAt(p);
  float fr = 0.0;
  float h = craters(p, m, fr);
  raysAt(p, h);
  h += (fbm(p * 7.0, 5) - 0.5) * 0.012 * (1.0 - 0.6 * m);
  // the maria: lower, smoothed (lava filled the old relief)
  h = mix(h, -0.004 + h * 0.3, m);
  return h;
}`

const BAKE_VS = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`
const BAKE_FS = /* glsl */ `
precision highp float;
uniform int uFace;
uniform int uMode;
uniform float uSize;
${SURFACE}
vec3 faceDir(vec2 st) {
  float a = st.x * 2.0 - 1.0, b = st.y * 2.0 - 1.0;
  if (uFace == 0) return vec3(1.0, -b, -a);
  if (uFace == 1) return vec3(-1.0, -b, a);
  if (uFace == 2) return vec3(a, 1.0, b);
  if (uFace == 3) return vec3(a, -1.0, -b);
  if (uFace == 4) return vec3(a, -b, 1.0);
  return vec3(-a, -b, -1.0);
}
void main() {
  vec3 p = normalize(faceDir(gl_FragCoord.xy / uSize));
  if (uMode == 1) {
    // the relief's normal, from the height's slope over a texel or so
    float e = 1.6 / uSize;
    vec3 t1 = normalize(cross(p, abs(p.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(p, t1);
    // (one call in a loop, not three inlined)
    float hs[3];
    for (int k = 0; k < 3 + uZero; k++) hs[k] = heightAt(normalize(p + (k == 1 ? t1 : k == 2 ? t2 : vec3(0.0)) * e));
    float h0 = hs[0], h1 = hs[1], h2 = hs[2];
    vec3 n = normalize(p - 1.6 * ((h1 - h0) * t1 + (h2 - h0) * t2) / e);
    gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
    return;
  }
  float m = mareAt(p);
  float fr = 0.0;
  float hh = craters(p, m, fr);
  float ray = raysAt(p, hh);
  float v = fbm(p * 11.0 + 2.0, 5);
  float hl = 0.6 + 0.22 * (v - 0.5) + 0.1 * (fbm(p * 40.0, 4) - 0.5);
  float ma = 0.21 + 0.08 * (fbm(p * 5.0 + 7.0, 4) - 0.5) + 0.03 * (v - 0.5);
  float a = mix(hl, ma, m);
  a += fr * 0.22 + ray * 0.2;
  // the maria's tint: a breath blue in the titanium-rich flows, brown in the others; the highlands a warm grey
  float ti = fbm(p * 4.0 + 1.0, 3);
  vec3 tint = mix(vec3(1.0, 0.975, 0.94), mix(vec3(1.0, 0.95, 0.88), vec3(0.92, 0.95, 1.0), smoothstep(0.4, 0.6, ti)), m);
  gl_FragColor = vec4(clamp(a, 0.0, 1.0) * tint, 1.0);
}`

const VS = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vDir;
varying vec3 vWorld;
void main() {
  vDir = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`
const FS = /* glsl */ `
uniform samplerCube uAlb;
uniform samplerCube uNrm;
uniform vec3 uSun;
uniform vec3 uEarth;
uniform float uFade;
uniform float uGain;
uniform mat3 uRot;
// NASA's maps of the real Moon (public/textures/moon, the CGI Moon Kit: LROC colour, relief from LOLA elevation),
// equirectangular; once loaded they replace the procedural cube maps
uniform sampler2D uColMap;
uniform sampler2D uNrmMap;
uniform float uReal;
varying vec3 vDir;
varying vec3 vWorld;
#include <logdepthbuf_pars_fragment>
void main() {
#include <logdepthbuf_fragment>
  vec3 o = normalize(vDir);
  vec3 d = uRot * o;
  vec3 a = textureCube(uAlb, o).rgb * 0.24; // (the Moon's albedo: ~0.07 in the maria, ~0.15–0.2 in the highlands)
  vec3 n = uRot * normalize(textureCube(uNrm, o).xyz * 2.0 - 1.0);
  if (uReal > 0.5) {
    // longitude and latitude (the wrap's seam: of two equal longitudes, the one whose derivative is smooth here)
    // (turned so the Moon's near side — its familiar face, the maria — is what the start page shows: the orbit view
    // looks at longitude ~114° of this frame)
    float u = atan(o.x, o.z) / 6.2831853 + 0.5 - 0.3172;
    float u2 = fract(u + 0.5) - 0.5;
    float uu = fwidth(u) <= fwidth(u2) + 1e-6 ? u : u2;
    float v = asin(clamp(o.y, -1.0, 1.0)) / 3.1415927 + 0.5;
    vec2 uv = vec2(uu, v);
    a = texture2D(uColMap, uv).rgb * 0.3;
    vec3 tn = texture2D(uNrmMap, uv).xyz * 2.0 - 1.0;
    vec3 east = normalize(vec3(o.z, 0.0, -o.x) + vec3(1e-5, 0.0, 0.0));
    vec3 north = cross(o, east);
    n = uRot * normalize(east * tn.x + north * tn.y + o * tn.z);
  }
  vec3 V = normalize(cameraPosition - vWorld);
  float mu0 = max(dot(n, uSun), 0.0);
  float mu = max(dot(n, V), 0.0);
  float geo = dot(d, uSun);
  // regolith: Lommel–Seeliger (the full moon's flat disc) with a little Lambert; a hard terminator
  float ls = mix(mu0, 2.0 * mu0 / (mu0 + mu + 1e-3), 0.72) * smoothstep(-0.02, 0.05, geo);
  float ph = acos(clamp(dot(uSun, V), -1.0, 1.0));
  ls *= 1.0 + 0.4 * exp(-ph / 0.1);
  vec3 c = a * ls * uGain;
  // the night side: earthshine, faint and cool
  c += a * vec3(0.5, 0.62, 0.9) * 0.035 * max(dot(d, uEarth), 0.0) * (1.0 - smoothstep(-0.05, 0.08, geo)) * uGain;
  gl_FragColor = vec4(c, uFade);
}`

/** The globe's handle (camera/CameraShot.tsx turns it). */
export interface Globe {
  spin(q: THREE.Quaternion): void
  /** where the camera is now (once it's placed for the frame): the globe seen while it's high, dissolving into the ground below as it comes down */
  seen(cam: THREE.Vector3): void
  /** flying the rocket: the globe takes over from the ground as it climbs (60–160 m up) — round, and detailed */
  flight(cam: THREE.Vector3): void
}

export function OrbitMoon({ ref }: { ref?: React.Ref<Globe> }) {
  const { gl } = useThree()
  const size = GPU.mobile ? 512 : 1024
  const bake = useMemo(() => {
    const opts = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType, depthBuffer: false }
    const alb = new THREE.WebGLCubeRenderTarget(size, opts)
    const nrm = new THREE.WebGLCubeRenderTarget(size, opts)
    alb.texture.anisotropy = nrm.texture.anisotropy = 4
    const mat = new THREE.ShaderMaterial({
      vertexShader: BAKE_VS,
      fragmentShader: BAKE_FS,
      uniforms: { uFace: { value: 0 }, uMode: { value: 0 }, uSize: { value: size }, uZero: { value: 0 } },
      depthTest: false,
      depthWrite: false,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    quad.frustumCulled = false
    const scene = new THREE.Scene()
    scene.add(quad)
    return { alb, nrm, mat, scene, cam: new THREE.Camera(), step: 0, ready: false, asked: false }
  }, [size])
  const STRIPS = GPU.mobile ? 4 : 8
  const TOTAL = 6 * 2 * STRIPS

  const globe = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: {
        uAlb: { value: bake.alb.texture },
        uNrm: { value: bake.nrm.texture },
        uSun: { value: SUN_DIR.clone().normalize() },
        uEarth: { value: EARTH_DIR.clone().normalize() },
        uFade: { value: 1 },
        uGain: { value: 3.4 * 1.2 },
        uRot: { value: new THREE.Matrix3() },
        uColMap: { value: null as THREE.Texture | null },
        uNrmMap: { value: null as THREE.Texture | null },
        uReal: { value: 0 },
      },
      transparent: true,
      // drawn over whatever is there (the coarse far terrain, the stations' beams), its own depth written for the rings
      depthFunc: THREE.AlwaysDepth,
      depthWrite: true,
      fog: false,
    })
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, GPU.mobile ? 128 : 224, GPU.mobile ? 80 : 140), mat)
    mesh.position.copy(CENTRE)
    mesh.renderOrder = 950
    mesh.userData.orbitKeep = true
    mesh.frustumCulled = false
    mesh.visible = false
    // the real Moon's maps (4096×2048; 2048 on a phone): loaded in the background, switched in when both are here
    const big = !GPU.mobile
    const loader = new THREE.TextureLoader()
    const maps: THREE.Texture[] = []
    const got = () => {
      if (maps.length < 2 || flag('noreal')) return
      mat.uniforms.uReal.value = 1
    }
    loader.load(asset(`textures/moon/moon-color${big ? '' : '-2k'}.jpg`), (t) => {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 16 // (three clamps it to what the GPU offers)
      t.wrapS = THREE.RepeatWrapping
      mat.uniforms.uColMap.value = t
      maps.push(t)
      got()
    })
    loader.load(asset(`textures/moon/moon-normal${big ? '' : '-2k'}.jpg`), (t) => {
      t.colorSpace = THREE.NoColorSpace
      t.anisotropy = 16
      t.wrapS = THREE.RepeatWrapping
      mat.uniforms.uNrmMap.value = t
      maps.push(t)
      got()
    })
    return { mesh, mat }
  }, [bake])

  const m4 = useMemo(() => new THREE.Matrix4(), [])
  useImperativeHandle(ref, () => ({
    spin(q) {
      globe.mesh.quaternion.copy(q)
      globe.mat.uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q))
    },
    seen(cam) {
      const alt = cam.distanceTo(CENTRE) - R
      // (whole while the world below isn't drawn yet)
      const k = orbit.baked ? (orbit.showWorld ? THREE.MathUtils.smoothstep(alt, R * 0.2, R * 0.5) : 1) * orbit.globe : 0
      globe.mat.uniforms.uFade.value = k
      globe.mesh.visible = k > 0.003
      globe.mat.depthFunc = THREE.AlwaysDepth
      fly.high = 0
    },
    flight(cam) {
      // The moon is small (191 m): seen from a rocket a few hundred metres up, its craters and hills bump its
      // outline into a lumpy rock, and the far ground is coarse. From 60 m up the globe — a true sphere, its
      // surface baked at 1024² a face — fades in over the ground, and has it to itself from 160 m (the ground
      // and rocks then hidden: experience/Experience.tsx). Depth-tested here (the rocket in front of it).
      const alt = cam.distanceTo(CENTRE) - R
      const k = orbit.baked ? THREE.MathUtils.smoothstep(alt, 60, 160) : 0
      fly.high = k
      globe.mat.uniforms.uFade.value = k
      globe.mesh.visible = k > 0.003
      globe.mat.depthFunc = THREE.LessEqualDepth
    },
  }), [globe, m4])

  useEffect(
    () => () => {
      bake.alb.dispose()
      bake.nrm.dispose()
      bake.mat.dispose()
      globe.mat.dispose()
      globe.mesh.geometry.dispose()
      orbit.baked = false
    },
    [bake, globe],
  )

  useFrame(() => {
    // made a strip at a time
    if (flag('noglobe')) {
      orbit.baked = true
      return
    }
    // (its program made in the background first: drawn straight away, the page waited 1–5 s for it)
    if (!bake.ready) {
      if (!bake.asked) {
        bake.asked = true
        // (with its target bound: drawn into a target the program is another variant — no tone mapping, linear)
        const prev = gl.getRenderTarget()
        gl.setRenderTarget(bake.alb, 0)
        void gl.compileAsync(bake.scene, bake.cam).then(() => (bake.ready = true))
        gl.setRenderTarget(prev)
      }
      return
    }
    if (bake.step < TOTAL) {
      const s = bake.step++
      const strip = s % STRIPS
      const mode = Math.floor(s / STRIPS) % 2
      const face = Math.floor(s / (STRIPS * 2))
      const rt = mode ? bake.nrm : bake.alb
      const rows = size / STRIPS
      rt.scissor.set(0, strip * rows, size, rows)
      rt.scissorTest = true
      bake.mat.uniforms.uFace.value = face
      bake.mat.uniforms.uMode.value = mode
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(rt, face)
      gl.render(bake.scene, bake.cam)
      gl.setRenderTarget(prev)
      rt.scissorTest = false
      if (bake.step === TOTAL) orbit.baked = true
      return
    }
  })
  return <primitive object={globe.mesh} />
}

import { mood } from '../systems/audio/moodState'
import { story } from '../experience/world/story'
import { cinema, updateBars } from '../experience/world/cinema'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useReveal } from '../stores/reveal'
import { orbit } from '../stores/orbit'
import { fly, useFlight } from '../systems/flight/flight'
import { timed } from '../utils/perfMarks'
import { pipeline } from './pipelineState'
import { GPU } from './gpu'
import { dayNight, stepDayNight } from '../experience/world/daynight'
import { gpuBegin, gpuEnd, gpuFrameMs, gpuPoll } from '../utils/gpuTimer'
import { devStats, recordFrame } from './devStats'
import { flag } from '../stores/profileFlags'
import { skyFrame } from '../experience/world/skyFrame'
import { altitude } from '../experience/world/planet'

/**
 * The frame, rendered the way game engines keep a steady 60 FPS on any GPU:
 *
 * 1. Dynamic resolution without stalls. The scene is drawn into an offscreen buffer allocated once,
 *    at the screen's full size. To lighten a frame, it's drawn into a smaller corner of that same buffer
 *    (viewport + scissor) — nothing is ever reallocated, so changing the resolution is free. (Resizing
 *    the canvas instead stalled the game for up to 2.4 s: docs/PERFORMANCE.md.)
 * 2. Upscale with sharpening. That HDR image is stretched to the screen through contrast-adaptive
 *    sharpening (after AMD FidelityFX CAS) on dedicated GPUs, which restores the detail a lower
 *    resolution softens, then tone-mapped (ACES) and converted to sRGB.
 * 3. A controller that watches missed frames, not frame time: on a 60 Hz screen every frame lasts 16.7 ms
 *    whether the GPU has room or not, but a frame that misses its refresh shows. Over 8% of the last 2 s
 *    missed → 10% fewer pixels; 3 clean seconds → 5% more, never past a level that missed in the last
 *    10 s. On faster screens it only defends 60 FPS (it never gives up resolution to chase 144).
 * 4. Quality fallback: if even half resolution misses frames, MSAA goes off, then shadow detail halves —
 *    in place, without reloading anything.
 * 5. Where the GPU's own time is measured (timer queries), the controller aims straight at the resolution
 *    the GPU can afford (its time grows with the pixel count), instead of 5% steps. A frame missed while
 *    the GPU was mostly idle is the CPU's: fewer pixels wouldn't help, so the resolution isn't lowered.
 * 6. The camera's character, in the same final pass (no extra pass): a film grade — clean neutral-cool
 *    balance, true blacks and a filmic S-curve, vibrance on the sky's colours only — a soft vignette, fine grain, and the Sun's lens
 *    flare (a streak and a few ghosts along the line through the centre), only while the Sun is on screen
 *    and not behind the ground (checked on the CPU, a few height samples along the line of sight).
 *    `?x=nograde` turns all of it off.
 */

// Never below 70% (at 50% the picture went visibly soft); past that, quality gives way instead.
// (desktops: 75%, so even a struggling laptop stays close to its screen's own resolution — sharpened back up)
const MIN_SCALE = GPU.mobile ? 0.65 : 0.75
// The screen's own rate is defended (60 on most, up to 144 on fast ones: app/pipelineState.ts).
let TARGET_MS = 1000 / 60
let MISS_MS = TARGET_MS * 1.25 // a frame this long missed its refresh
let GPU_BUDGET = TARGET_MS * 0.75 // aimed-for GPU time per frame (room for the CPU and spikes)

const BLIT_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const BLIT_FS = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uScale; // the used part of the buffer
uniform vec2 uTexel; // one buffer pixel, in uv
uniform float uSharp; // 0…1
uniform float uExposure;
uniform float uGrade; // 0 off, 1 on
uniform float uTime, uAspect;
uniform vec2 uSun; // the Sun on screen (0…1)
uniform float uFlare; // the flare's strength now (0: the Sun off screen or hidden)
uniform sampler2D uBloom; uniform float uBloomK; // bloom (quarter resolution, blurred): added before the tone curve
uniform float uBars; // the letterbox (0…1): cinematic moments (world/cinema.ts)
uniform float uCave; // 0…1, deep in the cave: a heavier vignette, a colder dark
uniform float uStreak; // the anamorphic streak's strength
uniform float uTrip; // the hallucination (world/story.ts): the picture breathes, doubles, splits, shifts colour
uniform float uFlash; // a white-out (0…1)
uniform vec3 uMoodTint; uniform float uMoodSat, uMoodPulse; // the radio's music (systems/audio/mood.ts): a balance, a saturation, its hits
uniform float uBlur; // speed: radial motion blur and colour fringe toward the edges (camera/speedFx.ts)
// The comic edition (styles/comic.css, in the world too): ink outlines where the depth breaks, the tones flattened
// into a few bands with halftone dots between the darker ones, and print misregistration (the colour plates
// slipping) on a boost.
uniform sampler2D uDepth; uniform float uNear, uFar;
uniform float uInk; // 0…1, the outlines
uniform float uToon; // 0…1, the banded tones and halftone
uniform float uMisreg; // 0…1, the plates' slip
uniform float uDotPx; // the halftone cell, in screen pixels
uniform float uInkPx; // the line's reach, in buffer pixels
uniform float uInkDebug;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// A soft disc (a flare ghost) of radius r at c, in aspect-corrected screen space.
float ghost(vec2 p, vec2 c, float r) { float d = length((p - c) * vec2(uAspect, 1.0)); return 1.0 - smoothstep(r * 0.55, r, d); }
// The film grade, on the display-referred picture (0…1, sRGB).
vec3 grade(vec3 c, vec2 p) {
  const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  float l = dot(c, LUM);
  // Balance: a clean, slightly cool neutral. The regolith reads true grey, the Sun a white key; only the
  // deep shadows lean a breath toward blue (space), and nothing is pushed warm — warmth is for lamps.
  c *= mix(vec3(0.97, 0.997, 1.04), vec3(1.0, 1.0, 1.006), smoothstep(0.08, 0.55, l));
  // Contrast: a filmic S — the black point set down to true black (a hair under 0.01 goes to 0), open
  // mid-tones with real density, the highlights rolled into white rather than clipped.
  // (in the cave the floor is kept: the headlamp's dark has to stay readable)
  float bp = 0.012 * (1.0 - uCave);
  c = max(c - bp, 0.0) / (1.0 - bp);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
  // The floor: black with a faint blue undertone (deep space, not grey-indigo haze).
  c += vec3(0.0, 0.0015, 0.005) * (1.0 - uCave * 0.6);
  // Colour by intent: near-neutrals stay neutral (the ground, the rover's whites), while colours that are
  // already there (the Milky Way's cobalt and magenta, lamps, the alien's light) gain richness — a
  // vibrance, strongest on the cool blues and violets of the sky, eased off in the brightest highlights.
  float l2 = dot(c, LUM);
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float chroma = (mx - mn) / max(mx, 1e-3);
  float cool = smoothstep(0.0, 0.08, c.b - c.r) + 0.6 * smoothstep(0.0, 0.08, min(c.b, c.r) - c.g);
  float vib = smoothstep(0.06, 0.22, chroma) * (1.0 - smoothstep(0.75, 1.0, l2)) * (0.22 + 0.22 * min(cool, 1.0));
  c = max(mix(vec3(l2), c, 1.0 + vib), 0.0);
  // The music's mood: the section's colour balance and saturation (neutral with no song on).
  c = max(mix(vec3(dot(c, LUM)), c, uMoodSat), 0.0) * uMoodTint;
  // Vignette: a gentle oval lens fall-off (the corners settle, the centre stays clean), heavier in the cave.
  vec2 q = (p - 0.5) * vec2(uAspect, 1.0);
  c *= 1.0 - (0.24 + 0.4 * uCave - 0.06 * uMoodPulse) * smoothstep(0.35, 1.15, length(q * vec2(0.85, 1.0)));
  // Fine grain, strongest in the mid-tones (not in pure black or white): texture, never haze.
  c += (hash(p * 1013.0 + fract(uTime * 7.13)) - 0.5) * (0.012 + 0.03 * uCave) * (1.0 - abs(l * 2.0 - 1.0));
  // The letterbox: 2.39:1 bars easing in for cinematic moments.
  float bar = 0.5 - 0.5 * min(1.0, uAspect / 2.39) ;
  float b = bar * uBars;
  c *= smoothstep(b, b + 0.002, p.y) * smoothstep(b, b + 0.002, 1.0 - p.y);
  return clamp(c, 0.0, 1.0);
}
// The Sun's lens flare, added in light (before tone mapping): a horizontal streak through the Sun and
// ghosts along the line from it through the centre of the frame.
// The Sun through a camera lens, in vacuum: a hot core blooming into a wide soft halo (the glare of
// a source far brighter than anything else in view), a faint six-pointed starburst from the lens's
// hexagonal aperture, a trace of horizontal streak, and the barest ghosts along the axis through the
// middle of the frame — warm-white, never coloured blobs.
vec3 flare(vec2 p) {
  if (uFlare <= 0.001) return vec3(0.0);
  vec2 d = (p - uSun) * vec2(uAspect, 1.0);
  float r = length(d);
  float glow = exp(-r * 9.0) * 0.32 + exp(-r * 32.0) * 0.55 + 0.18 / (1.0 + r * r * 2500.0);
  float th = atan(d.y, d.x);
  float burst = pow(abs(cos(3.0 * th + 0.35)), 90.0) * exp(-r * 7.5) * 0.11 + pow(abs(cos(3.0 * th + 0.35 + 0.5236)), 160.0) * exp(-r * 12.0) * 0.05;
  float streak = exp(-abs(d.y) * 260.0) * exp(-abs(d.x) * 3.2) * 0.14;
  vec2 axis = vec2(0.5) - uSun;
  float g = ghost(p, uSun + axis * 0.7, 0.03) * 0.05 + ghost(p, uSun + axis * 1.4, 0.055) * 0.035 + ghost(p, uSun + axis * 1.9, 0.08) * 0.02;
  return (vec3(1.0, 0.965, 0.92) * (glow + burst + streak) + vec3(0.94, 0.95, 0.97) * g) * uFlare;
}
vec3 RRTAndODTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) { // three.js's ACESFilmicToneMapping
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= uExposure / 0.6;
  return clamp(OUT * RRTAndODTFit(IN * c), 0.0, 1.0);
}
vec3 tap(vec2 uv) { return texture2D(uTex, min(uv, uScale - uTexel * 0.5)).rgb; }
float lin(vec2 uv) {
  float d = texture2D(uDepth, clamp(uv, uTexel * 0.5, uScale - uTexel * 0.5)).r;
  return uNear * uFar / (uFar - d * (uFar - uNear));
}
// The ink: where the depth bends sharply (the Laplacian, relative to the distance: flat ground and smooth slopes
// give none, silhouettes and the horizon a line), thinning out with distance.
float ink(vec2 uv) {
  vec2 o = uTexel * uInkPx;
  float c = lin(uv);
  float n = lin(uv + vec2(0.0, o.y)), s = lin(uv - vec2(0.0, o.y)), e = lin(uv + vec2(o.x, 0.0)), w = lin(uv - vec2(o.x, 0.0));
  // silhouettes: a neighbour much farther (the line on the near object's side); creases: the depth bending
  float jump = (max(max(n, s), max(e, w)) - c) / c;
  float lap = abs(n + s + e + w - 4.0 * c) / c;
  float k = max(smoothstep(0.045, 0.12, jump), 0.45 * smoothstep(0.07, 0.22, lap));
  // (bold up close, thinning with distance: silhouettes and the horizon inked, the far ground's texture not)
  return k * (1.0 - smoothstep(180.0, 900.0, c) * 0.85);
}
// Banded tones: brightness in four steps, the darker transitions in halftone dots (on a 45° screen), the lighter
// ones a short soft step; the hue kept.
vec3 toon(vec3 o, vec2 frag) {
  float l = dot(o, vec3(0.2126, 0.7152, 0.0722));
  if (l < 0.004) return o;
  const float N = 4.0;
  float x = l * N, b = floor(x), f = x - b;
  vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (frag / uDotPx);
  float r = length(fract(g) - 0.5);
  float rad = sqrt(f) * 0.62;
  float aa = 0.9 / uDotPx;
  float on = b < 2.0 ? 1.0 - smoothstep(rad - aa, rad + aa, r) : smoothstep(0.35, 0.65, f);
  float l2 = (b + mix(0.15, 1.0, on) * (0.25 + 0.75 * step(0.02, f))) / N;
  l2 = max(l2, l * 0.35); // (never all the way to black: the ground keeps a trace of its texture)
  return o * (min(l2, 1.0) / l);
}
vec3 srgb(vec3 c) { return mix(pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
void main() {
  vec2 uv = vUv * uScale;
  // The hallucination: the frame breathes and swims, a second image drifts off the first, the colours
  // part at the edges — as if the air itself had gone strange.
  if (uTrip > 0.001) {
    vec2 w = vec2(sin(vUv.y * 9.0 + uTime * 1.3) + sin(vUv.y * 23.0 - uTime * 2.1) * 0.4, cos(vUv.x * 7.0 - uTime * 1.1) + cos(vUv.x * 19.0 + uTime * 1.7) * 0.4);
    vec2 d0 = vUv - 0.5;
    float breathe = 1.0 - 0.035 * uTrip * (0.5 + 0.5 * sin(uTime * 1.6));
    uv = (0.5 + d0 * breathe + w * 0.006 * uTrip) * uScale;
  }
  vec3 c = tap(uv);
  if (uTrip > 0.001) {
    vec2 g = vec2(sin(uTime * 0.7), cos(uTime * 0.53)) * 0.018 * uTrip * uScale;
    c = mix(c, tap(uv + g), 0.42 * uTrip);
    vec2 ca = (vUv - 0.5) * 0.012 * uTrip * uScale;
    c.r = mix(c.r, tap(uv + ca).r, 0.8 * uTrip);
    c.b = mix(c.b, tap(uv - ca).b, 0.8 * uTrip);
  }
  if (uSharp > 0.0) {
    // Contrast-adaptive sharpening (AMD FidelityFX CAS, simplified). Weights from a cheap tone curve
    // (x/(1+x)) so HDR values behave; the sharpening itself on the linear values; ACES once, after.
    vec3 n = tap(uv + vec2(0.0, uTexel.y)), s = tap(uv - vec2(0.0, uTexel.y));
    vec3 e = tap(uv + vec2(uTexel.x, 0.0)), w = tap(uv - vec2(uTexel.x, 0.0));
    vec3 cm = c / (1.0 + c), nm = n / (1.0 + n), sm = s / (1.0 + s), em = e / (1.0 + e), wm = w / (1.0 + w);
    vec3 mn = min(cm, min(min(nm, sm), min(em, wm))), mx = max(cm, max(max(nm, sm), max(em, wm)));
    vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));
    vec3 wgt = amp * (-1.0 / mix(8.0, 5.0, uSharp));
    c = max((c + (n + s + e + w) * wgt) / (1.0 + 4.0 * wgt), 0.0);
  }
  // Speed: the picture streaks outward from just above the middle (where the rover is heading), more
  // toward the edges, the middle left sharp — and a faint colour fringe out there, as a lens at speed.
  if (uBlur > 0.01) {
    vec2 d = vUv - vec2(0.5, 0.54);
    float edge = smoothstep(0.12, 0.62, length(d * vec2(uAspect, 1.0)));
    vec2 st = d * uScale * 0.06 * uBlur * edge;
    vec3 acc = c;
    for (int i = 1; i <= 7; i++) acc += tap(uv - st * (float(i) / 7.0));
    c = acc / 8.0;
    // (a hint only: stronger, thin bright lines — a station's beam — split into coloured stripes)
    vec2 ca = d * uScale * 0.0016 * uBlur * edge;
    c.r = mix(c.r, tap(uv + ca).r, 0.35);
    c.b = mix(c.b, tap(uv - ca).b, 0.35);
  }
  // The plates slipping (a boost): red one way, blue the other, over the whole frame.
  if (uMisreg > 0.01) {
    vec2 m = vec2(uTexel.x, -uTexel.y) * 3.5 * uMisreg;
    c.r = tap(uv + m).r;
    c.b = tap(uv - m).b;
  }
  c += texture2D(uBloom, vUv).rgb * uBloomK;
  // Anamorphic streak: bright lights drawn out sideways in a cold blue line, as through a cinema lens.
  if (uStreak > 0.0) {
    vec3 st = vec3(0.0);
    for (int i = 1; i <= 7; i++) {
      float o = float(i) * 0.022;
      float w = exp(-float(i) * 0.38);
      st += (texture2D(uBloom, vUv + vec2(o, 0.0)).rgb + texture2D(uBloom, vUv - vec2(o, 0.0)).rgb) * w;
    }
    c += st * vec3(0.35, 0.55, 1.0) * uStreak;
  }
  if (uGrade > 0.5) c += flare(vUv);
  vec3 o = srgb(aces(c));
  if (uToon > 0.01) o = mix(o, toon(o, gl_FragCoord.xy), uToon);
  if (uInk > 0.01) {
    // the comic grade: colour a little richer and flatter before the ink goes on
    float lo = dot(o, vec3(0.2126, 0.7152, 0.0722));
    o = clamp(mix(vec3(lo), o, 1.18), 0.0, 1.0);
    o = mix(o, vec3(0.05, 0.05, 0.08), ink(uv) * uInk);
  }
  if (uGrade > 0.5) o = grade(o, vUv);
  if (uInkDebug > 0.5) o = vec3(ink(uv), fract(lin(uv) / 10.0), lin(uv) / 200.0);
  if (uTrip > 0.001) {
    // Colour drifting toward the alien's (chartreuse) and violet in slow turns, saturation up, a pulsing
    // dark at the edges like a heartbeat.
    float l2 = dot(o, vec3(0.2126, 0.7152, 0.0722));
    vec3 tint = mix(vec3(0.72, 1.0, 0.35), vec3(0.75, 0.45, 1.0), 0.5 + 0.5 * sin(uTime * 0.45));
    o = mix(o, mix(vec3(l2), o, 1.5) * tint * 1.15, 0.55 * uTrip);
    float beat = pow(max(0.0, sin(uTime * 7.3)), 12.0) + 0.6 * pow(max(0.0, sin(uTime * 7.3 - 0.9)), 12.0);
    o *= 1.0 - uTrip * (0.25 + 0.2 * beat) * smoothstep(0.25, 0.85, length((vUv - 0.5) * vec2(uAspect, 1.0)));
  }
  o = mix(o, vec3(1.0, 0.99, 0.96), uFlash);
  gl_FragColor = vec4(o, 1.0);
}`

/** the comic edition's live amounts (the plates' slip, smoothed) */
const comicFx = { misreg: 0 }
const REDUCED_MOTION = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function RenderPipeline({ msaa, initialScale = 1, sharpen = true }: { msaa: number; initialScale?: number; sharpen?: boolean }) {
  const { gl, scene, camera } = useThree()
  const blit = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: null },
        uScale: { value: new THREE.Vector2(1, 1) },
        uTexel: { value: new THREE.Vector2() },
        uSharp: { value: 0 },
        uExposure: { value: 1.2 },
        uGrade: { value: flag('nograde') ? 0 : 1 },
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uSun: { value: new THREE.Vector2(-1, -1) },
        uFlare: { value: 0 },
        uBlur: { value: 0 },
        uBars: { value: 0 },
        uMoodTint: { value: new THREE.Vector3(1, 1, 1) },
        uMoodSat: { value: 1 },
        uMoodPulse: { value: 0 },
        uCave: { value: 0 },
        uStreak: { value: 0 },
        uTrip: { value: 0 },
        uFlash: { value: 0 },
        uBloom: { value: null },
        uBloomK: { value: 0 },
        uDepth: { value: null },
        uNear: { value: 0.25 },
        uFar: { value: 30000 },
        uInk: { value: 0 },
        uToon: { value: 0 },
        uMisreg: { value: 0 },
        uDotPx: { value: 5 },
        uInkPx: { value: 1 },
        uInkDebug: { value: new URLSearchParams(location.search).has('inkdebug') ? 1 : 0 },
      },
      vertexShader: BLIT_VS,
      fragmentShader: BLIT_FS,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    quad.frustumCulled = false
    const s = new THREE.Scene()
    s.add(quad)
    // Bloom (a real lens's glow round bright things: sunlit gold foil and metal glints, lights, the rocket's
    // flame): the bright part of the frame at a quarter of the resolution (a soft threshold; capped, so the
    // Sun's disc — its glow is the flare's — doesn't flood the screen), blurred wide in two passes, added
    // before the tone curve. ~1/16 of the pixels: a fraction of a millisecond.
    const pass = (fs: string, uniforms: Record<string, THREE.IUniform>) => {
      const m = new THREE.ShaderMaterial({ uniforms, vertexShader: BLIT_VS, fragmentShader: fs, depthTest: false, depthWrite: false, toneMapped: false })
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)
      q.frustumCulled = false
      const sc = new THREE.Scene()
      sc.add(q)
      return { scene: sc, mat: m }
    }
    const bright = pass(
      `uniform sampler2D uTex; uniform vec2 uScale, uTexel; varying vec2 vUv;
void main() {
  vec2 uv = vUv * uScale;
  vec3 c = vec3(0.0);
  c += texture2D(uTex, uv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(uTex, uv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(uTex, uv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(uTex, uv + uTexel * vec2(1.0, 1.0)).rgb;
  c = min(c * 0.25, vec3(6.0));
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(0.9, 2.2, l);
  gl_FragColor = vec4(c * k, 1.0);
}`,
      { uTex: { value: null }, uScale: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2() } },
    )
    const blur = pass(
      `uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;
void main() {
  // 13 taps, a texel apart, Gaussian weights; run twice each way (two texels apart left gaps that
  // striped the glow round small bright things).
  float w[7]; w[0] = 0.1596; w[1] = 0.1473; w[2] = 0.1159; w[3] = 0.0777; w[4] = 0.0444; w[5] = 0.0216; w[6] = 0.0090;
  vec3 c = texture2D(uTex, vUv).rgb * w[0];
  for (int i = 1; i < 7; i++) {
    vec2 o = uDir * float(i);
    c += (texture2D(uTex, vUv + o).rgb + texture2D(uTex, vUv - o).rgb) * w[i];
  }
  gl_FragColor = vec4(c, 1.0);
}`,
      { uTex: { value: null }, uDir: { value: new THREE.Vector2() } },
    )
    return { scene: s, cam: new THREE.Camera(), mat, bright, blur, bloom: [null, null] as (THREE.WebGLRenderTarget | null)[] }
  }, [])
  const ctl = useRef({ frames: [] as { t: number; miss: boolean }[], clean: 0, cool: 0, ceiling: 1, ceilingFor: 0, floored: 0, t: 0 })

  useEffect(() => {
    pipeline.scale = initialScale
    pipeline.msaa = msaa
    pipeline.tier = 0
    return () => {
      pipeline.rt?.dispose()
      pipeline.rt = null
    }
  }, [initialScale, msaa])

  useFrame((_, rawDt) => {
    const cpu0 = performance.now()
    recordFrame(rawDt * 1000, cpu0)
    gl.info.autoReset = false // (counted per frame here: the scene pass's counters, not the blit's)
    gl.info.reset()
    const W = gl.domElement.width,
      H = gl.domElement.height
    // The buffer: allocated at full size, again only when the window itself changes size (or MSAA does).
    let rt = pipeline.rt
    if (!rt || rt.width !== W || rt.height !== H || rt.samples !== pipeline.msaa) {
      rt?.dispose()
      rt = pipeline.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: pipeline.msaa, depthBuffer: true })
      // (the depth kept as a texture: the comic edition's ink lines are drawn from it)
      rt.depthTexture = new THREE.DepthTexture(W, H, THREE.FloatType)
    }
    // Controller: the share of missed frames over the last 2 s (a sustained trend, not a burst).
    const c = ctl.current
    const ms = rawDt * 1000
    if (Math.abs(TARGET_MS - 1000 / pipeline.hz) > 0.01) {
      TARGET_MS = 1000 / pipeline.hz
      MISS_MS = TARGET_MS * 1.25
      GPU_BUDGET = TARGET_MS * 0.75
    }
    c.t += rawDt
    c.frames.push({ t: c.t, miss: ms > MISS_MS })
    while (c.frames.length && c.t - c.frames[0].t > 2) c.frames.shift()
    if (flag('fixres'))
      pipeline.scale = 1 // (profiling: resolution held at 100%)
    else if (c.t > 4) {
      // (not in the first seconds: loading, the first chunks)
      const missFrac = c.frames.filter((f) => f.miss).length / Math.max(1, c.frames.length)
      const gpu = gpuFrameMs() // 0: not measured
      // The GPU isn't what's slow: frames missed while it was under 80% busy are the CPU's (or another
      // program's); fewer pixels wouldn't help, they'd only blur the picture.
      const gpuRoom = gpu > 0 && gpu < TARGET_MS * 0.8
      c.cool -= rawDt
      c.ceilingFor -= rawDt
      if (c.ceilingFor <= 0) c.ceiling = 1
      if (missFrac > 0.08 && c.cool <= 0 && !gpuRoom) {
        // Missing frames: fewer pixels, and don't come back up to this level for a while.
        c.ceiling = Math.min(c.ceiling, pipeline.scale)
        c.ceilingFor = 10
        const floored = pipeline.scale <= MIN_SCALE + 1e-3
        const fit = gpu > 0 ? pipeline.scale * Math.sqrt(GPU_BUDGET / gpu) : 1
        pipeline.scale = Math.max(MIN_SCALE, Math.min(pipeline.scale * 0.9, fit))
        c.cool = 1
        c.clean = 0
        // Still missing at the floor for a while: give up quality, not smoothness.
        c.floored = floored && missFrac > 0.15 ? c.floored + 1 : 0
        if (c.floored >= 4) {
          c.floored = 0
          fallback(scene)
        }
      } else {
        if (gpu > 0) {
          // Measured: once a second, up to what the GPU can afford.
          c.clean += rawDt
          const fit = Math.min(1, pipeline.scale * Math.sqrt(GPU_BUDGET / gpu))
          if (c.clean > 1 && fit > pipeline.scale * 1.03) {
            pipeline.scale = Math.min(fit, pipeline.scale * 1.25)
            c.clean = 0
          }
        } else {
          c.clean = missFrac === 0 ? c.clean + rawDt : 0
          if (c.clean > 3 && pipeline.scale < c.ceiling * 0.97) {
            pipeline.scale = Math.min(c.ceiling * 0.97, 1, pipeline.scale * 1.05)
            c.clean = 0
          }
        }
      }
    }
    if (pipeline.hold > 0) {
      pipeline.hold -= rawDt
      if (!flag('fixres')) pipeline.scale = Math.min(pipeline.scale, pipeline.holdScale)
    }
    if (!flag('fixres') && pipeline.scale > pipeline.userMax) pipeline.scale = pipeline.userMax
    const w = Math.max(1, Math.round(W * pipeline.scale)),
      h = Math.max(1, Math.round(H * pipeline.scale))
    rt.viewport.set(0, 0, w, h)
    rt.scissor.set(0, 0, w, h)
    rt.scissorTest = true
    const ctx = gl.getContext() as WebGL2RenderingContext
    gpuPoll()
    const tq = gpuBegin(ctx, 'scene')
    timed('scene', () => {
      gl.setRenderTarget(rt)
      gl.clear()
      gl.render(scene, camera)
    })
    gpuEnd(tq)
    devStats.calls = gl.info.render.calls
    devStats.triangles = gl.info.render.triangles
    devStats.points = gl.info.render.points
    devStats.lines = gl.info.render.lines
    // Bloom: bright pass to a quarter-size target, blurred across and down.
    const bw = Math.max(1, Math.ceil(W / 4)),
      bh = Math.max(1, Math.ceil(H / 4))
    if (!flag('nobloom')) {
      for (let i = 0; i < 2; i++) {
        const b = blit.bloom[i]
        if (!b || b.width !== bw || b.height !== bh) {
          b?.dispose()
          blit.bloom[i] = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, depthBuffer: false })
        }
      }
      const [b0, b1] = blit.bloom as THREE.WebGLRenderTarget[]
      const tbl = gpuBegin(ctx, 'bloom')
      const bu = blit.bright.mat.uniforms
      bu.uTex.value = rt.texture
      bu.uScale.value.set(w / W, h / H)
      bu.uTexel.value.set(1 / W, 1 / H)
      gl.setRenderTarget(b0)
      gl.render(blit.bright.scene, blit.cam)
      const lu = blit.blur.mat.uniforms
      // (twice each way at 60 Hz; on a fast screen once, a little wider)
      const passes = pipeline.hz > 75 ? 1 : 2
      for (let k = 0; k < passes; k++) {
        lu.uTex.value = b0.texture
        const sp = passes === 1 ? 1.45 : 1
        lu.uDir.value.set(sp / bw, 0)
        gl.setRenderTarget(b1)
        gl.render(blit.blur.scene, blit.cam)
        lu.uTex.value = b1.texture
        lu.uDir.value.set(0, sp / bh)
        gl.setRenderTarget(b0)
        gl.render(blit.blur.scene, blit.cam)
      }
      gpuEnd(tbl)
    }
    gl.setRenderTarget(null)
    const u = blit.mat.uniforms
    u.uBloom.value = blit.bloom[0]?.texture ?? null
    u.uBloomK.value = flag('nobloom') || !blit.bloom[0] ? 0 : 0.35 + mood.bloom
    u.uTex.value = rt.texture
    u.uScale.value.set(w / W, h / H)
    u.uTexel.value.set(1 / W, 1 / H)
    // Sharpen in proportion to how far below native we are; at (near) native, a light touch only — the
    // grade's micro-contrast, so every pebble and crater rim reads. (Off on integrated graphics: its five
    // reads of the full-size buffer cost ~2.5 ms there; on a dedicated GPU, a fraction of a millisecond.)
    u.uSharp.value = !sharpen || flag('nograde') ? 0 : pipeline.scale >= 0.95 ? 0.01 : THREE.MathUtils.clamp(0.3 + (1 - pipeline.scale) * 1.4, 0, 1)
    // The camera's character (6): the time for the grain, and the Sun's flare.
    u.uTime.value += rawDt
    u.uAspect.value = W / H
    const fl = flareAt(camera, rawDt)
    u.uSun.value.copy(fl.at)
    // (the comic edition: the lens's flare held back — a drawn world has no lens)
    u.uFlare.value = fl.strength * (1 - dayNight.k) * (flag('comic') ? 0.55 : 1)
    // night: the camera opened up for the earthlit ground (the Sun's flare and glare gone with it)
    stepDayNight(rawDt)
    u.uExposure.value = (1.2 + 1.15 * dayNight.k) * mood.exposure
    u.uMoodTint.value.set(mood.tint[0], mood.tint[1], mood.tint[2])
    u.uMoodSat.value = mood.sat
    u.uMoodPulse.value = mood.hit * mood.on
    // (the speed's radial blur: off, the owner's call 2026-12-01)
    u.uBlur.value = 0
    updateBars(rawDt)
    u.uBars.value = flag('nograde') ? 0 : Math.max(cinema.bars, mood.bars)
    u.uCave.value = flag('nograde') ? 0 : Math.min(1.6, cinema.cave * (1 - 0.75 * cinema.lab) + 0.55 * cinema.dread) // (the lit lab: the dark grade eased)
    u.uStreak.value = flag('nograde') || flag('nobloom') || GPU.mobile || pipeline.hz > 75 ? 0 : 0.09 // (fourteen reads of every pixel: not on a phone, nor on a fast screen)
    // The comic edition: ink and banded tones on the surface (from orbit the moon stays as it is, the ink coming
    // in over the last of the dive); the plates slip with the rocket's boost.
    const surf = useReveal.getState().started ? 1 : THREE.MathUtils.smoothstep(orbit.k, 0.82, 1)
    // (the world is photographic since 2026-12-01, the owner's call: the comic ink and grade only on ?x=comic)
    const comic = flag('comic') ? 1 : 0
    u.uDepth.value = rt.depthTexture
    const pc = camera as THREE.PerspectiveCamera
    u.uNear.value = pc.near
    u.uFar.value = pc.far
    u.uInk.value = comic * surf * (flag('noink') ? 0 : 1)
    // (the banded tones and halftone over the whole frame read as a photo filter: off; ?x=toon brings them back)
    u.uToon.value = comic * surf * (flag('toon') ? 0.8 : 0)
    u.uInkPx.value = Math.max(1.8, (H / 1080) * 2.8 * pipeline.scale)
    u.uDotPx.value = Math.max(3.5, (H / 1080) * 5.5)
    comicFx.misreg += ((fly.boost && fly.throttle > 0.4 && useFlight.getState().on ? 1 : 0) - comicFx.misreg) * (1 - Math.exp(-rawDt * 6))
    // (no slipping plates for those who've asked their system for less motion)
    u.uMisreg.value = REDUCED_MOTION ? 0 : comic * comicFx.misreg
    u.uTrip.value = story.trip
    u.uFlash.value = story.flash
    const tb = gpuBegin(ctx, 'blit')
    gl.render(blit.scene, blit.cam)
    gpuEnd(tb)
    devStats.renderCpuMs = performance.now() - cpu0
    const win = window as unknown as { __resScale?: number }
    win.__resScale = pipeline.scale
  }, 1)

  return null
}

/** Quality fallbacks, in order: MSAA off, then shadow detail halved (in place). */
function fallback(scene: THREE.Scene) {
  pipeline.tier++
  if (pipeline.msaa > 0) {
    pipeline.msaa = 0
    return
  }
  scene.traverse((o) => {
    const l = o as THREE.DirectionalLight
    if (!l.isDirectionalLight || !l.castShadow || l.shadow.mapSize.x <= 1024) return
    l.shadow.mapSize.multiplyScalar(0.5)
    l.shadow.map?.dispose()
    l.shadow.map = null
  })
}

/**
 * Where the Sun is on screen and how strong its flare is: full while it's in view and in the clear, fading
 * in and out (0.3 s) as it comes into view or goes behind the ground. Hidden behind the ground is checked
 * along the line of sight toward it: a few points out to 150 m, each compared with the ground under it.
 */
const fl = { at: new THREE.Vector2(-1, -1), strength: 0, shown: 0, check: 0, clear: true }
const fv = { p: new THREE.Vector3(), q: new THREE.Vector3(), f: new THREE.Vector3() }
function flareAt(camera: THREE.Camera, dt: number) {
  fv.p.copy(camera.position).addScaledVector(skyFrame.sun, 1000).project(camera)
  const inView = camera.getWorldDirection(fv.f).dot(skyFrame.sun) > 0 && Math.abs(fv.p.x) < 1.15 && Math.abs(fv.p.y) < 1.15
  fl.at.set(fv.p.x * 0.5 + 0.5, fv.p.y * 0.5 + 0.5)
  if (inView && (fl.check -= dt) <= 0) {
    fl.check = 0.1
    fl.clear = true
    for (let d = 3; d <= 150; d *= 1.35) {
      fv.q.copy(camera.position).addScaledVector(skyFrame.sun, d)
      if (altitude(fv.q, 2) < 0) {
        fl.clear = false
        break
      }
    }
  }
  const want = inView && fl.clear ? 1 : 0
  fl.shown += (want - fl.shown) * (1 - Math.exp(-dt / 0.3))
  // Weaker as the Sun nears the frame's edge (a real flare fades as the source leaves the lens's centre).
  const edge = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(fv.p.x), Math.abs(fv.p.y)), 0.75, 1.15)
  fl.strength = fl.shown * edge
  return fl
}

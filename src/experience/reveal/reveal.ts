import * as THREE from 'three'

/**
 * The opening: once loaded, the world is reconstructed holographically around the rover (in the spirit of
 * the Animus in Assassin's Creed). The rover is scanned into being from the ground up — a wireframe at
 * the scan line, solid below it — then the ground is rebuilt outward to the horizon: a glowing front,
 * the newest ground only a holographic grid with contour lines, finished terrain behind it. The sky
 * comes up last, then the shadows.
 *
 * Every material taking part reads the shared uniforms below (in their own shaders, through REVEAL_GLSL);
 * RevealDirector.tsx drives them along the timeline. When the reveal is over, `uRevealOn` is 0 and the
 * shaders skip all of it.
 */

export const REVEAL_DURATION = 9 // s (the first 0.7 s under the loader as it fades)

export const revealUniforms = {
  uRevealOn: { value: 1 }, // 1 while the reveal runs (or before it starts)
  uRevealOrigin: { value: new THREE.Vector3() }, // where the world is rebuilt from (the rover)
  uRevealE: { value: new THREE.Vector3(1, 0, 0) }, // its local frame (east, up, south): the grid's axes
  uRevealU: { value: new THREE.Vector3(0, 1, 0) },
  uRevealS: { value: new THREE.Vector3(0, 0, 1) },
  uRevealR: { value: 0 }, // radius (m) the ground has been rebuilt to
  uRevealRoverH: { value: 0 }, // height (m) the rover has been scanned up to
  uRevealTint: { value: 1 }, // holographic tint still on what's built (1 → 0 as it settles)
  uRevealSky: { value: 0 }, // sky brightness (0 → 1)
  uRevealShadow: { value: 0 }, // shadow strength (0 → 1), set on the sun light
}

/** The camera's part, read by CameraRig: whether the opening is running and how far its move has got. */
export const revealProgress = { active: false, camera: 1 }

/** The state of the reveal `t` seconds in. Every phase eases in and out (smootherstep) and overlaps
 * the next, so the whole opening is one continuous movement. */
export function revealAt(t: number) {
  const ease = (a: number, b: number) => {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
    return x * x * x * (x * (x * 6 - 15) + 10)
  }
  // Rover: scanned from the ground up over 0.8–3.6 s (it is ~2 m tall).
  const roverH = -0.1 + 2.3 * ease(0.8, 3.6)
  // Ground: a small disc under the rover first, then the front sweeps out over the whole moon (its far
  // side is ~950 m off), exponentially, so near and far are rebuilt at the same visual pace.
  const lead = 8 * ease(0.6, 2.6)
  const k = ease(2.2, 6.6)
  const R = Math.max(lead, 8 * Math.pow(1000 / 8, k))
  return {
    roverH,
    R,
    sky: ease(4.8, 7.4),
    shadow: ease(6.0, 7.8),
    tint: 1 - ease(5.8, 8.6),
    camera: ease(0, REVEAL_DURATION), // the camera's move into the opening shot
    done: t >= REVEAL_DURATION,
  }
}

/**
 * Shared GLSL. `revealGrid` draws construction lines: a square grid (spacing `s`) and height contours,
 * a pixel or two wide whatever the distance (`fw`: the pixel's footprint).
 */
export const REVEAL_GLSL = /* glsl */ `
uniform float uRevealOn, uRevealR, uRevealRoverH, uRevealTint;
uniform vec3 uRevealOrigin, uRevealE, uRevealU, uRevealS;
const vec3 REVEAL_HOLO = vec3(0.32, 0.82, 1.0);
// Grid lines in the origin's local frame: squares along the ground (east, south), contours up the
// local vertical.
float revealGridLocal(vec3 p, float s, float fw) {
  vec2 g = abs(fract(p.xz / s + 0.5) - 0.5) * s;
  float c = abs(fract(p.y / (s * 0.5) + 0.5) - 0.5) * s * 0.5;
  float w2 = max(fw * 1.3, s * 0.015);
  return 1.0 - smoothstep(0.0, w2, min(min(g.x, g.y), c));
}
float revealGrid(vec3 w, float s, float fw) {
  vec3 d = w - uRevealOrigin;
  return revealGridLocal(vec3(dot(d, uRevealE), dot(d, uRevealU), dot(d, uRevealS)), s, fw);
}
float revealDither() { return fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); }
// The ground and rocks: hidden past the front, only grid lines just inside it, then solid with a fading
// holographic tint. Applied to the final colour.
vec4 revealGround(vec4 col, vec3 w, float fw) {
  if (uRevealOn < 0.5) return col;
  float d = distance(w, uRevealOrigin);
  if (d > uRevealR) discard;
  float edge = uRevealR - d; // 0 at the front
  float band = 2.0 + uRevealR * 0.18;
  float holo = 1.0 - smoothstep(0.0, band, edge); // 1 at the front, 0 once built
  float g = revealGrid(w, max(0.5, d * 0.035), fw);
  // The newest ground: only its grid, the solid surface filling in behind it (a soft, dithered edge
  // instead of a hard one, so the front flows).
  float fill = smoothstep(0.45, 0.75, holo);
  if (g < 0.4 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) < fill) discard;
  vec3 c = col.rgb * (1.0 - 0.8 * smoothstep(0.25, 0.65, holo));
  c += REVEAL_HOLO * (g * holo * 0.9 + exp(-edge / max(0.5, d * 0.015)) * 0.7);
  c = mix(c, c * vec3(0.75, 0.95, 1.1) + REVEAL_HOLO * g * 0.12, uRevealTint * 0.6);
  return vec4(c, col.a);
}
`

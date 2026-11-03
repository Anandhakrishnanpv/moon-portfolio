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

export const REVEAL_DURATION = 7.4 // s (the first 0.7 s under the loader as it fades)

export const revealUniforms = {
  uRevealOn: { value: 1 }, // 1 while the reveal runs (or before it starts)
  uRevealOrigin: { value: new THREE.Vector3() }, // where the world is rebuilt from (the rover)
  uRevealR: { value: 0 }, // radius (m) the ground has been rebuilt to
  uRevealRoverH: { value: 0 }, // height (m) the rover has been scanned up to
  uRevealTint: { value: 1 }, // holographic tint still on what's built (1 → 0 as it settles)
  uRevealSky: { value: 0 }, // sky brightness (0 → 1)
  uRevealShadow: { value: 0 }, // shadow strength (0 → 1), set on the sun light
}

/** The camera's part, read by CameraRig: whether the opening is running and how far its move has got. */
export const revealProgress = { active: false, camera: 1 }

/** The state of the reveal `t` seconds in. */
export function revealAt(t: number) {
  const ease = (a: number, b: number) => {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)
  }
  // Rover: scanned from the ground up over 0.8–3.0 s (it is ~1.5 m tall).
  const roverH = -0.1 + 1.8 * ease(0.8, 3.0)
  // Ground: a small disc under the rover first, then the front races out to the horizon (~20 km),
  // exponentially, so near and far are rebuilt at the same visual pace.
  const lead = 7 * ease(0.6, 2.2)
  const k = Math.min(1, Math.max(0, (t - 2.2) / 3.6))
  const R = k <= 0 ? lead : 7 * Math.pow(20000 / 7, k * k * (3 - 2 * k))
  return {
    roverH,
    R,
    sky: ease(4.6, 6.4),
    shadow: ease(5.6, 6.8),
    tint: 1 - ease(5.4, 7.2),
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
uniform vec3 uRevealOrigin;
const vec3 REVEAL_HOLO = vec3(0.32, 0.82, 1.0);
float revealGrid(vec3 p, float s, float fw) {
  vec2 g = abs(fract(p.xz / s + 0.5) - 0.5) * s;
  float c = abs(fract(p.y / (s * 0.5) + 0.5) - 0.5) * s * 0.5;
  float w = max(fw * 1.3, s * 0.015);
  return 1.0 - smoothstep(0.0, w, min(min(g.x, g.y), c));
}
// The ground and rocks: hidden past the front, only grid lines just inside it, then solid with a fading
// holographic tint. Applied to the final colour.
vec4 revealGround(vec4 col, vec3 w, float fw) {
  if (uRevealOn < 0.5) return col;
  float d = distance(w.xz, uRevealOrigin.xz);
  if (d > uRevealR) discard;
  float edge = uRevealR - d; // 0 at the front
  float band = 1.5 + uRevealR * 0.14;
  float holo = 1.0 - smoothstep(0.0, band, edge); // 1 at the front, 0 once built
  float g = revealGrid(w, max(0.5, d * 0.035), fw);
  if (holo > 0.55 && g < 0.4) discard; // the newest ground: only its grid
  vec3 c = col.rgb * (1.0 - 0.85 * smoothstep(0.25, 0.6, holo));
  c += REVEAL_HOLO * (g * holo * 0.9 + exp(-edge / max(0.4, d * 0.012)) * 0.8);
  c = mix(c, c * vec3(0.75, 0.95, 1.1) + REVEAL_HOLO * g * 0.12, uRevealTint * 0.6);
  return vec4(c, col.a);
}
`

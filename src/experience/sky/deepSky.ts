import * as THREE from 'three'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'

/**
 * The deep sky behind the stars, baked once into a cube map: the Milky Way and its dust, and a few
 * nebulae of our own. Rendered at start-up by a procedural shader (domain-warped fractal noise read
 * from the noise texture; each layer computed only where it shows), one cube face a frame, then drawn
 * every frame as a single texture read per sky pixel (SkyDome in Sky.tsx).
 *
 * In the sky's own frame (the frame the sky group is in: world/constants SKY), so the galactic plane is
 * where it really is — from here it runs along and below the horizon. The nebulae are invented (our own
 * sky's character, not a catalogue) and set where they're seen, up the sky clear of the Sun and Earth: a
 * crimson hydrogen cloud with a teal heart, a blue reflection nebula with dark globules, a ring of filaments
 * (an old supernova's shell) near the zenith, a rose-and-gold emission nebula carved by dark pillars, a
 * planetary nebula's ring, a dark nebula against a violet glow; galaxies — a great tilted spiral, an edge-on
 * streak, a small smudge, and a scatter of far ones; five violet clouds at different depths (violetCloud); a faint veil of gas spans the whole sky, and a second,
 * finer layer of dust breaks everything up at two scales (depth).
 *
 * Stored as 8-bit colour, square-rooted (the content is dim and smooth: 8 bits after the root shows no
 * banding with the dithering in SkyDome), at 1024² a face on dedicated GPUs (≈0.09° a texel: the sky's
 * structure is all far coarser than that; the stars stay points) and 512² on integrated ones.
 */

/** Brightness the cube's stored 0…1 stands for (SkyDome squares it and multiplies by this). */
export const DEEP_SKY_SCALE = 0.085 // (a long exposure's sky over the sunlit ground: rich, still below the regolith)

const BAKE_FS = /* glsl */ `
uniform vec3 uPole, uCentre, uN1, uN2, uN3, uG1, uM1, uM2, uM3, uM4, uM5;
// The violet clouds: centres, and (angular radius, detail, brightness, nearness 0 far … 1 near).
uniform vec3 uV[VIOLETS]; uniform vec4 uVp[VIOLETS];
// (the loops' counts read through a uniform, uZero = 0: with fixed counts Direct3D's compiler unrolled every
// fbm, ~60 of them, into a program that took 5–12 s to compile, the page frozen meanwhile)
uniform int uZero;
varying vec3 vD;
${TNOISE_GLSL}
float fbm(vec3 p, int oct) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < oct + uZero; i++) {
    s += a * tnoise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s;
}
// Ridged (filaments), 0…1.
float ridged(vec3 p, int oct) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < oct + uZero; i++) {
    s += a * pow(1.0 - abs(tnoise3(p) * 2.0 - 1.0), 3.0);
    p = p * 2.1 + vec3(4.3, 1.1, 7.7);
    a *= 0.5;
  }
  return s;
}
// A nebula's falloff around direction c (angular radius r), stretched by the warp.
float blob(vec3 d, vec3 c, float r) {
  float a = acos(clamp(dot(d, c), -1.0, 1.0));
  return exp(-pow(a / r, 2.0));
}
vec3 dirFrom(vec3 c, vec3 e, float x, float y) { vec3 n = cross(c, e); return normalize(c + e * x + n * y); }
// A violet cloud, as a long exposure shows one: wisps of violet and purple gas, thin blue at its frayed edges,
// a teal glow in its densest pockets, cut by dark lanes of dust. Near ones are finer, brighter and more torn
// by dust; far ones broad, faint, bluer and smooth (the depth). Returns the light; dims what's behind it.
vec3 violetCloud(vec3 d, vec3 c, vec4 p, inout float behind) {
  vec3 e1 = normalize(cross(c, abs(c.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 e2 = cross(c, e1);
  vec2 uv = vec2(dot(d - c, e1), dot(d - c, e2)) / p.x;
  float seed = dot(c, vec3(17.1, 31.7, 7.3));
  vec3 q = d * p.y + seed;
  vec3 w = vec3(fbm(q * 0.7, 4), fbm(q * 0.7 + 5.2, 4), fbm(q * 0.7 + 9.7, 4));
  // An irregular, elongated outline (the warp frays it), turned its own way.
  float a = seed * 1.7;
  uv = mat2(cos(a), -sin(a), sin(a), cos(a)) * uv;
  float env = exp(-pow(max(0.0, length(uv * vec2(0.8, 1.5)) + (w.x - 0.5) * 1.3), 2.0) * 1.3);
  if (env < 0.01) return vec3(0.0);
  float body = fbm(q + w * 1.9, 6);
  float wisp = ridged(q * 1.7 + w * 2.4, 5);
  float dens = env * smoothstep(0.32, 0.85, body);
  float fil = env * smoothstep(0.42, 0.8, wisp) * (0.4 + 0.6 * p.w);
  vec3 violet = vec3(0.52, 0.27, 1.0), purple = vec3(0.86, 0.3, 0.92), blue = vec3(0.24, 0.42, 1.0), teal = vec3(0.18, 0.95, 0.85);
  vec3 gas = mix(violet, purple, smoothstep(0.4, 0.7, w.y));
  gas = mix(blue, gas, smoothstep(0.05, 0.45, dens) * (0.45 + 0.55 * p.w)); // (thin parts, and far clouds, bluer)
  vec3 col = gas * (dens * 0.9 + fil * 0.55);
  col += teal * pow(env, 3.0) * smoothstep(0.55, 0.85, body) * 0.75;
  col += vec3(0.9, 0.85, 1.0) * pow(env, 6.0) * smoothstep(0.7, 0.95, body) * 0.25 * p.w; // (a hot core)
  float dust = smoothstep(0.55, 0.75, fbm(q * 2.3 + w * 1.2 + 3.0, 5)) * env * (0.15 + 0.45 * p.w);
  behind *= 1.0 - 0.7 * dust;
  return col * (1.0 - 0.8 * dust) * p.z * 1.7;
}

void main() {
  vec3 d = normalize(vD);
  // Galactic coordinates: latitude b, longitude l (0 at the centre).
  vec3 cx = normalize(uCentre - uPole * dot(uCentre, uPole));
  vec3 cy = cross(uPole, cx);
  float b = asin(clamp(dot(d, uPole), -1.0, 1.0));
  float l = atan(dot(d, cy), dot(d, cx));
  float core = exp(-pow(l / 0.55, 2.0)) * exp(-pow(b / 0.2, 2.0));
  float bulge = exp(-pow(l / 0.9, 2.0));

  // ── The Milky Way: a band of unresolved stars, thicker and warmer towards the centre, clumped into star
  // clouds, cut by dark lanes of dust (the rift runs along the plane, wandering). Only near the plane.
  vec3 col = vec3(0.0);
  float width = 0.11 + 0.11 * bulge;
  float band = exp(-pow(b / width, 2.0));
  if (abs(b) < width * 6.0) {
    vec3 w = d * 3.0 + vec3(fbm(d * 4.0, 4), fbm(d * 4.0 + 11.0, 4), fbm(d * 4.0 + 23.0, 4)) * 0.8;
    float halo = exp(-pow(b / (width * 2.6), 2.0)) * 0.35;
    float clouds = pow(fbm(w * 2.2, 7), 1.6) * 2.2;
    float grain = fbm(d * 160.0, 3); // the unresolved star field's mottling
    float star = (band * (0.45 + clouds) + halo) * (0.75 + 0.5 * grain) * (1.0 + 2.5 * core);
    float laneN = fbm(w * 3.1 + 5.0, 6);
    float lanePath = exp(-pow((b - 0.03 * sin(l * 3.0) - 0.04 * (laneN - 0.5)) / (0.035 + 0.03 * bulge), 2.0));
    float dust = smoothstep(0.38, 0.7, laneN) * lanePath + smoothstep(0.55, 0.8, fbm(w * 5.0 + 2.0, 6)) * band * 0.6;
    star *= 1.0 - 0.85 * clamp(dust, 0.0, 1.0);
    // As a long exposure shows it: the star clouds a deep cobalt, their dense hearts burning cyan-blue,
    // the centre a softer rose-white; between them, dark lanes of dust.
    vec3 cobalt = vec3(0.18, 0.4, 1.0), cyan = vec3(0.45, 0.9, 1.0), heart = vec3(1.0, 0.8, 0.88);
    vec3 sc = mix(cobalt, cyan, smoothstep(0.35, 1.3, clouds));
    col = mix(sc, heart, clamp(core * 1.4 + bulge * 0.15, 0.0, 0.85)) * star * 0.95;
    // Interwoven with the stars: clouds of glowing gas, dusty magenta-pink and violet, broken by the dust.
    float gas = smoothstep(0.38, 0.78, fbm(w * 1.4 + 31.0, 5));
    vec3 gcol = mix(vec3(1.0, 0.24, 0.58), vec3(0.58, 0.24, 1.0), smoothstep(0.35, 0.7, fbm(w * 0.9 + 47.0, 4)));
    col += gcol * (band + halo * 1.5) * gas * 1.0 * (1.0 - 0.6 * clamp(dust, 0.0, 1.0));
    // Dust lit at its edges, faintly (cold, not brown).
    col += vec3(0.16, 0.14, 0.24) * dust * band * 0.08;
  }
  vec3 neb = vec3(0.0);

  // ── Nebula 1: a crimson hydrogen cloud in the plane, its heart teal (oxygen), torn by dark pillars.
  vec3 c1 = uN1;
  if (dot(d, c1) > cos(0.6)) {
  vec3 q1 = d * 9.0 + vec3(fbm(d * 7.0 + 3.0, 5), fbm(d * 7.0 + 8.0, 5), fbm(d * 7.0 + 13.0, 5)) * 1.6;
  float n1 = blob(d, c1, 0.24) * smoothstep(0.25, 0.85, fbm(q1, 7));
  float h1 = blob(d, c1, 0.09) * smoothstep(0.35, 0.8, fbm(q1 * 1.7 + 4.0, 6));
  float p1 = smoothstep(0.55, 0.75, fbm(q1 * 2.4 + 9.0, 6)) * blob(d, c1, 0.18);
  neb += (vec3(1.0, 0.22, 0.3) * n1 * 1.5 + vec3(0.25, 0.95, 0.85) * h1 * 1.1 + vec3(1.0, 0.55, 0.45) * pow(n1, 3.0) * 0.8) * (1.0 - 0.8 * p1);
  }

  // ── Nebula 2: a blue reflection nebula round a few hot stars, dark globules in front of it.
  vec3 c2 = uN2;
  if (dot(d, c2) > cos(0.45)) {
  vec3 q2 = d * 12.0 + vec3(fbm(d * 9.0 + 1.0, 5), fbm(d * 9.0 + 6.0, 5), fbm(d * 9.0 + 17.0, 5)) * 1.3;
  float n2 = blob(d, c2, 0.17) * smoothstep(0.2, 0.9, fbm(q2, 7));
  float g2 = smoothstep(0.6, 0.72, fbm(q2 * 1.9 + 2.0, 5)) * blob(d, c2, 0.19);
  neb += vec3(0.35, 0.55, 1.0) * n2 * 1.4 * (1.0 - 0.9 * g2) + vec3(0.8, 0.9, 1.0) * pow(blob(d, c2, 0.025), 2.0) * 0.8;
  }

  // ── Nebula 3: a faint shell of filaments, high off the plane: an old supernova's remnant.
  vec3 c3 = uN3;
  float a3 = acos(clamp(dot(d, c3), -1.0, 1.0));
  if (a3 < 0.42) {
  vec3 q3 = d * 18.0 + vec3(fbm(d * 11.0, 4), fbm(d * 11.0 + 5.0, 4), fbm(d * 11.0 + 9.0, 4)) * 0.9;
  float shell = exp(-pow((a3 - 0.2) / 0.07, 2.0));
  float fil = ridged(q3, 6);
  neb += (vec3(0.95, 0.35, 0.55) * smoothstep(0.35, 0.75, fil) + vec3(0.3, 0.8, 0.9) * smoothstep(0.5, 0.85, ridged(q3 * 1.3 + 3.0, 5)) * 0.6) * shell * 0.9;
  }

  // ── A far galaxy: a small tilted smudge.
  vec3 g1 = uG1;
  float ga = acos(clamp(dot(d, g1), -1.0, 1.0));
  vec3 gx = normalize(cross(g1, uPole));
  float gy = dot(d - g1, gx), gz = dot(d - g1, cross(g1, gx));
  neb += vec3(1.0, 0.9, 0.78) * exp(-(gy * gy / 0.00018 + gz * gz / 0.000025)) * 1.6 * step(ga, 0.2);

  // ── A faint veil of gas and dust over the whole sky (galactic cirrus): colour drifting from violet to
  // rose to teal, so no patch of the sky is quite empty.
  vec3 qv = d * 2.2 + vec3(fbm(d * 3.0 + 40.0, 3), fbm(d * 3.0 + 50.0, 3), fbm(d * 3.0 + 60.0, 3)) * 1.2;
  float veil = smoothstep(0.42, 0.9, fbm(qv, 6));
  vec3 vcol = mix(vec3(0.4, 0.28, 0.9), vec3(0.85, 0.25, 0.6), fbm(d * 1.5 + 70.0, 3));
  vcol = mix(vcol, vec3(0.2, 0.45, 1.0), smoothstep(0.55, 0.75, fbm(d * 2.0 + 80.0, 3)));
  neb += vcol * veil * 0.18;

  // ── Nebula 4: an emission nebula in rose and gold, carved by tall dark pillars of dust lit at their tips.
  vec3 m1 = uM1;
  if (dot(d, m1) > cos(0.5)) {
    vec3 q = d * 10.0 + vec3(fbm(d * 8.0 + 101.0, 5), fbm(d * 8.0 + 107.0, 5), fbm(d * 8.0 + 113.0, 5)) * 1.5;
    float glow = blob(d, m1, 0.2) * smoothstep(0.2, 0.85, fbm(q, 7));
    // Pillars: ridged noise stretched along the nebula's up (toward the pole), dark against the glow.
    vec3 ax = normalize(uPole - m1 * dot(uPole, m1));
    float along = dot(d - m1, ax), across = dot(d - m1, cross(m1, ax));
    float pil = smoothstep(0.55, 0.8, ridged(vec3(across * 60.0, along * 14.0, 3.0) + q * 0.3, 5)) * smoothstep(0.08, -0.04, along) * blob(d, m1, 0.14);
    float rim = smoothstep(0.5, 0.62, ridged(vec3(across * 60.0, along * 14.0 + 0.4, 3.0) + q * 0.3, 5)) * (1.0 - pil);
    neb += (vec3(1.0, 0.35, 0.42) * glow * 1.3 + vec3(1.0, 0.72, 0.38) * pow(glow, 2.5) * 0.9) * (1.0 - 0.92 * pil) + vec3(1.0, 0.8, 0.55) * rim * blob(d, m1, 0.12) * 0.35;
  }

  // ── A great spiral galaxy, tilted, its arms of blue star clouds and pink knots, a warm core, dust lanes.
  vec3 m2 = uM2;
  float a2 = acos(clamp(dot(d, m2), -1.0, 1.0));
  if (a2 < 0.22) {
    vec3 gx2 = normalize(cross(m2, uPole));
    vec3 gy2 = cross(m2, gx2);
    float u = dot(d - m2, gx2), v = dot(d - m2, gy2) / 0.42; // (tilted: squashed across)
    float r = length(vec2(u, v)) / 0.14;
    float th = atan(v, u);
    float arm = pow(0.5 + 0.5 * cos(2.0 * th - 7.5 * log(r + 0.05)), 3.0);
    float disc = exp(-r * 3.2);
    float clumps = smoothstep(0.35, 0.8, fbm(vec3(u, v, 0.0) * 120.0 + 7.0, 5));
    float lane = smoothstep(0.55, 0.75, fbm(vec3(u, v, 0.0) * 90.0 + 3.0, 5)) * pow(0.5 + 0.5 * cos(2.0 * th - 7.5 * log(r + 0.05) + 1.1), 6.0);
    float core = exp(-pow(r / 0.12, 2.0));
    vec3 g = vec3(1.0, 0.86, 0.66) * core * 2.4 + vec3(0.75, 0.82, 1.0) * disc * (0.35 + 1.4 * arm * (0.5 + clumps)) + vec3(1.0, 0.45, 0.6) * disc * arm * clumps * 0.6;
    neb += g * (1.0 - 0.75 * lane * disc) * smoothstep(0.22, 0.16, a2);
  }

  // ── A planetary nebula: a small glowing ring, teal inside, red at its rim, with a faint outer halo.
  vec3 m3 = uM3;
  float a3b = acos(clamp(dot(d, m3), -1.0, 1.0));
  if (a3b < 0.09) {
    float ring = exp(-pow((a3b - 0.03) / 0.008, 2.0));
    float inner = exp(-pow(a3b / 0.025, 2.0));
    float tex = 0.7 + 0.6 * fbm(d * 400.0, 4);
    neb += (vec3(1.0, 0.3, 0.35) * ring * 1.6 + vec3(0.3, 0.95, 0.85) * inner * 0.9 + vec3(0.6, 0.4, 0.8) * exp(-pow(a3b / 0.06, 2.0)) * 0.15) * tex;
  }

  // ── A dark nebula: a cloud of dust blotting out a faint blue-violet glow behind it, its edge lit.
  vec3 m4 = uM4;
  if (dot(d, m4) > cos(0.4)) {
    vec3 q = d * 8.0 + vec3(fbm(d * 6.0 + 201.0, 4), fbm(d * 6.0 + 207.0, 4), fbm(d * 6.0 + 213.0, 4)) * 1.4;
    float back = blob(d, m4, 0.25) * (0.4 + 0.6 * fbm(q * 0.7, 5));
    float dark = smoothstep(0.45, 0.65, fbm(q * 1.3 + 5.0, 6)) * blob(d, m4, 0.16);
    float edge = smoothstep(0.38, 0.46, fbm(q * 1.3 + 5.0, 6)) * (1.0 - smoothstep(0.46, 0.55, fbm(q * 1.3 + 5.0, 6))) * blob(d, m4, 0.16);
    neb = neb * (1.0 - 0.9 * dark);
    col *= 1.0 - 0.9 * dark;
    neb += vec3(0.45, 0.4, 0.95) * back * 0.55 * (1.0 - dark) + vec3(1.0, 0.6, 0.45) * edge * 0.5;
  }

  // ── An edge-on galaxy: a thin bright streak with a dust lane down its middle.
  vec3 m5 = uM5;
  if (dot(d, m5) > cos(0.08)) {
    vec3 ex = normalize(cross(m5, uPole + vec3(0.3, 0.0, 0.0)));
    float u = dot(d - m5, ex), v = dot(d - m5, cross(m5, ex));
    float streak = exp(-pow(u / 0.05, 2.0)) * exp(-pow(v / 0.006, 2.0));
    float bulge5 = exp(-(u * u + v * v) / 0.00008);
    float lane5 = exp(-pow(v / 0.0015, 2.0)) * exp(-pow(u / 0.04, 2.0));
    neb += (vec3(0.9, 0.85, 0.8) * streak * 1.4 + vec3(1.0, 0.85, 0.65) * bulge5 * 1.2) * (1.0 - 0.8 * lane5);
  }

  // ── The violet clouds (several, at different depths): far ones first, near ones over them.
  for (int i = 0; i < VIOLETS + uZero; i++) {
    if (dot(d, uV[i]) < cos(uVp[i].x * 2.4)) continue;
    float behind = 1.0;
    vec3 v = violetCloud(d, uV[i], uVp[i], behind);
    neb = neb * behind + v;
    col *= behind;
  }

  // ── Depth: a second, finer layer of dust in front of everything, so the glow is broken up at two scales,
  // and a faint scatter of unresolved far galaxies (soft smudges) across the whole sky.
  vec3 qd = d * 6.0 + vec3(fbm(d * 5.0 + 300.0, 3), fbm(d * 5.0 + 310.0, 3), fbm(d * 5.0 + 320.0, 3)) * 0.9;
  float fine = smoothstep(0.55, 0.8, fbm(qd * 2.6, 6));
  col *= 1.0 - 0.35 * fine;
  neb *= 1.0 - 0.4 * fine;
  float far = smoothstep(0.86, 0.95, fbm(d * 70.0 + 400.0, 3));
  neb += vec3(0.9, 0.85, 0.8) * far * 0.12;

  col += neb;
  // A soft shoulder on the brightest cores, by their brightest channel (hue kept: no clipping to white).
  float pk = max(col.r, max(col.g, col.b));
  if (pk > 0.6) col *= (0.6 + 0.4 * (1.0 - exp(-(pk - 0.6) / 0.4))) / pk;
  // Stored square-rooted (more steps for the faint end), at 1/scale.
  gl_FragColor = vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0);
}`

/** Renders the deep sky into a cube map with the GPU (once). `pole` and `centre`: galactic, sky frame. */
export interface DeepSkyPlaces {
  pole: THREE.Vector3 // galactic north pole
  centre: THREE.Vector3 // galactic centre
  nebulae: [THREE.Vector3, THREE.Vector3, THREE.Vector3] // the crimson cloud, the blue nebula, the shell
  galaxy: THREE.Vector3
  /** The rest: an emission nebula with pillars, a great spiral, a planetary nebula, a dark nebula, an edge-on galaxy. */
  more: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
  /** Violet clouds, far ones first: centre, angular radius (rad), detail, brightness, nearness (0 far … 1 near). */
  violets: { dir: THREE.Vector3; r: number; detail: number; bright: number; near: number }[]
}

/**
 * The deep sky's cube map, rendered by the GPU one face per call to `step()` (call once a frame until it
 * returns true). The whole bake in one go was a single long GPU job: seconds on integrated graphics, and
 * it froze the page for far longer when the GPU was shared. Directions in the sky frame.
 */
export function createDeepSky(gl: THREE.WebGLRenderer, at: DeepSkyPlaces, size: number) {
  const rt = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.UnsignedByteType,
    generateMipmaps: false, // (until the last face: then the whole cube's mipmaps, once)
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    colorSpace: THREE.NoColorSpace,
  })
  const scene = new THREE.Scene()
  const mat = new THREE.ShaderMaterial({
    defines: { VIOLETS: at.violets.length },
    uniforms: {
      uV: { value: at.violets.map((v) => v.dir.clone().normalize()) },
      uVp: { value: at.violets.map((v) => new THREE.Vector4(v.r, v.detail, v.bright, v.near)) },
      ...noiseUniforms,
      uZero: { value: 0 },
      uPole: { value: at.pole.clone().normalize() },
      uCentre: { value: at.centre.clone().normalize() },
      uN1: { value: at.nebulae[0].clone().normalize() },
      uN2: { value: at.nebulae[1].clone().normalize() },
      uN3: { value: at.nebulae[2].clone().normalize() },
      uG1: { value: at.galaxy.clone().normalize() },
      ...Object.fromEntries(at.more.map((v, i) => [`uM${i + 1}`, { value: v.clone().normalize() }])),
    },
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: BAKE_FS,
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
  const geo = new THREE.SphereGeometry(5, 64, 32)
  scene.add(new THREE.Mesh(geo, mat))
  const cube = new THREE.CubeCamera(0.1, 10, rt)
  cube.coordinateSystem = gl.coordinateSystem
  cube.updateCoordinateSystem()
  cube.updateMatrixWorld(true)
  const cams = cube.children as THREE.PerspectiveCamera[]
  let face = 0
  // (its program made in the background first: drawn straight away, the page waited ~1 s for it)
  let ready = false
  let asked = false
  return {
    rt,
    done: false,
    /** Renders the next face; true once all six are done (and the mipmaps made). */
    step() {
      if (face >= 6) return true
      if (!ready) {
        if (!asked) {
          asked = true
          // (with its target bound: drawn into a target the program is another variant)
          const prev = gl.getRenderTarget()
          gl.setRenderTarget(rt, 0)
          void gl.compileAsync(scene, cams[0]).then(() => (ready = true))
          gl.setRenderTarget(prev)
        }
        return false
      }
      const prev = gl.getRenderTarget(),
        prevFace = gl.getActiveCubeFace(),
        prevMip = gl.getActiveMipmapLevel()
      rt.texture.generateMipmaps = face === 5
      gl.setRenderTarget(rt, face)
      gl.clear()
      gl.render(scene, cams[face])
      gl.setRenderTarget(prev, prevFace, prevMip)
      face++
      if (face === 6) {
        geo.dispose()
        mat.dispose()
      }
      return face >= 6
    },
  }
}

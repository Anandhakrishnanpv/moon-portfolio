/**
 * "View the work" on a desktop (components/PortraitSite.tsx, wide): a flight out through the solar system, one body
 * per section — the Moon (home), Earth, Mars, Jupiter, Saturn, Uranus, Neptune, and home to the Moon again. Each is
 * drawn from real maps (the Moon: NASA's LROC colour and LOLA relief; the planets: Solar System Scope, CC BY 4.0,
 * from NASA data) as a lit sphere in one full-screen shader: two bodies at a time, the one leaving flying past the
 * camera as the next comes up out of the distance, the stars streaking between them.
 */

export type Body = {
  id: string
  name: string
  sub: string
  tex: string
  /** 0 the Moon (regolith, relief), 1 rocky with air (Earth, Mars), 2 a gas giant */
  kind: 0 | 1 | 2
  x: number
  y: number
  r: number
  /** the Sun, in view space */
  l: [number, number, number]
  atm: number
  atmCol: [number, number, number]
  clouds?: boolean
  ring?: boolean
  /** mean distance from the Sun, millions of km */
  au: number
  /** a place on it, turned to face you and marked */
  site?: { name: string; note: string; lat: number; lon: number }
  /** otherwise, the turn and tilt to show */
  face?: { lon: number; lat: number }
}

export const BODIES: Body[] = [
  { id: 'moon', name: 'The Moon', sub: 'Home station', tex: 'moon', kind: 0, x: 0.7, y: 0.47, r: 0.4, l: [0.78, 0.25, 0.57], atm: 0, atmCol: [1, 0.95, 0.85], au: 149.6, site: { name: 'Sea of Tranquility', note: 'Apollo 11 · 1969', lat: 0.67, lon: 23.47 } },
  { id: 'earth', name: 'Earth', sub: 'Mission profile', tex: 'earth', kind: 1, x: 0.69, y: 0.5, r: 0.38, l: [0.82, 0.22, 0.52], atm: 1, atmCol: [0.36, 0.6, 1], clouds: true, au: 149.6, site: { name: 'Kochi, India', note: 'Home · Amrita Vishwa Vidyapeetham', lat: 9.93, lon: 76.27 } },
  { id: 'mars', name: 'Mars', sub: 'Instrument payload', tex: 'mars', kind: 1, x: 0.7, y: 0.5, r: 0.34, l: [0.74, 0.3, 0.6], atm: 0.35, atmCol: [0.95, 0.6, 0.45], au: 227.9, site: { name: 'Jezero', note: 'Perseverance · 2021', lat: 18.38, lon: 77.58 } },
  { id: 'jupiter', name: 'Jupiter', sub: 'Field experiments', tex: 'jupiter', kind: 2, x: 0.72, y: 0.5, r: 0.37, l: [0.86, 0.18, 0.47], atm: 0.25, atmCol: [0.95, 0.85, 0.7], au: 778.5, face: { lon: 20, lat: 0 } },
  { id: 'saturn', name: 'Saturn', sub: 'Flight record', tex: 'saturn', kind: 2, x: 0.68, y: 0.5, r: 0.2, l: [0.62, 0.38, 0.69], atm: 0.2, atmCol: [0.95, 0.85, 0.65], ring: true, au: 1433.5, face: { lon: 0, lat: 0 } },
  { id: 'uranus', name: 'Uranus', sub: 'Training', tex: 'uranus', kind: 2, x: 0.7, y: 0.5, r: 0.3, l: [0.7, 0.3, 0.65], atm: 0.6, atmCol: [0.6, 0.9, 0.95], au: 2872.5, face: { lon: 0, lat: 0 } },
  { id: 'neptune', name: 'Neptune', sub: 'Credentials', tex: 'neptune', kind: 2, x: 0.7, y: 0.5, r: 0.32, l: [0.76, 0.28, 0.58], atm: 0.7, atmCol: [0.35, 0.55, 1], au: 4495.1, face: { lon: 40, lat: 5 } },
  { id: 'moon2', name: 'The Moon', sub: 'Open channel', tex: 'moon', kind: 0, x: 0.7, y: 0.5, r: 0.38, l: [0.7, 0.3, 0.65], atm: 0, atmCol: [1, 0.95, 0.85], au: 149.6, site: { name: 'Taurus–Littrow', note: 'Apollo 17 · 1972', lat: 20.19, lon: 30.77 } },
  { id: 'moon3', name: 'The Moon', sub: 'Home', tex: 'moon', kind: 0, x: 0.76, y: 0.5, r: 0.4, l: [0.86, 0.3, 0.3], atm: 0, atmCol: [1, 0.95, 0.85], au: 149.6, face: { lon: 10, lat: 5 } },
]

/** where each map is loaded (texture units: the Moon's relief on 1, Earth's clouds on 3, Saturn's ring on 7) */
export const TEX: Record<string, { unit: number; url: string }> = {
  moon: { unit: 0, url: 'textures/moon/moon-color.jpg' },
  moonNrm: { unit: 1, url: 'textures/moon/moon-normal-2k.jpg' },
  earth: { unit: 2, url: 'textures/planets/earth.jpg' },
  clouds: { unit: 3, url: 'textures/planets/earth-clouds.jpg' },
  mars: { unit: 4, url: 'textures/planets/mars.jpg' },
  jupiter: { unit: 5, url: 'textures/planets/jupiter.jpg' },
  saturn: { unit: 6, url: 'textures/planets/saturn.jpg' },
  ring: { unit: 7, url: 'textures/planets/saturn-ring.png' },
  uranus: { unit: 8, url: 'textures/planets/uranus.jpg' },
  neptune: { unit: 9, url: 'textures/planets/neptune.jpg' },
}

export const FS_JOURNEY = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uT; uniform float uJ; uniform float uWarp; uniform float uFade;
uniform vec4 uA; uniform vec4 uB;      // x, y, radius (of the height), visibility
uniform vec4 uAp; uniform vec4 uBp;    // turn (turns), tilt, kind, air
uniform vec3 uAc; uniform vec3 uBc;    // the air's colour
uniform vec3 uAf; uniform vec3 uBf;    // clouds, ring, map loaded
uniform vec3 uLa; uniform vec3 uLb;    // the Sun on each
uniform vec4 uC; uniform vec4 uCp; uniform vec3 uCc; uniform vec3 uCf; uniform vec3 uLc; uniform sampler2D uTc;
uniform sampler2D uTa; uniform sampler2D uTb; uniform sampler2D uNrm; uniform sampler2D uClouds; uniform sampler2D uRing;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
}

// a sphere's map: longitude from the turned, tilted direction (the seam taken where its derivative is smooth)
vec2 mapUv(vec3 B, float rot) {
  float u = atan(B.x, B.z) / 6.2831853 + 0.5 + rot;
  float u2 = fract(u + 0.5) - 0.5;
  float uu = fwidth(u) <= fwidth(u2) + 1e-6 ? u : u2;
  return vec2(uu, 1.0 - (asin(clamp(B.y, -1.0, 1.0)) / 3.1415927 + 0.5));
}

// one body: its colour (already lit, in linear light) over what is behind it
vec3 body(vec3 bg, vec2 uv, vec4 P, vec4 Q, vec3 air, vec3 F, vec3 L, sampler2D tex, float orb) {
  if (P.w < 0.002) return bg;
  float asp = uRes.x / uRes.y;
  vec2 mp = (uv - P.xy) * vec2(asp, 1.0);
  float R = P.z;
  float r = length(mp) / R;
  int kind = int(Q.z + 0.5);
  L = normalize(L);
  vec3 col = bg;
  float px = 1.0 / (R * uRes.y);
  // its orbit: a hairline through it, the arc of a wide, flat ellipse, hidden behind the disc
  if (orb > 0.0) {
    float E = R * 7.0;
    vec2 q2 = mp + vec2(E * 0.985, 0.0);
    float co = cos(-0.1), so = sin(-0.1);
    q2 = mat2(co, -so, so, co) * q2;
    vec2 er = vec2(E, E * 0.14);
    float kk = length(q2 / er);
    float dist = abs(kk - 1.0) * kk / max(length(q2 / (er * er)), 1e-5);
    float line = smoothstep(1.4 / uRes.y, 0.0, dist);
    col += vec3(0.055, 0.06, 0.08) * line * P.w * orb * smoothstep(1.0, 1.25, r);
  }
  // Saturn's rings: a tilted plane through the centre; behind the planet where it is hidden, in front where not,
  // in the planet's shadow where the Sun can't reach
  vec3 rn = normalize(vec3(-0.22, 0.93, 0.29));
  float rz = -(mp.x * rn.x + mp.y * rn.y) / rn.z;
  vec3 rp = vec3(mp, rz) / R;
  float rd = length(rp);
  vec4 ring = vec4(0.0);
  if (F.y > 0.5 && rd > 1.24 && rd < 2.27) {
    vec4 t = texture(uRing, vec2((rd - 1.24) / 1.03, 0.5));
    float tc = -dot(rp, L);
    float sh = (tc > 0.0 && length(rp + L * tc) < 1.0) ? 0.12 : 1.0;
    float lit = 0.35 + 0.65 * abs(dot(rn, L));
    ring = vec4(pow(t.rgb, vec3(2.2)) * 1.6 * lit * sh, t.a * 0.95);
  }
  float zs = r < 1.0 ? sqrt(1.0 - r * r) : -1.0;
  // the ring behind the planet
  if (ring.a > 0.0 && rp.z < zs) col = mix(col, ring.rgb, ring.a * P.w);
  // the air: a haze round the lit limb
  float limbLit = max(dot(normalize(mp + 1e-5), normalize(L.xy + 1e-5)), 0.0) * 0.7 + 0.3 * max(L.z, 0.0);
  if (r >= 1.0) col += air * Q.w * 0.35 * exp(-(r - 1.0) * 14.0) * limbLit * P.w;
  if (r < 1.0) {
    vec3 N = vec3(mp / R, zs);
    float cs = cos(Q.y), sn = sin(Q.y);
    vec3 B = vec3(N.x, cs * N.y - sn * N.z, sn * N.y + cs * N.z);
    vec2 tuv = mapUv(B, Q.x);
    vec3 a = F.z > 0.5 ? pow(texture(tex, tuv).rgb, vec3(2.2)) : air * 0.25;
    vec3 n = N;
    float d = dot(N, L);
    vec3 c;
    if (kind == 0) {
      // the Moon: its relief, and regolith's light (Lommel–Seeliger: the flat, bright full-moon disc)
      vec3 tn = texture(uNrm, tuv).xyz * 2.0 - 1.0;
      vec3 east = normalize(vec3(B.z, 0.0, -B.x) + vec3(1e-5, 0.0, 0.0));
      vec3 north = cross(B, east);
      vec3 nb = normalize(east * tn.x + north * tn.y + B * tn.z * 0.8);
      n = vec3(nb.x, cs * nb.y + sn * nb.z, -sn * nb.y + cs * nb.z);
      float mu0 = max(dot(n, L), 0.0), mu = max(n.z, 0.0);
      float ls = mix(mu0, 2.0 * mu0 / (mu0 + mu + 1e-3), 0.7) * smoothstep(-0.015, 0.06, d);
      c = a * ls * 1.9 + a * vec3(0.45, 0.58, 0.9) * 0.04 * (1.0 - smoothstep(-0.05, 0.1, d));
    } else if (kind == 1) {
      // rock with air: a soft terminator, clouds (Earth) drifting over the ground, the sea's glint, the night dark
      float dl = smoothstep(-0.08, 0.25, d) * max(d, 0.0) * 0.6 + smoothstep(-0.05, 0.6, d) * 0.4;
      c = a * dl * 1.6;
      if (F.x > 0.5) {
        float cl = texture(uClouds, tuv + vec2(uT * 0.0004, 0.0)).r;
        cl = smoothstep(0.12, 0.85, cl);
        float water = smoothstep(0.06, 0.0, a.r - a.b * 0.55) * (1.0 - cl);
        vec3 Rf = reflect(-L, N);
        c += vec3(1.0, 0.95, 0.85) * pow(max(Rf.z, 0.0), 60.0) * water * 0.6 * step(0.0, d);
        c = mix(c, vec3(0.95) * dl * 1.4, cl * 0.92);
      }
      // the air seen edge-on over the day side
      c += air * Q.w * pow(1.0 - N.z, 2.6) * smoothstep(-0.1, 0.4, d) * 0.45;
    } else {
      // a gas giant: banded light, darker toward the limb
      float dl = smoothstep(-0.06, 0.3, d) * (0.35 + 0.65 * max(d, 0.0));
      c = a * dl * 1.55 * (0.72 + 0.28 * N.z);
      c += air * Q.w * pow(1.0 - N.z, 3.0) * smoothstep(-0.1, 0.4, d) * 0.3;
    }
    c = c / (1.0 + c * 0.3);
    float edge = clamp((1.0 - r) / (px * 1.5), 0.0, 1.0);
    col = mix(col, c, edge * P.w);
  }
  // the ring in front
  if (ring.a > 0.0 && rp.z >= zs) col = mix(col, ring.rgb, ring.a * P.w);
  return col;
}

void main() {
  vec2 sp = vUv * uRes;
  // the stars: three layers, the nearer drifting faster along the journey; drawn out into streaks in flight
  vec3 c = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float sc = 1.4 + fk * 0.9;
    float speed = 0.25 + fk * 0.55;
    vec2 p = sp + vec2(uJ * uRes.x * speed, 0.0);
    float stretch = 1.0 + uWarp * (2.0 + fk * 10.0);
    vec2 cell = floor(vec2(p.x / (sc * stretch), p.y / sc));
    float s = step(0.9982 - fk * 0.0004, h(cell + fk * 19.0));
    float tw = 0.65 + 0.35 * sin(uT * (1.1 + fk) + h(cell) * 40.0);
    c += vec3(0.82, 0.88, 1.0) * s * tw * (0.22 + fk * 0.3) / (1.0 + uWarp * fk * 0.5);
  }
  // the Milky Way: a band across the sky, dust and lanes, drifting a little along the journey
  vec2 mw = vUv - 0.5;
  float bv = dot(mw, normalize(vec2(0.42, 1.0))) + 0.12 - (uJ - 0.5) * 0.3;
  float band = exp(-bv * bv * 26.0);
  float dust = n(vUv * vec2(9.0, 5.0) + 3.0) * 0.55 + n(vUv * 24.0 + 7.0) * 0.3 + n(vUv * 60.0) * 0.15;
  float lane = smoothstep(0.02, 0.0, abs(bv + 0.02 + (n(vUv * 6.0) - 0.5) * 0.05));
  c += vec3(0.6, 0.58, 0.66) * band * smoothstep(0.3, 0.95, dust) * 0.07 * (1.0 - lane * 0.8);
  c += vec3(0.42, 0.45, 0.55) * band * 0.012;
  {
    vec2 cell = floor(sp / 1.2);
    c += vec3(0.85, 0.88, 1.0) * step(0.997, h(cell + 91.0)) * band * smoothstep(0.35, 0.8, dust) * 0.5;
  }
  c = pow(c, vec3(2.2));
  // the bodies, far to near
  c = body(c, vUv, uC, uCp, uCc, uCf, uLc, uTc, 0.0);
  c = body(c, vUv, uB, uBp, uBc, uBf, uLb, uTb, 0.0);
  c = body(c, vUv, uA, uAp, uAc, uAf, uLa, uTa, 1.0); // (only the nearest draws its orbit)
  c = pow(c, vec3(1.0 / 2.2));
  c += (h(vUv * uRes + uT) - 0.5) * 0.012;
  o = vec4(c * uFade, 1.0);
}`

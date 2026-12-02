import { useEffect, useRef, useState, type ReactNode } from 'react'
import { OWNER, INTROS } from '../content/work'
import { SECTION_CONTENT } from '../content/sections'
import { STATIONS } from '../content/stations'
import { Emblem } from './Emblem'
import { asset } from '../utils/asset'
import { BODIES, FS_JOURNEY, TEX } from './journey'
import '../styles/portrait.css'

/**
 * The site on a phone held upright: its own vertical page, built for scrolling with a thumb — not the landscape
 * start page and tour squeezed narrow. A fluid-art field (WebGL 2, its own few-kB shader: no three.js, no world
 * loaded) fills the screen behind everything, flowing on its own and answering the scroll (its speed folds the
 * flow, its position turns the palette from ink to gold to pearl) and the finger (a swirl where you touch). Over
 * it, in the editorial type: the name, then each section as a chapter — numerals, titles rising word by word, the
 * lead, the content — revealed as they come into view, parallaxed against the scroll; a marquee of the skills; a
 * progress hairline and the chapter's number pinned at the top; the contact at the end. "Explore in 3D" hands over
 * to the full experience (app/App.tsx loads the world then).
 */
const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uT; uniform float uScroll; uniform float uVel; uniform vec3 uTouch; uniform float uMoon; uniform vec2 uMC; uniform float uMR; uniform vec3 uL; uniform float uRot; uniform float uTilt; uniform float uGlass; uniform float uES; uniform float uWide; uniform sampler2D uCol; uniform sampler2D uNrm; uniform float uTex;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { s += a * n(p); p = r * p * 2.02 + 7.3; a *= 0.5; }
  return s;
}
float fb3(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 3; i++) { s += a * n(p); p = r * p * 2.03 + 3.1; a *= 0.5; }
  return s;
}
void main() {
  vec2 q = vUv * vec2(uRes.x / uRes.y, 1.0) * 1.8;
  float t = uT * 0.06;
  vec2 w = vec2(0.0), v = vec2(0.0);
  float f = 0.0, line = 1.0;
  vec3 c = vec3(0.0);
  if (uWide < 0.5) {
    q.y += uScroll * 2.4; // (the page scrolls through the flow)
    // a finger: a swirl round where it touches, easing out
    vec2 P = uTouch.xy * vec2(uRes.x / uRes.y, 1.0) * 1.8 + vec2(0.0, uScroll * 2.4);
    vec2 d = q - P;
    float k = uTouch.z * exp(-dot(d, d) * 2.2);
    float a = k * 2.2;
    q = P + mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
    // domain-warped flow, folded harder while the page moves
    float fold = 3.2 + uVel * 2.5;
    w = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - t));
    v = vec2(fbm(q + fold * w + vec2(1.7, 9.2) + t * 0.6), fbm(q + fold * w + vec2(8.3, 2.8) - t * 0.5));
    f = fbm(q + 2.4 * v);
    // the palette turns with the page: ink and deep blue, then sunlit gold, then pearl
    float s = clamp(uScroll, 0.0, 1.0);
    vec3 ink = vec3(0.025, 0.028, 0.045);
    vec3 deep = mix(vec3(0.07, 0.10, 0.20), vec3(0.16, 0.10, 0.06), smoothstep(0.25, 0.75, s));
    vec3 gold = mix(vec3(0.85, 0.72, 0.48), vec3(0.93, 0.90, 0.84), smoothstep(0.55, 1.0, s));
    c = mix(ink, deep * 1.6, smoothstep(0.2, 0.7, f));
    c = mix(c, gold, smoothstep(0.55, 0.85, f));
    // fine silk lines where the flow folds
    line = abs(fract(f * 9.0 + length(v) * 2.0) - 0.5);
    c += gold * smoothstep(0.07, 0.0, line) * 0.22 * smoothstep(0.35, 0.8, f);
    // the reading side kept dark enough for the type: brighter at the top, a fall-off toward the foot
    c *= 0.42 + 0.58 * smoothstep(0.0, 0.85, vUv.y);
  } else {
    // a desktop: space, black — two layers of stars, the nearer drifting faster with the scroll, a few twinkling
    vec2 sp = vUv * uRes;
    vec2 c1 = floor((sp + vec2(0.0, uScroll * uRes.y * 1.5)) / 1.6);
    vec2 c2 = floor((sp + vec2(0.0, uScroll * uRes.y * 3.5)) / 2.4) + 17.0;
    float s1 = step(0.9984, h(c1));
    float s2 = step(0.9994, h(c2)) * (0.65 + 0.35 * sin(uT * 1.7 + h(c2 + 3.0) * 30.0));
    c = vec3(0.86, 0.9, 1.0) * (s1 * 0.38 + s2 * 0.9);
    c += vec3(0.012, 0.016, 0.03) * smoothstep(1.1, 0.0, length((vUv - vec2(0.7, 0.5)) * vec2(1.6, 1.0)));
  }
  // The end: the real Moon (NASA's LROC colour and LOLA relief), large, off to the right, rising out of the flow
  // as the last section comes in. Lit from the right, so its dark limb falls behind the type, with
  // Lommel-Seeliger regolith (the flat, bright full-moon disc), a hard terminator, faint earthshine on the night
  // side, and the field round it cleared to black space with a few stars.
  if (uMoon > 0.001 || uGlass > 0.001) {
    float asp = uRes.x / uRes.y;
    vec2 mp = (vUv - uMC) * vec2(asp, 1.0);
    float R = uMR;
    float r = length(mp) / R;
    vec3 L = normalize(uL);
    // space as black glass: the flow goes on as a dark, polished liquid — broad, slow forms (a smooth surface
    // warped by the flow, its slope taken by finite differences so the light is clean), catching the Moon's light in
    // crisp highlights with a cool sheen at grazing angles, and the stars seen through it, bent by the surface
    if (uGlass > 0.001) {
    vec2 gp = q * 0.75 + 1.7 * v + vec2(0.0, t * 0.6); // (folded by the flow's own warp: the glass follows the fluid)
    float e = 0.75 * 1.8 * 2.0 / uRes.y;
    // (ridged: soft valleys, crisp crests, like poured glass)
    float h0 = 1.0 - abs(2.0 * fb3(gp) - 1.0);
    float hx = 1.0 - abs(2.0 * fb3(gp + vec2(e, 0.0)) - 1.0);
    float hy = 1.0 - abs(2.0 * fb3(gp + vec2(0.0, e)) - 1.0);
    vec2 g = vec2(hx - h0, hy - h0) / e * 0.9;
    vec3 gn = normalize(vec3(-g, 1.0));
    float spec = pow(max(dot(gn, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 48.0);
    float soft = pow(max(dot(gn, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 14.0);
    float fres = pow(1.0 - gn.z, 2.5);
    vec2 sc = floor((vUv * uRes + gn.xy * 30.0) / 1.5);
    float st = step(0.9975, h(sc + 3.1)) * (0.5 + 0.5 * sin(uT * 1.3 + h(sc) * 40.0));
    vec3 glass = vec3(0.003, 0.004, 0.008) + vec3(0.01, 0.013, 0.026) * smoothstep(0.5, 1.0, h0);
    glass += vec3(0.95, 0.97, 1.0) * spec * 0.7;
    glass += vec3(0.55, 0.62, 0.8) * soft * 0.07;
    // (a broad light overhead, mirrored in the slopes that face it: the long soft streaks of polished glass)
    vec3 rf = reflect(vec3(0.0, 0.0, -1.0), gn);
    glass += vec3(0.42, 0.48, 0.66) * smoothstep(0.18, 0.62, rf.y) * smoothstep(0.95, 0.55, abs(rf.x)) * 0.14;
    glass += vec3(0.28, 0.34, 0.5) * fres * 0.35;
    // (quieter under the type in the lower half, so the contact reads first)
    glass *= mix(0.5 + 0.5 * smoothstep(0.12, 0.6, vUv.y), 0.55, uWide); // (on a desktop: darker, quieter — the Moon leads)
    glass += vec3(0.9, 0.92, 1.0) * st * 0.5;
    c = mix(c, glass, uGlass);
    }
    // a soft, warm haze off the lit limb only (no air on the Moon: kept faint)
    float limb = max(dot(normalize(mp + 1e-4), normalize(L.xy)), 0.0);
    c += vec3(1.0, 0.93, 0.8) * 0.09 * exp(-max(r - 1.0, 0.0) * 9.0) * step(1.0, r) * limb * uMoon;
    if (r < 1.0 && uMoon > 0.001) {
      vec3 N = vec3(mp / R, sqrt(max(0.0, 1.0 - r * r)));
      vec3 a; vec3 n = N;
      // (the body turned under the view: uTilt about the x axis, uRot turns of longitude)
      float cs = cos(uTilt), sn = sin(uTilt);
      vec3 B = vec3(N.x, cs * N.y - sn * N.z, sn * N.y + cs * N.z);
      if (uTex > 0.5) {
        float u = atan(B.x, B.z) / 6.2831853 + 0.5 + uRot;
        float u2 = fract(u + 0.5) - 0.5;
        float uu = fwidth(u) <= fwidth(u2) + 1e-6 ? u : u2;
        vec2 uv = vec2(uu, 1.0 - (asin(clamp(B.y, -1.0, 1.0)) / 3.1415927 + 0.5));
        a = pow(texture(uCol, uv).rgb, vec3(2.2));
        vec3 tn = texture(uNrm, uv).xyz * 2.0 - 1.0;
        vec3 east = normalize(vec3(B.z, 0.0, -B.x) + vec3(1e-5, 0.0, 0.0));
        vec3 north = cross(B, east);
        vec3 nb = normalize(east * tn.x + north * tn.y + B * tn.z * 0.8);
        n = vec3(nb.x, cs * nb.y + sn * nb.z, -sn * nb.y + cs * nb.z);
      } else {
        a = vec3(0.18) * (0.7 + 0.5 * fbm(N.xy * 3.0 + 3.0));
      }
      float mu0 = max(dot(n, L), 0.0);
      float mu = max(n.z, 0.0);
      float geo = dot(N, L);
      float ls = mix(mu0, 2.0 * mu0 / (mu0 + mu + 1e-3), 0.7) * smoothstep(-0.015, 0.06, geo);
      vec3 lin = a * ls * 1.9 * vec3(1.0, 0.985, 0.95);
      lin += a * vec3(0.45, 0.58, 0.9) * uES * (1.0 - smoothstep(-0.05, 0.1, geo)); // earthshine
      lin = lin / (1.0 + lin * 0.35); // a gentle shoulder
      vec3 moon = pow(lin, vec3(1.0 / 2.2));
      float edge = clamp((1.0 - r) * R * uRes.y * 0.9, 0.0, 1.0); // (antialiased by the pixel)
      c = mix(c, moon, edge * uMoon);
    }
  }
  c += (h(vUv * uRes + uT) - 0.5) * 0.02; // grain
  o = vec4(c, 1.0);
}`
const VS = `#version 300 es
in vec2 p; out vec2 vUv;
void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`

const SECTIONS = STATIONS.filter((s) => s.id !== 'start').map((s) => s.id)
const pad = (n: number) => String(n).padStart(2, '0')
const SKILLS = ['Python', 'Java', 'MySQL', 'AWS', 'Android Studio', 'Figma', 'Machine Learning', 'Git', 'Linux', 'OOP', 'SDLC']

/** A title that rises word by word, each from below its own mask, when its section comes into view. */
function Rise({ text, className, italic }: { text: string; className?: string; italic?: string }) {
  const words = text.split(' ')
  return (
    <span className={`ps-rise ${className ?? ''}`} aria-label={italic ? `${text} ${italic}` : text}>
      {words.map((w, i) => (
        <span className="ps-word" key={i} aria-hidden>
          <span style={{ '--i': i } as React.CSSProperties}>{w}</span>
        </span>
      ))}
      {italic && (
        <span className="ps-word" aria-hidden>
          <em style={{ '--i': words.length } as React.CSSProperties}>{italic}</em>
        </span>
      )}
    </span>
  )
}

function Chapter({ id, n, label, children }: { id: string; n: number; label?: string; children?: ReactNode }) {
  const intro = INTROS[id]
  return (
    <section className="ps-ch" id={`ch-${id}`} data-ch={n} aria-labelledby={`ps-${id}`}>
      <p className="ps-num" aria-hidden data-par="0.18">
        {pad(n)}
      </p>
      <div className="ps-head">
        <p className="ps-kicker ps-in">
          {label ? (
            <>
              <span>{pad(n)}</span> <span>{label}</span>
            </>
          ) : (
            <>
              <span>Chapter {String(n).padStart(2, '0')}</span> <span>{intro?.kicker}</span>
            </>
          )}
        </p>
        <h2 id={`ps-${id}`} className="ps-title ps-in" data-par="-0.06">
          <Rise text={intro?.title ?? id} />
        </h2>
        <p className="ps-lead" style={{ '--n': (intro?.lead ?? '').split(' ').length } as React.CSSProperties}>
          {(intro?.lead ?? '').split(' ').map((w, i) => (
            <span className="ps-fw" key={i} style={{ '--i': i } as React.CSSProperties}>
              {w}{' '}
            </span>
          ))}
        </p>
      </div>
      <div className="ps-body ps-in">{children}</div>
    </section>
  )
}

export function PortraitSite({ onEnter, onClose, wide = false }: { onEnter: () => void; onClose?: () => void; wide?: boolean }) {
  const site = useRef<HTMLDivElement>(null)
  const dist = useRef<HTMLSpanElement>(null)
  const rail = useRef<HTMLOListElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const idx = useRef<HTMLSpanElement>(null)
  const marquee = useRef<HTMLDivElement>(null)
  const loader = useRef<HTMLDivElement>(null)
  const count = useRef<HTMLSpanElement>(null)
  const [menu, setMenu] = useState(false)
  const [ready, setReadyState] = useState(false)
  const readyRef = useRef(false)
  const setReady = (v: boolean) => {
    readyRef.current = v
    setReadyState(v)
  }
  const [leaving, setLeaving] = useState(false)
  const leave = useRef<{ t0: number } | null>(null)
  // (on a desktop the page hands the Moon back to the start page's own before it goes: the 3D dive or the start)
  const exit = (then: () => void) => {
    if (!wide || leave.current) return then()
    leave.current = { t0: performance.now() }
    setMenu(false)
    setLeaving(true)
    setTimeout(then, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1300)
  }
  const enter = () => exit(onEnter)
  const back = () => exit(() => onClose?.())
  const [wipe, setWipe] = useState<{ n: number; title: string; phase: 'in' | 'out' } | null>(null)

  // the opening: a counter to 100 (and the fonts in), then the curtain lifts off the hero
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const dur = reduce || wide ? 0 : 1500
    const t0 = performance.now()
    let raf = 0
    let fonts = false
    void (document.fonts?.ready ?? Promise.resolve()).then(() => (fonts = true))
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur)
      const e = 1 - Math.pow(1 - k, 3)
      if (count.current) count.current.textContent = String(Math.round(e * 100)).padStart(3, '0')
      loader.current?.style.setProperty('--k', e.toFixed(3))
      if (k < 1 || !fonts) raf = requestAnimationFrame(tick)
      else setReady(true)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // a jump from the index: a pearl panel sweeps up over the page with the chapter's number and title, the page
  // moves underneath it, and the panel carries on up and away
  const go = (id: string) => {
    const target = root.current?.querySelector<HTMLElement>(`#ch-${id}`)
    if (!target) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMenu(false)
      target.scrollIntoView()
      return
    }
    const n = SECTIONS.indexOf(id) + 1
    setWipe({ n, title: INTROS[id]?.title ?? id, phase: 'in' })
    setTimeout(() => {
      setMenu(false)
      target.scrollIntoView({ behavior: 'instant' as ScrollBehavior })
      setWipe((w) => w && { ...w, phase: 'out' })
    }, 900)
    setTimeout(() => setWipe(null), 1900)
  }

  // the fluid field
  useEffect(() => {
    const c = canvas.current!
    const gl = c.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'default' })
    if (!gl) return
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('[fluid]', gl.getShaderInfoLog(s))
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, wide ? FS_JOURNEY : FS))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.error('[fluid]', gl.getProgramInfoLog(prog))
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (k: string) => gl.getUniformLocation(prog, k)
    const uRes = U('uRes'),
      uT = U('uT'),
      uScroll = U('uScroll'),
      uVel = U('uVel'),
      uTouch = U('uTouch'),
      uMoon = U('uMoon'),
      uMC = U('uMC'),
      uMR = U('uMR'),
      uL = U('uL'),
      uRot = U('uRot'),
      uTilt = U('uTilt'),
      uGlass = U('uGlass'),
      uES = U('uES'),
      uWide = U('uWide')
    gl.uniform1f(uWide, wide ? 1 : 0)
    const uCol = U('uCol'),
      uNrm = U('uNrm'),
      uTex = U('uTex')
    gl.uniform1i(uCol, 0)
    gl.uniform1i(uNrm, 1)
    gl.uniform1f(uTex, 0)
    const tex = (unit: number, url: string, then?: () => void) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.decoding = 'async'
      img.onload = () => {
        const t = gl.createTexture()
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, t)
        const rgba = url.endsWith('.png')
        gl.texImage2D(gl.TEXTURE_2D, 0, rgba ? gl.RGBA : gl.RGB, rgba ? gl.RGBA : gl.RGB, gl.UNSIGNED_BYTE, img)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
        then?.()
      }
      img.src = asset(url)
    }
    let texLoaded = 0
    let bigAsked = false
    // (the small maps after the page has settled; the sharp colour map once the reader is past halfway)
    const have = new Set<string>()
    const J = (k: string) => gl.getUniformLocation(prog, k)
    const jl = {
      uJ: J('uJ'), uWarp: J('uWarp'), uFade: J('uFade'),
      uA: J('uA'), uB: J('uB'), uAp: J('uAp'), uBp: J('uBp'), uAc: J('uAc'), uBc: J('uBc'), uAf: J('uAf'), uBf: J('uBf'),
      uLa: J('uLa'), uLb: J('uLb'), uC: J('uC'), uCp: J('uCp'), uCc: J('uCc'), uCf: J('uCf'), uLc: J('uLc'), uTc: J('uTc'), uTa: J('uTa'), uTb: J('uTb'), uNrmJ: J('uNrm'), uClouds: J('uClouds'), uRing: J('uRing'),
    }
    if (wide) {
      gl.uniform1i(jl.uNrmJ, TEX.moonNrm.unit)
      gl.uniform1i(jl.uClouds, TEX.clouds.unit)
      gl.uniform1i(jl.uRing, TEX.ring.unit)
      const order = ['moon', 'moonNrm', 'earth', 'clouds', 'mars', 'jupiter', 'saturn', 'ring', 'uranus', 'neptune']
      order.forEach((k, j) => setTimeout(() => tex(TEX[k].unit, TEX[k].url, () => have.add(k)), j < 2 ? 0 : 400 + j * 120))
    }
    const texTimer = setTimeout(
      () => {
        const both = () => {
          if (++texLoaded < 2) return
          gl.uniform1f(uTex, 1)
          // (on a desktop the Moon is the picture: the full 4k colour and the 2k relief, at once)
          if (wide && !bigAsked) {
            bigAsked = true
            tex(0, 'textures/moon/moon-color.jpg')
            tex(1, 'textures/moon/moon-normal-2k.jpg')
          }
        }
        if (wide) return
        tex(0, 'textures/moon/moon-color-1k.jpg', both)
        tex(1, 'textures/moon/moon-normal-1k.jpg', both)
      },
      wide ? 0 : 2500,
    )
    const touch = { x: 0.5, y: 0.5, k: 0 }
    const onTouch = (e: PointerEvent) => {
      touch.x = e.clientX / innerWidth
      touch.y = 1 - e.clientY / innerHeight
      touch.k = 1
    }
    addEventListener('pointerdown', onTouch, { passive: true })
    addEventListener('pointermove', onTouch, { passive: true })
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let last = performance.now()
    let moonUp = false
    let sm = 0,
      vel = 0,
      sv = 0,
      dir = 1,
      mx = 0,
      active = 0,
      lastY = 0
    const el0 = root.current!
    // Positions are measured once (and again when anything resizes), never read per frame: the frame loop only
    // writes, so it never forces a layout. (A parallaxed element's own shift is taken out of its measurement.)
    type Track = { e: HTMLElement; top: number; h: number; k: number; v: string }
    const pars: Track[] = [...el0.querySelectorAll<HTMLElement>('[data-par]')].map((e) => ({ e, top: 0, h: 0, k: Number(e.dataset.par), v: '' }))
    const rises = [...el0.querySelectorAll<HTMLElement>('.ps-title .ps-rise')]
    const chs = [...el0.querySelectorAll<HTMLElement>('.ps-ch')].map((ch) => ({
      n: Number(ch.dataset.ch),
      box: { e: ch, top: 0, h: 0, k: 0, v: '' } as Track,
      num: ch.querySelector<HTMLElement>('.ps-num'),
      lead: { e: ch.querySelector<HTMLElement>('.ps-lead')!, top: 0, h: 0, k: 0, v: '' } as Track,
      f: '',
    }))
    const shift = new Map<HTMLElement, number>()
    let measure = () => {
      const st = el0.scrollTop
      const at = (t: Track) => {
        const r = t.e.getBoundingClientRect()
        t.top = r.top + st - (shift.get(t.e) ?? 0)
        t.h = r.height
      }
      pars.forEach(at)
      chs.forEach((c) => (at(c.box), at(c.lead)))
    }
    const end: Track = { e: el0.querySelector<HTMLElement>('.ps-end')!, top: 0, h: 0, k: 0, v: '' }
    const measure0 = measure
    measure = () => {
      measure0()
      end.top = end.e.getBoundingClientRect().top + el0.scrollTop
      end.h = (end.e.querySelector('.ps-kicker')?.getBoundingClientRect().top ?? 0) + el0.scrollTop // (h: where its kicker sits)
    }
    // (the director's anchors: each section's shot is fully in when its top is a quarter of the way down)
    const anchorEls = [el0.querySelector<HTMLElement>('.ps-hero')!, ...chs.map((c) => c.box.e), end.e]
    let anchors: number[] = []
    let moveAt: number[] = []
    const measure1 = measure
    measure = () => {
      measure1()
      const st = el0.scrollTop
      const vh = el0.clientHeight
      anchors = anchorEls.map((e, i) => (i === 0 ? 0 : Math.max(0, e.getBoundingClientRect().top + st - vh * 0.25)))
      const maxY = el0.scrollHeight - vh
      anchors[anchors.length - 1] = Math.min(anchors[anchors.length - 1], maxY)
      // (each flight starts once a section's own content has gone up past the top fifth: the gap is the journey)
      moveAt = anchorEls.map((e, i) => {
        if (i >= anchors.length - 1) return anchors[i]
        const content = e.querySelector('.ps-body') ?? e
        const bottom = content.getBoundingClientRect().bottom + st
        return Math.max(anchors[i] + 1, Math.min(bottom - vh * 0.2, anchors[i + 1] - vh * 0.4))
      })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el0)
    chs.forEach((c) => ro.observe(c.box.e))
    let skewV = ''
    // the wheel, eased: a tick sets where to go, the page glides there (keys, the bar and a drag stay native)
    let wTo = el0.scrollTop,
      wAt = el0.scrollTop,
      wheeling = false,
      yd = el0.scrollTop
    const onWheel = (e: WheelEvent) => {
      if (!wide || e.ctrlKey || reduce) return
      e.preventDefault()
      const d = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * el0.clientHeight : e.deltaY
      if (!wheeling) wTo = wAt = el0.scrollTop
      wTo = Math.max(0, Math.min(el0.scrollHeight - el0.clientHeight, wTo + d))
      wheeling = true
    }
    el0.addEventListener('wheel', onWheel, { passive: false })
    const D2R = Math.PI / 180
    // each body's turn and tilt: its marked place (or a chosen face) brought round to the camera, a little toward the Sun
    const poses = BODIES.map((bd) => {
      const f = bd.site ?? bd.face ?? { lon: 0, lat: 0 }
      const aim = bd.site ? Math.sign(bd.l[0]) * 0.32 : 0
      return { rot: (f.lon * D2R - aim) / (2 * Math.PI), tilt: -f.lat * D2R * 0.8 }
    })
    let railOn = -1
    let distV = ''
    let siteName = ''
    const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
    const t0 = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // (drawn at ~60% of the screen's pixels: the flow is soft, the type over it is sharp)
      const k = Math.min(devicePixelRatio, 2) * (wide ? 0.8 : moonUp ? 0.95 : 0.6)
      const w = Math.round(innerWidth * k),
        h = Math.round(innerHeight * k)
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
        gl.viewport(0, 0, w, h)
      }
      const el = root.current
      const max = el ? Math.max(1, el.scrollHeight - el.clientHeight) : 1
      if (el && wheeling) {
        wAt += (wTo - wAt) * (1 - Math.exp(-dt * 7.5))
        if (Math.abs(wTo - wAt) < 0.5) {
          wAt = wTo
          wheeling = false
        }
        el.scrollTop = wAt
      }
      const y = el ? el.scrollTop : 0
      // (the camera's own, damped: a drag of the bar or a jump of a key still moves it smoothly; a big jump — the
      // index's wipe — is taken at once, under the panel)
      if (Math.abs(y - yd) > (el?.clientHeight ?? 800) * 1.5) yd = y
      else yd += (y - yd) * (1 - Math.exp(-dt * 5))
      const target = y / max
      sm += (target - sm) * (1 - Math.exp(-dt * 6))
      const raw = (y - lastY) / Math.max(dt, 1e-3) / 1500
      vel += (Math.min(3, Math.abs(raw)) - vel) * (1 - Math.exp(-dt * 4))
      sv += (Math.max(-3, Math.min(3, raw)) - sv) * (1 - Math.exp(-dt * 6))
      if (Math.abs(raw) > 0.02) dir = raw > 0 ? 1 : -1
      lastY = y
      touch.k *= Math.exp(-dt * 1.6)
      gl.uniform2f(uRes, w, h)
      gl.uniform1f(uT, reduce ? 10 : (now - t0) / 1000)
      gl.uniform1f(uScroll, sm)
      gl.uniform1f(uVel, reduce ? 0 : vel)
      const vhNow = el ? el.clientHeight : innerHeight
      gl.uniform3f(uTouch, touch.x, touch.y, reduce ? 0 : touch.k)
      // (rising as the last section scrolls in)
      const endY = end.top - y
      const mk = Math.max(0, Math.min(1, (vhNow - endY) / vhNow))
      moonUp = mk > 0.01
      const tSec = reduce ? 10 : (now - t0) / 1000
      if (wide) {
        // A camera flying forward through space. Each body sits ahead on the path; at its section the camera is
        // DIST short of it, framed where the section wants it. Between sections the camera flies on: that body
        // grows and slides off past the side, the next comes up out of the distance (others further on, small).
        let i = 0
        while (i < anchors.length - 2 && yd >= anchors[i + 1]) i++
        const mv = moveAt[i] ?? anchors[i + 1]
        const cl = (v: number) => Math.max(0, Math.min(1, v))
        const hold = cl((yd - anchors[i]) / Math.max(1, mv - anchors[i]))
        const e = ease(cl((yd - mv) / Math.max(1, anchors[i + 1] - mv)))
        const lk = leave.current ? (reduce ? 1 : ease(cl((now - leave.current.t0) / 900))) : 0
        const mo = reduce ? 1 : ease(cl((now - t0 - 200) / 2200))
        const DIST = 3,
          SP = 5,
          PUSH = 0.45
        // (the arrival: from further back; the leaving: back again)
        const camZ = i * SP + PUSH * hold + (SP - PUSH) * e - (1 - mo) * 2.2 - lk * 1.8
        const asp = innerWidth / innerHeight
        const camX = Math.sin(camZ * 0.35) * 0.06 + (touch.x - 0.5) * 0.05 * (1 - lk)
        const camY = Math.cos(camZ * 0.27) * 0.04 + (touch.y - 0.5) * 0.04 * (1 - lk)
        type Seen = { k: number; d: number; x: number; y: number; R: number; v: number }
        const seen: Seen[] = []
        BODIES.forEach((bd, k) => {
          const d = k * SP + DIST - camZ
          if (d < 0.35 || d > 30) return
          const wx = (bd.x - 0.5) * asp * DIST,
            wy = (bd.y - 0.5) * DIST,
            wr = bd.r * DIST
          const x = 0.5 + (wx - camX) / d / asp,
            y = 0.5 + (wy - camY) / d,
            R = wr / d
          // (faded in from far, out as it passes close; off the screen, not drawn)
          const v = cl((26 - d) / 6) * cl((d - 0.45) / 0.5) * cl(mo * 1.6) * (1 - lk)
          if (v <= 0.002 || x + R / asp < -0.2 || x - R / asp > 1.2 || y + R < -0.2 || y - R > 1.2) return
          seen.push({ k, d, x, y, R, v })
        })
        // the three nearest, drawn far to near into slots C, B, A
        seen.sort((p, q) => p.d - q.d)
        const draw = seen.slice(0, 3).reverse()
        while (draw.length < 3) draw.unshift({ k: 0, d: 99, x: -9, y: -9, R: 0.001, v: 0 })
        const slots = [
          { P: jl.uC, Q: jl.uCp, C: jl.uCc, F: jl.uCf, L: jl.uLc, T: jl.uTc },
          { P: jl.uB, Q: jl.uBp, C: jl.uBc, F: jl.uBf, L: jl.uLb, T: jl.uTb },
          { P: jl.uA, Q: jl.uAp, C: jl.uAc, F: jl.uAf, L: jl.uLa, T: jl.uTa },
        ]
        const spin = (bd: (typeof BODIES)[number]) => (bd.kind === 2 ? 0.004 : 0.0012)
        const rotOf = (k: number) => poses[k].rot + tSec * spin(BODIES[k]) + (camZ - k * SP) * 0.004
        draw.forEach((b, si) => {
          const bd = BODIES[b.k]
          const sl = slots[si]
          gl.uniform4f(sl.P, b.x, b.y, b.R, b.v)
          gl.uniform4f(sl.Q, rotOf(b.k), poses[b.k].tilt, bd.kind, bd.atm)
          gl.uniform3f(sl.C, ...bd.atmCol)
          gl.uniform3f(sl.F, bd.clouds && have.has('clouds') ? 1 : 0, bd.ring && have.has('ring') ? 1 : 0, have.has(bd.tex) ? 1 : 0)
          gl.uniform3f(sl.L, ...bd.l)
          gl.uniform1i(sl.T, TEX[bd.tex].unit)
        })
        gl.uniform1f(jl.uJ, camZ / ((BODIES.length - 1) * SP))
        gl.uniform1f(jl.uWarp, reduce ? 0 : Math.pow(Math.sin(Math.PI * e), 2) * 0.6)
        gl.uniform1f(jl.uFade, 1)
        const near = e < 0.5 ? i : i + 1
        const A = BODIES[i],
          Bb = BODIES[i + 1]
        // how far out: the mean distance from the Sun, flown through on a log scale
        const km = Math.exp(Math.log(A.au) + (Math.log(Bb.au) - Math.log(A.au)) * e) * 1e6
        const dvs = (Math.round(km / 1e5) * 1e5).toLocaleString('en-US')
        if (dvs !== distV && dist.current) {
          distV = dvs
          dist.current.textContent = dvs
        }
        if (near !== railOn && rail.current) {
          railOn = near
          ;[...rail.current.children].forEach((li, k) => li.classList.toggle('is-on', k === near))
        }
        // the marked place, pinned to the surface, while its body holds
        const bd = BODIES[near]
        const sh = bd.site
        const lab = site.current
        if (lab) {
          if (sh && sh.name !== siteName) {
            siteName = sh.name
            lab.querySelector('b')!.textContent = sh.name
            lab.querySelector('small')!.textContent = `${sh.note} · ${Math.abs(sh.lat).toFixed(1)}°${sh.lat >= 0 ? 'N' : 'S'} ${Math.abs(sh.lon).toFixed(1)}°${sh.lon >= 0 ? 'E' : 'W'}`
            lab.querySelector('i')!.textContent = bd.name
          }
          let vis = 0
          const b = seen.find((q) => q.k === near)
          if (sh && b) {
            const rot = rotOf(near)
            const tilt = poses[near].tilt
            const a = sh.lon * D2R - rot * 2 * Math.PI
            const la = sh.lat * D2R
            const bx = Math.cos(la) * Math.sin(a),
              by = Math.sin(la),
              bz = Math.cos(la) * Math.cos(a)
            const ct = Math.cos(tilt),
              st = Math.sin(tilt)
            const vx = bx,
              vy = ct * by + st * bz,
              vz = -st * by + ct * bz
            const sx = (b.x + (vx * b.R) / asp) * innerWidth
            const sy = (1 - (b.y + vy * b.R)) * innerHeight
            vis = cl((vz - 0.12) / 0.2) * (1 - cl(Math.min(e, 1 - e) * 6)) * cl(mo * 2 - 1) * (1 - lk)
            lab.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`
          }
          lab.style.opacity = vis.toFixed(3)
        }
      } else {
        gl.uniform2f(uMC, 0.66, 1 - (end.h - y - 80) / vhNow)
        gl.uniform1f(uMR, 0.21 * (0.92 + 0.08 * mk))
        gl.uniform3f(uL, 0.86, 0.3, 0.3)
        gl.uniform1f(uRot, tSec * 0.006)
        gl.uniform1f(uTilt, 0)
        gl.uniform1f(uES, 0.05)
        gl.uniform1f(uGlass, mk * mk * (3 - 2 * mk))
      }
      if (!bigAsked && sm > 0.5 && texLoaded >= 2) {
        bigAsked = true
        tex(0, 'textures/moon/moon-color-2k.jpg')
      }
      if (!wide) gl.uniform1f(uMoon, mk * mk * (3 - 2 * mk))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      // the page's own motion, on the same frame: the progress hairline, the chapter number, parallax
      if (bar.current) bar.current.style.transform = `scaleX(${target.toFixed(4)})`
      if (!el) return
      const vh = el.clientHeight
      if (!reduce) {
        for (const t of pars) {
          const top = t.top - y
          if (top + t.h < -vh || top > 2 * vh) continue
          const d = ((top + t.h / 2 - vh / 2) / vh) * t.k * vh
          const v = d.toFixed(1)
          if (v === t.v) continue
          t.v = v
          shift.set(t.e, d)
          t.e.style.transform = `translate3d(0, ${v}px, 0)`
        }
        // titles lean into a fast scroll, and settle
        const skew = (Math.max(-1, Math.min(1, sv)) * -4).toFixed(1)
        if (skew !== skewV) {
          skewV = skew
          for (const t of rises) t.style.transform = skew === '0.0' || skew === '-0.0' ? '' : `skewY(${skew}deg)`
        }
        // the skills run with the scroll: faster as it moves, turning with its direction
        const m = marquee.current
        if (m) {
          const half = m.scrollWidth / 2
          mx -= (36 + Math.abs(sv) * 520) * dt * dir
          if (mx <= -half) mx += half
          if (mx > 0) mx -= half
          m.style.transform = `translate3d(${mx.toFixed(1)}px, 0, 0)`
        }
      }
      // each chapter: its numeral fills as you read through it, its lead lights word by word
      let cur = active
      for (const c of chs) {
        const top = c.box.top - y
        if (top < vh * 0.45 && top + c.box.h > vh * 0.45) cur = c.n
        if (top + c.box.h < -vh || top > 2 * vh) continue
        const f = Math.max(0, Math.min(1, (vh - top) / (c.box.h + vh * 0.6)))
        const fv = (f * 100).toFixed(0)
        if (fv !== c.f) {
          c.f = fv
          c.num?.style.setProperty('--f', `${fv}%`)
        }
        const p = reduce ? 1 : Math.max(0, Math.min(1, (vh * 0.92 - (c.lead.top - y)) / (vh * 0.42)))
        const pv = p.toFixed(2)
        if (pv !== c.lead.v) {
          c.lead.v = pv
          c.lead.e.style.setProperty('--p', pv)
        }
      }
      if (y < vh * 0.5) cur = 0
      if (cur !== active) {
        active = cur
        if (idx.current) idx.current.textContent = pad(active)
        // (a light tick on Android as a chapter begins; iOS has no vibration API)
        try {
          if (active > 0 && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(6)
        } catch {
          /* no haptics */
        }
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(texTimer)
      el0.removeEventListener('wheel', onWheel)
      ro.disconnect()
      removeEventListener('pointerdown', onTouch)
      removeEventListener('pointermove', onTouch)
    }
  }, [])

  // reveals, and the chapter pinned at the top
  useEffect(() => {
    const el = root.current!
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) e.target.classList.add('is-in')
      },
      { root: el, threshold: 0.18 },
    )
    if (ready) el.querySelectorAll('.ps-in, .ps-ch, .ps-hero, .ps-end').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [ready])

  // the index: Escape closes it
  useEffect(() => {
    if (!menu) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [menu])

  return (
    <div className={`ps${wide ? ' is-wide' : ''}${leaving ? ' is-leaving' : ''}${ready ? ' is-ready' : ''}${menu ? ' is-menu' : ''}`} ref={root}>
      <canvas className="ps-fluid" ref={canvas} aria-hidden />
      {wide && (
        <>
          <p className="ps-dist" aria-hidden>
            <i>Distance from the Sun</i>
            <span>
              <span ref={dist}>149,600,000</span> km
            </span>
          </p>
          <ol className="ps-rail" ref={rail} aria-label="The journey">
            {BODIES.slice(0, -1).map((bd, k) => (
              <li key={bd.id}>
                <button
                  type="button"
                  onClick={() => {
                    const el = root.current
                    const t = k === 0 ? el?.querySelector<HTMLElement>('.ps-hero') : el?.querySelectorAll<HTMLElement>('.ps-ch')[k - 1]
                    if (el && t) el.scrollTo({ top: Math.max(0, t.offsetTop - innerHeight * 0.25), behavior: 'smooth' })
                  }}
                >
                  <span>{bd.name}</span>
                  <i />
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {wide && (
        <div className="ps-site" ref={site} aria-hidden>
          <span className="ps-site-dot" />
          <span className="ps-site-txt">
            <i />
            <b />
            <small />
          </span>
        </div>
      )}
      {!wide && (
      <div className="ps-load" ref={loader} aria-hidden>
        <span className="ps-load-name">{OWNER.name}</span>
        <span className="ps-load-n" ref={count}>
          000
        </span>
        <i className="ps-load-bar" />
      </div>
      )}
      <header className="ps-top">
        <span className="ps-brand">
          {onClose && (
            <button type="button" className="ps-back" onClick={back} aria-label="Back to the start">
              ←
            </button>
          )}
          <Emblem /> {OWNER.name}
        </span>
        {wide && (
          <nav className="ps-nav" aria-label="Sections">
            {SECTIONS.map((id) => (
              <a
                key={id}
                href={`#ch-${id}`}
                onClick={(ev) => {
                  ev.preventDefault()
                  const el = root.current
                  const t = el?.querySelector<HTMLElement>(`#ch-${id}`)
                  if (el && t) el.scrollTo({ top: Math.max(0, t.offsetTop - innerHeight * 0.25), behavior: 'smooth' })
                }}
              >
                {INTROS[id]?.title ?? id}
              </a>
            ))}
          </nav>
        )}
        <button type="button" className="ps-idx" aria-expanded={menu} aria-controls="ps-menu" aria-label={menu ? 'Close the index' : 'Open the index'} onClick={() => setMenu((m) => !m)}>
          <span className="ps-idx-n" aria-hidden>
            <span ref={idx}>00</span> / {pad(SECTIONS.length)}
          </span>
          <span className="ps-burger" aria-hidden>
            <i />
            <i />
          </span>
        </button>
        <div className="ps-bar" aria-hidden>
          <i ref={bar} />
        </div>
      </header>

      <div className={`ps-wipe${wipe ? ` is-${wipe.phase}` : ''}`} aria-hidden>
        <span className="ps-wipe-n">{wipe ? pad(wipe.n) : ''}</span>
        <span className="ps-wipe-t">{wipe?.title}</span>
      </div>
      <nav id="ps-menu" className="ps-menu" aria-hidden={!menu} inert={!menu}>
        <p className="ps-kicker">
          <span>Index</span> <span>{pad(SECTIONS.length)} chapters</span>
        </p>
        <ol>
          {SECTIONS.map((id, i) => (
            <li key={id} style={{ '--i': i } as React.CSSProperties}>
              <button type="button" onClick={() => go(id)}>
                <span className="ps-menu-n">{pad(i + 1)}</span>
                <span className="ps-menu-t">{INTROS[id]?.title ?? id}</span>
                <span className="ps-menu-k">{INTROS[id]?.kicker}</span>
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="ps-enter" onClick={enter}>
          <span>Explore the moon in 3D</span> <i aria-hidden>→</i>
        </button>
      </nav>

      <section className="ps-hero">
        <p className="ps-kicker">
          {wide ? (
            <>
              <span>The Moon · Home station</span> <span>0.67° N 23.47° E</span>
            </>
          ) : (
            <>
              <span>Portfolio</span> <span>{OWNER.role}</span> <span>2026</span>
            </>
          )}
        </p>
        <h1 className="ps-name" data-par="-0.12">
          <Rise text={OWNER.first} italic={OWNER.last} />
        </h1>
        <p className="ps-intro">An interactive portfolio on a small moon — read it here, or step into the 3D world and drive between the stations.</p>
        <button type="button" className="ps-enter" onClick={enter}>
          <span>Explore the moon in 3D</span> <i aria-hidden>→</i>
        </button>
        <p className="ps-cue" aria-hidden>
          Scroll <i />
        </p>
      </section>

      <div className="ps-marquee" aria-hidden>
        <div ref={marquee}>
          {[0, 1].map((r) => (
            <span key={r}>{SKILLS.map((s) => `${s}  ✦  `).join('')}</span>
          ))}
        </div>
      </div>

      {SECTIONS.map((id, i) => (
        <Chapter key={id} id={id} n={i + 1} label={wide ? `${BODIES[i + 1].name} · ${BODIES[i + 1].sub}` : undefined}>
          {SECTION_CONTENT[id]}
        </Chapter>
      ))}

      <section className="ps-end">
        <p className="ps-kicker ps-in">
          <span>Open channel</span>
        </p>
        <h2 className="ps-big ps-in">
          <Rise text="Let’s build" italic="something together." />
        </h2>
        <a className="ps-mail ps-in" href={`mailto:${OWNER.email}`}>
          {OWNER.email}
        </a>
        <p className="ps-links ps-in">
          <a href={OWNER.linkedin} target="_blank" rel="noreferrer">
            LinkedIn ↗
          </a>
          <a href={OWNER.github} target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
          <a href={OWNER.phoneHref}>{OWNER.phone}</a>
        </p>
        <button type="button" className="ps-enter ps-in" onClick={enter}>
          <span>Explore the moon in 3D</span> <i aria-hidden>→</i>
        </button>
        <button type="button" className="ps-up ps-in" onClick={() => root.current?.scrollTo({ top: 0, behavior: 'smooth' })}>
          Back to the top <i aria-hidden>↑</i>
        </button>
      </section>
    </div>
  )
}

import { useEffect, useRef } from 'react'

/**
 * The launch page's signal (components/StartScreen.tsx): the moon's own relief read as a live signal — contour bands
 * of a slowly flowing height field, each band's edge split into colour like light on a thin film, through the site's
 * sun-orange, magenta and earthlight blue; scan lines, a fine grain, a little colour split toward the edges.
 * Moving the pointer bends the bands round it; a click melts them: a ripple runs out from where you clicked.
 * Plain WebGL 2 (the start page doesn't load three.js), drawn at a little under half resolution (the scan lines
 * hide it), and only while it can be seen. Where WebGL isn't there, nothing is drawn: the key art shows.
 */
const VS = `#version 300 es
in vec2 p; out vec2 vUv;
void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`
const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uT; uniform vec2 uPtr; uniform float uPtrK;
uniform vec3 uMelt[4]; // x, y, start time
uniform float uLive;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { s += a * n(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
  return s;
}
// the relief, flowing: warped twice (as a lava lamp folds)
float field(vec2 q, float t) {
  vec2 w = vec2(fbm(q + vec2(0.0, t * 0.11)), fbm(q + vec2(5.2, 1.3) - t * 0.09));
  vec2 v = vec2(fbm(q + 3.1 * w + vec2(1.7, 9.2) + t * 0.05), fbm(q + 3.1 * w + vec2(8.3, 2.8) - t * 0.06));
  return fbm(q + 2.6 * v);
}
// light on a thin film: through orange, magenta, violet, earth blue, cyan, and back
vec3 film(float x) {
  return 0.5 + 0.5 * cos(6.28318 * (x * vec3(1.0, 1.0, 1.0) + vec3(0.0, 0.33, 0.62)));
}
vec3 look(vec2 uv, float t, float split) {
  vec2 q = uv * vec2(uRes.x / uRes.y, 1.0) * 2.3;
  // the pointer bends it: a swirl and a push round where it is
  vec2 P = uPtr * vec2(uRes.x / uRes.y, 1.0) * 2.3;
  vec2 d = q - P;
  float r = length(d);
  float k = uPtrK * exp(-r * r * 1.6);
  float a = k * 1.4;
  q = P + mat2(cos(a), -sin(a), sin(a), cos(a)) * d + d * k * 0.35;
  // melts: ripples running out from each click, fading
  for (int i = 0; i < 4; i++) {
    vec3 m = uMelt[i];
    float age = t - m.z;
    if (m.z < 0.0 || age > 4.0) continue;
    vec2 M = m.xy * vec2(uRes.x / uRes.y, 1.0) * 2.3;
    vec2 e = q - M;
    float rr = length(e);
    float ring = exp(-pow((rr - age * 1.3) * 3.0, 2.0)) * (1.0 - age / 4.0);
    q += normalize(e + 1e-4) * ring * 0.35 + vec2(0.0, -1.0) * exp(-rr * rr) * (1.0 - age / 4.0) * 0.25;
  }
  float f = field(q, t) + split;
  // contour bands: blobs of ink, their edges lit
  // many thin rings, as a contour map: ink on black, each ring's crest lit white, its flanks in film colour
  float b = f * 20.0;
  float s = sin(b * 3.14159);
  float ink = smoothstep(0.05, 0.45, s);
  float crest = smoothstep(0.82, 0.99, s);
  vec3 c = film(f * 3.2 + t * 0.03 + uv.x * 0.2) * ink * 1.15;
  c = mix(c, vec3(1.0, 0.98, 0.95), crest * 0.85);
  c *= 0.35 + 0.85 * smoothstep(0.2, 0.7, f);
  return c;
}
void main() {
  float t = uT;
  vec2 uv = vUv;
  // the colour split, wider toward the edges (a lens)
  float ca = 0.0035 + 0.006 * length(uv - 0.5);
  vec3 c;
  c.r = look(uv, t, ca).r;
  c.g = look(uv, t, 0.0).g;
  c.b = look(uv, t, -ca).b;
  // scan lines, grain, a slow rolling band, the corners settled
  float y = gl_FragCoord.y;
  c *= 0.78 + 0.22 * step(1.0, mod(y, 3.0));
  c += (h(uv * uRes + fract(t) * 100.0) - 0.5) * 0.05;
  c *= 1.0 + 0.06 * exp(-pow(fract(uv.y * 0.6 - t * 0.07) * 7.0 - 3.5, 2.0));
  c *= 1.0 - 0.55 * smoothstep(0.45, 1.05, length((uv - 0.5) * vec2(1.25, 1.0)));
  o = vec4(c * uLive, 1.0);
}`

export function SignalField({ on }: { on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(on)
  live.current = on
  useEffect(() => {
    const c = ref.current!
    const gl = c.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!gl) return
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (import.meta.env.DEV && !gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('signal shader: ' + gl.getShaderInfoLog(s))
      return s
    }
    const pr = gl.createProgram()!
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS))
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(pr)
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return
    gl.useProgram(pr)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(pr, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(pr, n)
    const uRes = U('uRes'),
      uT = U('uT'),
      uPtr = U('uPtr'),
      uPtrK = U('uPtrK'),
      uMelt = U('uMelt'),
      uLive = U('uLive')
    const melts = new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1])
    let mi = 0
    const ptr = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, k: 0, tk: 0 }
    let t = 0,
      last = performance.now(),
      raf = 0,
      fade = 0
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const size = () => {
      // (a little under half the screen's pixels: the scan lines and grain hide it, and the GPU is loading the world)
      const k = Math.min(1, 0.55 * (devicePixelRatio || 1))
      c.width = Math.max(2, Math.round(c.clientWidth * k))
      c.height = Math.max(2, Math.round(c.clientHeight * k))
      gl.viewport(0, 0, c.width, c.height)
    }
    size()
    addEventListener('resize', size)
    const move = (e: PointerEvent) => {
      ptr.tx = e.clientX / innerWidth
      ptr.ty = 1 - e.clientY / innerHeight
      ptr.tk = 1
    }
    const down = (e: PointerEvent) => {
      melts.set([e.clientX / innerWidth, 1 - e.clientY / innerHeight, t], (mi++ % 4) * 3)
    }
    const leave = () => (ptr.tk = 0)
    addEventListener('pointermove', move)
    addEventListener('pointerdown', down)
    document.addEventListener('pointerleave', leave)
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      fade += ((live.current ? 1 : 0) - fade) * (1 - Math.exp(-dt * 3))
      if (fade < 0.002 && !live.current) return // (switched off: not drawn)
      if (!reduce) t += dt
      ptr.x += (ptr.tx - ptr.x) * (1 - Math.exp(-dt * 5))
      ptr.y += (ptr.ty - ptr.y) * (1 - Math.exp(-dt * 5))
      ptr.k += (ptr.tk - ptr.k) * (1 - Math.exp(-dt * 2))
      ptr.tk *= Math.exp(-dt * 0.35) // (it settles when the pointer rests)
      gl.uniform2f(uRes, c.width, c.height)
      gl.uniform1f(uT, t + 20)
      gl.uniform2f(uPtr, ptr.x, ptr.y)
      gl.uniform1f(uPtrK, ptr.k)
      gl.uniform3fv(
        uMelt,
        melts.map((v, i) => (i % 3 === 2 && v >= 0 ? v + 20 : v)),
      )
      gl.uniform1f(uLive, fade)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    raf = requestAnimationFrame(frame)
    const vis = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) {
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    }
    document.addEventListener('visibilitychange', vis)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', size)
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', down)
      document.removeEventListener('pointerleave', leave)
      document.removeEventListener('visibilitychange', vis)
      // (not lost on purpose: the same canvas hands back the same context, and React may run this again on it)
      gl.deleteProgram(pr)
      gl.deleteBuffer(buf)
    }
  }, [])
  return <canvas ref={ref} className={`start__signal${on ? ' is-on' : ''}`} aria-hidden />
}

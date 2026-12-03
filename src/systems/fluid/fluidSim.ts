/**
 * A real fluid under the phone site's fluid art (components/PortraitSite.tsx): stable fluids on the GPU, WebGL 2 —
 * advection, vorticity confinement, a pressure solve that keeps it incompressible, and walls at the edges of the
 * screen (the pressure solve reflects the flow there), so a push that reaches an edge rolls back off it as real
 * fluid does. A finger drags it, a tap bursts it, the scroll stirs it; the art reads its velocity (to warp the
 * flow) and its dye (to glow where it was touched).
 *
 * Velocity is kept in grid cells per second; the grid is square-celled, as tall as SIM cells. Needs half-float
 * render targets (EXT_color_buffer_float / _half_float); where they're missing, `createFluid` returns null and the
 * art runs as it did.
 */

const VS = `#version 300 es
in vec2 p;
uniform vec2 texel;
out vec2 vUv; out vec2 vL; out vec2 vR; out vec2 vT; out vec2 vB;
void main() {
  vUv = p * 0.5 + 0.5;
  vL = vUv - vec2(texel.x, 0.0); vR = vUv + vec2(texel.x, 0.0);
  vT = vUv + vec2(0.0, texel.y); vB = vUv - vec2(0.0, texel.y);
  gl_Position = vec4(p, 0.0, 1.0);
}`
const HEAD = `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
out vec4 o;
`
const ADVECT = HEAD + `uniform sampler2D uVel; uniform sampler2D uSrc; uniform vec2 texel; uniform float dt; uniform float diss;
void main() {
  vec2 coord = vUv - dt * texture(uVel, vUv).xy * texel;
  o = texture(uSrc, coord) / (1.0 + diss * dt);
}`
const DIVERGENCE = HEAD + `uniform sampler2D uVel;
void main() {
  float L = texture(uVel, vL).x, R = texture(uVel, vR).x, T = texture(uVel, vT).y, B = texture(uVel, vB).y;
  vec2 C = texture(uVel, vUv).xy;
  // walls: the flow into an edge is met by its mirror — it can't leave, it turns back
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`
const CURL = HEAD + `uniform sampler2D uVel;
void main() {
  float L = texture(uVel, vL).y, R = texture(uVel, vR).y, T = texture(uVel, vT).x, B = texture(uVel, vB).x;
  o = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`
const VORTICITY = HEAD + `uniform sampler2D uVel; uniform sampler2D uCurl; uniform float curl; uniform float dt;
void main() {
  float L = texture(uCurl, vL).x, R = texture(uCurl, vR).x, T = texture(uCurl, vT).x, B = texture(uCurl, vB).x, C = texture(uCurl, vUv).x;
  vec2 f = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  f /= length(f) + 1e-4;
  f *= curl * C;
  f.y *= -1.0;
  vec2 v = texture(uVel, vUv).xy + f * dt;
  o = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`
const PRESSURE = HEAD + `uniform sampler2D uP; uniform sampler2D uDiv;
void main() {
  float L = texture(uP, vL).x, R = texture(uP, vR).x, T = texture(uP, vT).x, B = texture(uP, vB).x;
  o = vec4((L + R + B + T - texture(uDiv, vUv).x) * 0.25, 0.0, 0.0, 1.0);
}`
const GRADIENT = HEAD + `uniform sampler2D uP; uniform sampler2D uVel;
void main() {
  float L = texture(uP, vL).x, R = texture(uP, vR).x, T = texture(uP, vT).x, B = texture(uP, vB).x;
  vec2 v = texture(uVel, vUv).xy - vec2(R - L, T - B);
  o = vec4(v, 0.0, 1.0);
}`
const SCALE = HEAD + `uniform sampler2D uSrc; uniform float k;
void main() { o = texture(uSrc, vUv) * k; }`
const OFFSET = HEAD + `uniform sampler2D uVel; uniform sampler2D uSrc; uniform vec2 texel; uniform float dt; uniform float relax;
void main() {
  vec2 v = texture(uVel, vUv).xy * texel; // (uv per second)
  vec2 off = texture(uSrc, vUv - dt * v).xy;
  off = off * exp(-relax * dt) + v * dt;
  o = vec4(clamp(off, vec2(-0.7), vec2(0.7)), 0.0, 1.0);
}`
const SPLAT = HEAD + `uniform sampler2D uSrc; uniform vec2 point; uniform vec3 value; uniform float radius; uniform float aspect;
void main() {
  vec2 d = vUv - point; d.x *= aspect;
  o = vec4(texture(uSrc, vUv).xyz + value * exp(-dot(d, d) / radius), 1.0);
}`

type Target = { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number }
type Double = { read: Target; write: Target; swap(): void; w: number; h: number }

export interface Fluid {
  /** advance by dt seconds */
  step(dt: number): void
  /** push the fluid at (x, y) (0..1, y up) with a velocity in screen-heights per second, and add some dye */
  splat(x: number, y: number, vx: number, vy: number, radius: number, dye: number): void
  /** bind the velocity, dye and carried-offset fields to texture units */
  bind(velUnit: number, dyeUnit: number, offUnit: number): void
  resize(aspect: number): void
}

export function createFluid(gl: WebGL2RenderingContext, quad: () => void): Fluid | null {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null
  // (sized for a phone's GPU: the sim is cheap next to the art drawn over it)
  const SIM = 112
  const DYE = 192
  const compile = (fs: string) => {
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('[fluidSim]', gl.getShaderInfoLog(s))
      return s
    }
    const p = gl.createProgram()!
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VS))
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs))
    gl.bindAttribLocation(p, 0, 'p')
    gl.linkProgram(p)
    const u: Record<string, WebGLUniformLocation | null> = {}
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i)!
      u[info.name] = gl.getUniformLocation(p, info.name)
    }
    return { p, u }
  }
  const P = {
    advect: compile(ADVECT),
    div: compile(DIVERGENCE),
    curl: compile(CURL),
    vort: compile(VORTICITY),
    pres: compile(PRESSURE),
    grad: compile(GRADIENT),
    scale: compile(SCALE),
    splat: compile(SPLAT),
    offset: compile(OFFSET),
  }
  const target = (w: number, h: number, channels: 'rg' | 'r' | 'rgba'): Target => {
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const [ifmt, fmt] = channels === 'r' ? [gl.R16F, gl.RED] : channels === 'rg' ? [gl.RG16F, gl.RG] : [gl.RGBA16F, gl.RGBA]
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, gl.HALF_FLOAT, null)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { tex, fb, w, h }
  }
  const double = (w: number, h: number, ch: 'rg' | 'r' | 'rgba'): Double => {
    const d: Double = {
      read: target(w, h, ch),
      write: target(w, h, ch),
      w,
      h,
      swap() {
        const t = d.read
        d.read = d.write
        d.write = t
      },
    }
    return d
  }
  let vel!: Double, dye!: Double, pres!: Double, off!: Double, div!: Target, curl!: Target
  let aspect = 1
  const make = (asp: number) => {
    aspect = asp
    const sw = Math.max(16, Math.round(SIM * asp)),
      dw = Math.max(32, Math.round(DYE * asp))
    vel = double(sw, SIM, 'rg')
    pres = double(sw, SIM, 'r')
    div = target(sw, SIM, 'r')
    curl = target(sw, SIM, 'r')
    dye = double(dw, DYE, 'r')
    off = double(sw, SIM, 'rg')
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  make(0.5)

  // run one pass into a target, its inputs bound to units 0, 1, …
  const pass = (prog: { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }, out: Target, texel: [number, number], inputs: [string, WebGLTexture][], set?: () => void) => {
    gl.useProgram(prog.p)
    gl.uniform2f(prog.u.texel, texel[0], texel[1])
    inputs.forEach(([name, tex], i) => {
      gl.activeTexture(gl.TEXTURE0 + 12 + i)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.uniform1i(prog.u[name], 12 + i)
    })
    set?.()
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb)
    gl.viewport(0, 0, out.w, out.h)
    quad()
  }

  const splats: [number, number, number, number, number, number][] = []

  function step(dtIn: number) {
    const dt = Math.min(dtIn, 1 / 30)
    gl.disable(gl.BLEND)
    const vt: [number, number] = [1 / vel.w, 1 / vel.h]
    // the touches and pushes since the last step
    for (const [x, y, vx, vy, r, dd] of splats) {
      pass(P.splat, vel.write, vt, [['uSrc', vel.read.tex]], () => {
        gl.uniform2f(P.splat.u.point, x, y)
        // (screen-heights per second to cells per second)
        gl.uniform3f(P.splat.u.value, vx * vel.h, vy * vel.h, 0)
        gl.uniform1f(P.splat.u.radius, r)
        gl.uniform1f(P.splat.u.aspect, aspect)
      })
      vel.swap()
      if (dd > 0) {
        pass(P.splat, dye.write, [1 / dye.w, 1 / dye.h], [['uSrc', dye.read.tex]], () => {
          gl.uniform2f(P.splat.u.point, x, y)
          gl.uniform3f(P.splat.u.value, dd, 0, 0)
          gl.uniform1f(P.splat.u.radius, r * 1.4)
          gl.uniform1f(P.splat.u.aspect, aspect)
        })
        dye.swap()
      }
    }
    splats.length = 0
    // swirl kept alive (vorticity confinement), then made incompressible against the walls
    pass(P.curl, curl, vt, [['uVel', vel.read.tex]])
    pass(P.vort, vel.write, vt, [['uVel', vel.read.tex], ['uCurl', curl.tex]], () => {
      gl.uniform1f(P.vort.u.curl, 18)
      gl.uniform1f(P.vort.u.dt, dt)
    })
    vel.swap()
    pass(P.div, div, vt, [['uVel', vel.read.tex]])
    pass(P.scale, pres.write, vt, [['uSrc', pres.read.tex]], () => gl.uniform1f(P.scale.u.k, 0.8))
    pres.swap()
    for (let i = 0; i < 14; i++) {
      pass(P.pres, pres.write, vt, [['uP', pres.read.tex], ['uDiv', div.tex]])
      pres.swap()
    }
    pass(P.grad, vel.write, vt, [['uP', pres.read.tex], ['uVel', vel.read.tex]])
    vel.swap()
    // carried along by itself, slowly settling; the dye carried and fading
    pass(P.advect, vel.write, vt, [['uVel', vel.read.tex], ['uSrc', vel.read.tex]], () => {
      gl.uniform1f(P.advect.u.dt, dt)
      gl.uniform1f(P.advect.u.diss, 0.22)
    })
    vel.swap()
    pass(P.advect, dye.write, vt, [['uVel', vel.read.tex], ['uSrc', dye.read.tex]], () => {
      gl.uniform1f(P.advect.u.dt, dt)
      gl.uniform1f(P.advect.u.diss, 0.4)
    })
    dye.swap()
    // where the art has been carried to: it keeps the motion (it doesn't snap back when the flow slows), settling
    // home over a few seconds
    pass(P.offset, off.write, vt, [['uVel', vel.read.tex], ['uSrc', off.read.tex]], () => {
      gl.uniform1f(P.offset.u.dt, dt)
      gl.uniform1f(P.offset.u.relax, 0.3)
    })
    off.swap()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  return {
    step,
    splat(x, y, vx, vy, radius, d) {
      if (splats.length < 24) splats.push([x, y, vx, vy, radius, d])
    },
    bind(velUnit, dyeUnit, offUnit) {
      gl.activeTexture(gl.TEXTURE0 + offUnit)
      gl.bindTexture(gl.TEXTURE_2D, off.read.tex)
      gl.activeTexture(gl.TEXTURE0 + velUnit)
      gl.bindTexture(gl.TEXTURE_2D, vel.read.tex)
      gl.activeTexture(gl.TEXTURE0 + dyeUnit)
      gl.bindTexture(gl.TEXTURE_2D, dye.read.tex)
    },
    resize(asp) {
      if (Math.abs(asp - aspect) > 0.01) make(asp)
    },
  }
}

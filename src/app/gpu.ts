import * as THREE from 'three'
import { flag } from '../stores/profileFlags'

/**
 * Which GPU the browser gave us, read once at start. The canvas always asks for the high-performance GPU
 * (powerPreference); whether a laptop with two GPUs grants it is the operating system's choice per
 * browser (docs/PERFORMANCE.md shows how to set it on Windows). Whatever we get decides the default
 * quality: a dedicated GPU renders the high preset at up to 2× pixel density; integrated graphics the
 * medium preset at up to 1.5×. Dynamic resolution then holds 60 FPS either way.
 */
const phone = () => flag('mobile') || (matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches)
function detect() {
  if (typeof document === 'undefined') return { renderer: '', dedicated: false, mobile: false, webgl2: false }
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' })
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    const renderer = (ext ? gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER)) as string
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    // (Apple Silicon — "Apple M1…M4", or Safari's plain "Apple GPU" on a Mac — is as strong as a dedicated card here)
    const dedicated =
      (/nvidia|geforce|quadro|rtx|gtx|radeon (rx|pro)|amd radeon(?! graphics)|arc a\d|apple m\d|apple gpu/i.test(renderer) && !/intel.*(uhd|iris|hd graphics)/i.test(renderer)) &&
      !flag('igpu')
    // Phones and tablets: the integrated profile, lightened further (a smaller picture, a simpler lens, coarser far ground).
    const mobile = phone()
    return { renderer, dedicated: dedicated && !mobile, mobile, webgl2: !!gl }
  } catch {
    return { renderer: '', dedicated: false, mobile: false, webgl2: false }
  }
}

export const GPU = detect()
/**
 * Anisotropic filtering for every texture (owner, 2026-12-14: "high texture quality"): the ground and the models seen
 * at a slant — nearly everything on a driving game's screen — stay sharp instead of blurring into their smaller mips.
 * The most a dedicated card offers (three clamps 16 to it); 8 on integrated graphics, 4 on phones. Set as three's
 * default before any texture is made, so the models' own (glTF) textures get it too — they came with none.
 */
export const ANISO = GPU.dedicated ? 16 : GPU.mobile ? 4 : 8
THREE.Texture.DEFAULT_ANISOTROPY = ANISO
if (typeof console !== 'undefined' && GPU.renderer) console.info(`[moon_poto] GPU: ${GPU.renderer} (${GPU.dedicated ? 'dedicated' : GPU.mobile ? 'mobile' : 'integrated'})`)

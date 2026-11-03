import { useEffect, useRef, useState } from 'react'
import { dashTarget, devStats } from '../app/devStats'
import { GPU } from '../app/gpu'
import { pipeline } from '../app/pipelineState'
import { flag } from '../stores/profileFlags'

/**
 * The developer dashboard (F3, or ?x=dash): what the game is doing, measured. FPS (now, average, worst
 * second, 1% low), frame time, the main thread's rendering time, the GPU's time (timer queries, where the
 * browser has them), the JS heap (Chromium only), draw calls and triangles of the scene pass, objects,
 * geometries, textures and shader programs, the loading time, WebGL and renderer information, the
 * resolution held, and FPS over the last two minutes. Anything the browser can't measure (CPU and GPU
 * utilisation, VRAM) says so instead of guessing.
 */
type Row = [string, string]
const NA = 'unavailable'

function measure(): { rows: Row[]; history: number[] } {
  const f = devStats.frames
  const gl = dashTarget.gl
  const n = f.length
  const avgMs = n ? f.reduce((a, b) => a + b, 0) / n : 0
  const sorted = [...f].sort((a, b) => b - a)
  const low1 = n ? sorted[Math.max(0, Math.floor(n * 0.01) - 1)] : 0
  const last = devStats.history
  const now = last.length ? last[last.length - 1] : n ? 1000 / avgMs : 0
  const avg = last.length ? last.reduce((a, b) => a + b, 0) / last.length : now
  const min = last.length ? Math.min(...last) : now
  const gpu = (window as unknown as { __gpu?: Record<string, number> }).__gpu
  const gpuMs = gpu && gpu.scene !== undefined ? gpu.scene + (gpu.blit ?? 0) : null
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory
  let objects = 0
  dashTarget.scene?.traverse(() => void objects++)
  const ctx = gl?.getContext() as WebGL2RenderingContext | undefined
  const ext = (name: string) => (ctx?.getExtension(name) ? 'yes' : 'no')
  const W = gl?.domElement.width ?? 0,
    H = gl?.domElement.height ?? 0
  const rows: Row[] = [
    ['FPS (now / avg 2 min / worst s)', `${now.toFixed(0)} / ${avg.toFixed(0)} / ${min.toFixed(0)}`],
    ['Frame time (avg / 1% low)', `${avgMs.toFixed(1)} / ${low1.toFixed(1)} ms`],
    ['Rendering, main thread', `${devStats.renderCpuMs.toFixed(1)} ms`],
    ['GPU time (scene + upscale)', gpuMs !== null ? `${gpuMs.toFixed(1)} ms` : `${NA} (no timer queries)`],
    ['CPU / GPU utilisation, VRAM', `${NA} (browsers don't expose them)`],
    ['JS heap', mem ? `${(mem.usedJSHeapSize / 1e6).toFixed(0)} / ${(mem.jsHeapSizeLimit / 1e6).toFixed(0)} MB` : `${NA} (Chromium only)`],
    ['Draw calls (scene pass)', `${devStats.calls}`],
    ['Triangles (scene pass)', `${(devStats.triangles / 1e6).toFixed(2)} M`],
    ['Objects in the scene', `${objects}`],
    ['Geometries / textures', gl ? `${gl.info.memory.geometries} / ${gl.info.memory.textures}` : NA],
    ['Shader programs', gl ? `${gl.info.programs?.length ?? NA}` : NA],
    ['Loading time', devStats.loadSeconds !== null ? `${devStats.loadSeconds.toFixed(1)} s` : 'loading…'],
    ['Resolution (canvas × scale)', `${W}×${H} × ${(pipeline.scale * 100).toFixed(0)}%`],
    ['MSAA', pipeline.msaa ? `${pipeline.msaa}×` : 'off'],
    ['WebGL', ctx ? `WebGL ${ctx instanceof WebGL2RenderingContext ? 2 : 1}, max texture ${ctx.getParameter(ctx.MAX_TEXTURE_SIZE)}` : NA],
    ['multi-draw / timer queries', `${ext('WEBGL_multi_draw')} / ${ext('EXT_disjoint_timer_query_webgl2')}`],
    ['GPU', `${GPU.renderer || NA} (${GPU.dedicated ? 'dedicated' : 'integrated'})`],
  ]
  return { rows, history: [...devStats.history] }
}

export function DevDashboard() {
  const [open, setOpen] = useState(flag('dash'))
  const [data, setData] = useState<{ rows: Row[]; history: number[] }>({ rows: [], history: [] })
  const graph = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'F3') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (!open) return
    const tick = () => setData(measure())
    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [open])
  useEffect(() => {
    const c = graph.current
    if (!c || !open) return
    const g = c.getContext('2d')!
    const w = c.width,
      h = c.height
    g.clearRect(0, 0, w, h)
    // 60 and 30 FPS guides, then the last two minutes.
    const y = (fps: number) => h - (Math.min(fps, 150) / 150) * h
    g.strokeStyle = 'rgba(255,255,255,0.18)'
    for (const f of [30, 60, 120]) {
      g.beginPath()
      g.moveTo(0, y(f))
      g.lineTo(w, y(f))
      g.stroke()
    }
    g.strokeStyle = '#52d1ff'
    g.lineWidth = 1.5
    g.beginPath()
    data.history.forEach((f, i) => {
      const x = (i / 119) * w
      if (i) g.lineTo(x, y(f))
      else g.moveTo(x, y(f))
    })
    g.stroke()
  }, [data, open])
  if (!open) return null
  return (
    <aside className="dash" aria-label="Developer dashboard">
      <header className="dash__head">
        Developer dashboard <kbd>F3</kbd>
      </header>
      <table>
        <tbody>
          {data.rows.map(([k, v]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <canvas ref={graph} width={300} height={70} aria-label="FPS over the last two minutes (lines at 30, 60, 120)" />
    </aside>
  )
}

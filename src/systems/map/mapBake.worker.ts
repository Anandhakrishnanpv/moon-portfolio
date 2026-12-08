/// <reference lib="webworker" />
// (the handler is set before the ground loads — it waits for NASA's elevation model, terrain/heightfield.ts —
// so a message sent meanwhile is queued here, not lost)
const ready = import('../../experience/terrain/heightfield')

/**
 * The pause map's picture (components/PauseMap.tsx), baked off the main thread: the ground out to
 * `radius` metres from the landing point on the "chart" (an azimuthal map round it, as the stations are
 * laid out: content/stations.ts), `size` pixels square — slope-shaded from the north-west as on a printed
 * map, lower ground darker, a faint contour every 4 m. Posted back as RGBA bytes (transferred).
 */
export interface MapBakeRequest {
  radius: number
  size: number
}

self.onmessage = async (e: MessageEvent<MapBakeRequest>) => {
  const { heightAtDir, PLANET_R } = await ready
  const { radius, size } = e.data
  const n = size + 1
  const px = (2 * radius) / size
  const H = new Float32Array(n * n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -radius + i * px,
        z = -radius + j * px
      const d = Math.hypot(x, z)
      const a = Math.min(d, PLANET_R * Math.PI - 1e-3) / PLANET_R
      const s = d < 1e-9 ? 0 : Math.sin(a) / d
      H[j * n + i] = heightAtDir(x * s, Math.cos(a), z * s, 1.5)
    }
  const out = new Uint8ClampedArray(size * size * 4)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const h = H[j * n + i]
      const nx = -(H[j * n + i + 1] - h) / px,
        nz = -(H[(j + 1) * n + i] - h) / px
      const shade = (nx * -0.6 + nz * -0.6 + 0.55) / Math.sqrt(nx * nx + nz * nz + 1)
      const contour = Math.abs(((((h / 2) % 2) + 2) % 2) - 1) > 0.94 ? 1 : 0
      const base = 0.22 + 0.03 * Math.max(-8, Math.min(14, h))
      const l = Math.max(0, Math.min(1, base + shade * 0.34 + contour * 0.06))
      // The far side, past the edge of the round world on this chart: fades to the map's background.
      const r = Math.hypot(-radius + i * px, -radius + j * px)
      const edge = Math.max(0, Math.min(1, (PLANET_R * Math.PI - r) / 30))
      const o = (j * size + i) * 4
      out[o] = (26 + l * 136) * edge + 10 * (1 - edge)
      out[o + 1] = (31 + l * 142) * edge + 12 * (1 - edge)
      out[o + 2] = (42 + l * 156) * edge + 18 * (1 - edge)
      out[o + 3] = 255
    }
  ;(self as unknown as Worker).postMessage(out, [out.buffer])
}

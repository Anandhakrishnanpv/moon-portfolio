// Builds the owner's dotted figure for the Heart Hall from the point cloud of the owner's earlier project
// (space_xp, the ORBIT About page: public/models/man.pts, baked there from "3d model/black outfit man 3d model.glb").
// Usage: node scripts/figure-build.mjs <man.pts> public/models/figure/owner-dots.bin [points=70000]
// Out: uint32 n, then n × int16 xyz (the figure's bounds mapped to ±32767 on its height: y 0..1 from the feet,
// x and z centred, same scale), then n × uint8 tone (0 cool … 1 warm), then n × uint8 brightness.
import { readFileSync, writeFileSync } from 'node:fs'

const [input, output, want = '70000'] = process.argv.slice(2)
const buf = readFileSync(input)
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
const n = dv.getUint32(4, true)
const min = [0, 1, 2].map((a) => dv.getFloat32(8 + a * 4, true))
const max = [0, 1, 2].map((a) => dv.getFloat32(20 + a * 4, true))
const q = new Uint16Array(buf.buffer.slice(buf.byteOffset + 32, buf.byteOffset + 32 + n * 6))
const rgb = buf.subarray(32 + n * 6, 32 + n * 9)
const shade = buf.subarray(32 + n * 9, 32 + n * 10)
const m = Math.min(n, Number(want))
const h = max[1] - min[1]
const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2
const out = Buffer.alloc(4 + m * 8)
out.writeUInt32LE(m, 0)
const step = n / m
for (let k = 0; k < m; k++) {
  const j = Math.floor(k * step) // (the cloud is stored in surface order: an even spread)
  const p = [0, 1, 2].map((a) => min[a] + (q[j * 3 + a] / 65535) * (max[a] - min[a]))
  const v = [(p[0] - cx) / h, (p[1] - min[1]) / h, (p[2] - cz) / h]
  for (let a = 0; a < 3; a++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v[a])) * 32767), 4 + (k * 3 + a) * 2)
  const r = rgb[j * 3], g = rgb[j * 3 + 1], b = rgb[j * 3 + 2]
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  const warm = (r - b) / 255
  // (as on the About page: greys and whites stay white, skin goes warm, the dark outfit cool — and still glows)
  const tone = Math.max(0.04, Math.min(0.96, 0.5 + warm * 1.6 - (lum < 0.18 ? 0.3 : 0)))
  const bright = Math.min(1.35, 0.32 + (shade[j] / 255) * 0.95 + lum * 0.25) / 1.35
  out[4 + m * 6 + k] = Math.round(tone * 255)
  out[4 + m * 7 + k] = Math.round(bright * 255)
}
writeFileSync(output, out)
console.log(`${input}: ${n} points → ${m}, ${(out.length / 1e6).toFixed(2)} MB; bounds ${min.map((v) => v.toFixed(3))} … ${max.map((v) => v.toFixed(3))}`)

// Build the web rover from the supplied model (references/rover/rover-source.glb, never modified):
//   1. weld duplicate vertices, 2. simplify each part with meshoptimizer — the triangle budget depends on
//   the part's size on screen, the error bound keeps every silhouette — 3. quantize and meshopt-compress.
// Geometry and part names are preserved; parts are only simplified. Output: public/models/rover/rover.glb.
// With `shadow`, a coarse copy for casting the rover's shadow (same parts, ~1% error):
// public/models/rover/rover-shadow.glb.
// Usage: node scripts/rover-build.mjs [targetTriangles=380000] [shadow]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { getBounds } from '@gltf-transform/core'
import { weld, quantize, prune, dedup, simplifyPrimitive } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import { statSync } from 'node:fs'

const shadow = process.argv[3] === 'shadow'
const target = Number(process.argv[2] || (shadow ? 30000 : 380000))
// Triangles every part keeps at least, and the error allowed (relative to the model's 1-unit size: 0.002
// is 5.6 mm on the 2.8 m rover — invisible at driving distance; the full-detail build used 0.0008 / 1200).
const minPart = shadow ? 40 : target >= 400000 ? 1200 : 500
const maxError = shadow ? 0.01 : target >= 400000 ? 0.0008 : Number(process.env.ROVER_ERROR || 0.002)
const out = shadow ? 'public/models/rover/rover-shadow.glb' : 'public/models/rover/rover.glb'
await MeshoptSimplifier.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read('references/rover/rover-source.glb')
const root = doc.getRoot()

await doc.transform(weld())
let total = 0
const parts = []
for (const node of root.listNodes()) {
  const mesh = node.getMesh()
  if (!mesh) continue
  const t = mesh.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0)
  total += t
  parts.push({ mesh, t })
}
const ratio = Math.min(1, target / total)
console.log('source triangles', Math.round(total), 'target', target, 'ratio', ratio.toFixed(3))
// Each part keeps at least `minPart` triangles (small parts stay round), the rest scale with the global ratio.
for (const { mesh, t } of parts) {
  const r = Math.max(Math.min(t, minPart), t * ratio) / t
  if (r >= 0.98) continue
  for (const prim of mesh.listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: r, error: maxError, lockBorder: false })
}
await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10 }))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
let after = 0
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) after += (p.getIndices()?.getCount() ?? 0) / 3
await io.write(out, doc)
console.log('triangles after', Math.round(after), 'bounds', getBounds(root.getDefaultScene()).max, 'size MB', (statSync(out).size / 1e6).toFixed(2))

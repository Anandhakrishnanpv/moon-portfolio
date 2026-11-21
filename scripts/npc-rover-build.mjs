// Build the NPC rover (the Perseverance-style "robotic rover" model, references/rover/robotic-rover-source.glb,
// never modified) for the web: weld, simplify each part with meshoptimizer to a triangle budget (each part
// keeps a minimum so small parts stay round; the error bound keeps silhouettes), quantize, meshopt-compress.
// Part names (tripo_part_N) are kept: experience/npc/npcRoverParts.ts classifies them by number.
// Output: public/models/npc/perseverance.glb; with `shadow`, a coarse copy (~14k triangles, 1% error) that only
// casts its shadow: public/models/npc/perseverance-shadow.glb.
// Usage: node scripts/npc-rover-build.mjs [targetTriangles=170000] [shadow]
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { weld, quantize, prune, dedup, simplifyPrimitive } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import { statSync } from 'node:fs'

const shadow = process.argv[3] === 'shadow'
const target = Number(process.argv[2] || (shadow ? 14000 : 170000))
const out = shadow ? 'public/models/npc/perseverance-shadow.glb' : 'public/models/npc/perseverance.glb'
await MeshoptSimplifier.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read('references/rover/robotic-rover-source.glb')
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
for (const { mesh, t } of parts) {
  const r = Math.max(Math.min(t, shadow ? 30 : 300), t * ratio) / t
  if (r >= 0.98) continue
  for (const prim of mesh.listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: r, error: shadow ? 0.01 : 0.003, lockBorder: false })
}
// (no texture: drop the UVs the generator left, and its single material is replaced at runtime)
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  p.setAttribute('TEXCOORD_0', null)
  if (shadow) p.setAttribute('NORMAL', null)
}
await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10 }))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
let after = 0
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) after += (p.getIndices()?.getCount() ?? 0) / 3
await io.write(out, doc)
console.log('triangles after', Math.round(after), 'bounds', getBounds(root.getDefaultScene()).max, 'size MB', (statSync(out).size / 1e6).toFixed(2))

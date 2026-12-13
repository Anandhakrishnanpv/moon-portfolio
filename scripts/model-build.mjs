// Builds a web copy of a supplied model: weld, simplify each part (error-bounded), keep part names,
// resize textures to WebP, quantise and meshopt-compress. The source is never modified.
// Usage: node scripts/model-build.mjs <in.glb> <out.glb> <targetTriangles> [textureSize=2048] [maxError=0.002] [minPart=300]
// (minPart: the fewest triangles a part is simplified to; 0 for a far LOD; textureSize 0 drops the textures)
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { weld, quantize, prune, dedup, simplifyPrimitive, textureCompress } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { statSync } from 'node:fs'

const [input, output, targetArg, texArg, errArg, minArg] = process.argv.slice(2)
const target = Number(targetArg), texSize = Number(texArg ?? 2048), maxError = Number(errArg || 0.002), minPart = Number(minArg ?? 300)
await MeshoptSimplifier.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(input)
const root = doc.getRoot()
await doc.transform(weld())
const parts = []
let total = 0
for (const mesh of root.listMeshes()) {
  const t = mesh.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0)
  total += t
  parts.push({ mesh, t })
}
const ratio = Math.min(1, target / total)
for (const { mesh, t } of parts) {
  const r = Math.max(Math.min(t, minPart), t * ratio) / t
  if (r >= 0.98) continue
  for (const prim of mesh.listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: r, error: maxError, lockBorder: false })
}
// (no textures: the materials are the app's own, so the source's material extensions go too — three can't read some)
if (texSize === 0) {
  for (const t of root.listTextures()) t.dispose()
  for (const e of root.listExtensionsUsed()) if (e.extensionName.startsWith('KHR_materials_')) e.dispose()
}
else if (root.listTextures().length) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texSize, texSize], quality: 88 }))
await doc.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
let after = 0
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) after += (p.getIndices()?.getCount() ?? 0) / 3
await io.write(output, doc)
console.log(`${input}: ${Math.round(total)} → ${Math.round(after)} triangles, ${(statSync(output).size / 1e6).toFixed(2)} MB`)

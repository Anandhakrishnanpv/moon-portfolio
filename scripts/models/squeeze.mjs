// Shrinks the game's glTF models in place (run once after a model changes; the originals are in git history):
//   node scripts/models/squeeze.mjs <file.glb> [--simplify 0.3] [--textures 1024]
// Re-encodes the geometry with meshopt at its highest level (octahedral normals, quantised attributes) and, if
// asked, simplifies it (meshopt's simplifier, borders locked) and resizes its textures to WebP.
// 2026-12-11: rover 1.82 → 1.24 MB, Perseverance 1.72 → 1.18 MB, astronaut 1.07 → 0.72 MB; the lander, a
// landmark seen from metres away, 120k → 36k triangles and 2048² → 1024² textures: 1.95 → 0.54 MB.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, weld, textureCompress, prune, dequantize, compactPrimitive } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { statSync } from 'node:fs'

const args = process.argv.slice(2)
const file = args[0]
const opt = (k) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : 0)
const ratio = opt('--simplify')
const texSize = opt('--textures')
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const before = statSync(file).size
const doc = await io.read(file)
const steps = [prune()]
if (ratio) {
  steps.push(dequantize(), weld(), (d) => {
    // (meshopt's simplifier called directly: gltf-transform's simplify() expects a newer meshoptimizer)
    for (const m of d.getRoot().listMeshes())
      for (const p of m.listPrimitives()) {
        const idx = p.getIndices()
        const ia = new Uint32Array(idx.getArray())
        const target = Math.floor((ia.length / 3) * ratio) * 3
        const [out] = MeshoptSimplifier.simplify(ia, p.getAttribute('POSITION').getArray(), 3, target, 0.004, ['LockBorder'])
        idx.setArray(out)
        compactPrimitive(p)
      }
  })
}
if (texSize) steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texSize, texSize], quality: 82 }))
steps.push(meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await doc.transform(...steps)
await io.write(file, doc)
console.log(file, `${(before / 1048576).toFixed(2)} → ${(statSync(file).size / 1048576).toFixed(2)} MB`)

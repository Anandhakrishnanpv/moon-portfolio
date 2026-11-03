// Lists a model's parts: index, triangles, centre and size (world space). Usage: node scripts/model-parts.mjs <file.glb>
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(process.argv[2])
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh()
  if (!mesh) continue
  const m = node.getWorldMatrix()
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  let tris = 0
  for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION'), el = []
    tris += (p.getIndices()?.getCount() ?? a.getCount()) / 3
    for (let i = 0; i < a.getCount(); i += 7) {
      a.getElement(i, el)
      const w = [0, 1, 2].map((k) => m[k] * el[0] + m[4 + k] * el[1] + m[8 + k] * el[2] + m[12 + k])
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]) }
    }
  }
  const c = lo.map((v, k) => ((v + hi[k]) / 2).toFixed(3)), s = lo.map((v, k) => (hi[k] - v).toFixed(3))
  console.log(node.getName().padEnd(18), String(Math.round(tris)).padStart(7), 'c', c.join(' '), ' s', s.join(' '))
}

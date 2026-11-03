// Inspect the supplied rover GLB: every mesh, its size, place, triangle count and attributes.
// Usage: node scripts/rover-inspect.mjs [path] — prints a table and writes docs/rover-inspection.json.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { getBounds } from '@gltf-transform/core'
import { writeFileSync } from 'node:fs'

const src = process.argv[2] || 'references/rover/rover-source.glb'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(src)
const root = doc.getRoot()
const scene = root.getDefaultScene() || root.listScenes()[0]
const sb = getBounds(scene)
console.log('scene bounds', sb.min.map((v) => v.toFixed(3)), sb.max.map((v) => v.toFixed(3)))
console.log('materials', root.listMaterials().length, 'textures', root.listTextures().length, 'meshes', root.listMeshes().length, 'nodes', root.listNodes().length)
const rows = []
let tris = 0
for (const node of root.listNodes()) {
  const mesh = node.getMesh()
  if (!mesh) continue
  const b = getBounds(node)
  let t = 0, verts = 0
  const attrs = new Set()
  for (const p of mesh.listPrimitives()) {
    const idx = p.getIndices()
    const pos = p.getAttribute('POSITION')
    verts += pos.getCount()
    t += (idx ? idx.getCount() : pos.getCount()) / 3
    for (const s of p.listSemantics()) attrs.add(s)
    const m = p.getMaterial()
    if (m) attrs.add('mat:' + m.getName() + ':' + m.getBaseColorFactor().map((v) => v.toFixed(2)).join(',') + (m.getBaseColorTexture() ? ':tex' : ''))
  }
  tris += t
  const c = b.min.map((v, i) => (v + b.max[i]) / 2), s = b.max.map((v, i) => v - b.min[i])
  rows.push({ name: node.getName(), tris: Math.round(t), verts, center: c.map((v) => +v.toFixed(3)), size: s.map((v) => +v.toFixed(3)), attrs: [...attrs] })
}
console.log('total triangles', Math.round(tris))
for (const r of rows) console.log(r.name.padEnd(16), String(r.tris).padStart(8), 'c', r.center.join(' ').padEnd(26), 's', r.size.join(' ').padEnd(24), r.attrs.join(' '))
writeFileSync('docs/rover-inspection.json', JSON.stringify({ src, bounds: sb, tris: Math.round(tris), parts: rows }, null, 1))

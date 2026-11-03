// Measures the rover's mechanical axes from its geometry (for the rig in Rover.tsx): where the dish
// stalk and the camera mast end, and how the dish assembly is stacked along its axis.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read('public/models/rover/rover.glb')
const parts = new Map()
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh()
  if (!mesh) continue
  const id = Number(node.getName().replace(/\D+/g, ''))
  const m = node.getWorldMatrix()
  const pts = []
  for (const prim of mesh.listPrimitives()) {
    const a = prim.getAttribute('POSITION'), el = []
    for (let i = 0; i < a.getCount(); i++) {
      a.getElement(i, el)
      const [x, y, z] = el
      pts.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]])
    }
  }
  parts.set(id, pts)
}
const r3 = (v) => v.map((x) => +x.toFixed(4))
const top = (id, frac) => {
  const p = parts.get(id), ys = p.map((v) => v[1]), hi = Math.max(...ys), lo = Math.min(...ys)
  const sel = p.filter((v) => v[1] > hi - (hi - lo) * frac)
  return { centre: r3([sel.reduce((s, v) => s + v[0], 0) / sel.length, hi, sel.reduce((s, v) => s + v[2], 0) / sel.length]), n: sel.length }
}
const bottom = (id, frac) => {
  const p = parts.get(id), ys = p.map((v) => v[1]), hi = Math.max(...ys), lo = Math.min(...ys)
  const sel = p.filter((v) => v[1] < lo + (hi - lo) * frac)
  return { centre: r3([sel.reduce((s, v) => s + v[0], 0) / sel.length, lo, sel.reduce((s, v) => s + v[2], 0) / sel.length]), n: sel.length }
}
console.log('dish stalk (12) top', top(12, 0.05))
console.log('dish (0) bottom', bottom(0, 0.06))
// Dish assembly profile along its height, near its axis: radius of vertices per height slice.
const p0 = parts.get(0), axis = bottom(0, 0.06).centre
for (let y = 0.374; y < 0.52; y += 0.01) {
  const s = p0.filter((v) => v[1] >= y && v[1] < y + 0.01)
  if (!s.length) continue
  const rmax = Math.max(...s.map((v) => Math.hypot(v[0] - axis[0], v[2] - axis[2])))
  console.log('  dish y', y.toFixed(3), 'n', s.length, 'rmax', rmax.toFixed(3))
}
console.log('mast pan unit (28) bottom', bottom(28, 0.08))
console.log('camera head (40) bottom', bottom(40, 0.1), 'top', top(40, 0.1))
for (const id of [70, 71, 36, 51, 78, 76]) {
  const p = parts.get(id)
  console.log('arm', id, 'n', p.length)
}

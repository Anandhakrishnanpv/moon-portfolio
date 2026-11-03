// Prints a glTF's structure: meshes (triangles, bounds), skins, joints, animations, materials, textures.
// Usage: node scripts/model-inspect.mjs <file.glb>
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(process.argv[2])
const root = doc.getRoot()
let tris = 0
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3
console.log('meshes', root.listMeshes().length, 'nodes', root.listNodes().length, 'triangles', Math.round(tris))
console.log('bounds', JSON.stringify(getBounds(root.getDefaultScene())))
console.log('skins', root.listSkins().map((s) => `${s.getName()}: ${s.listJoints().length} joints`))
const joints = root.listSkins()[0]?.listJoints() ?? []
console.log('joint names', joints.map((j) => j.getName()).join(', '))
console.log('animations', root.listAnimations().map((a) => `${a.getName()} (${a.listChannels().length} ch)`))
console.log('materials', root.listMaterials().map((m) => `${m.getName()}[${m.getBaseColorTexture() ? 'tex' : 'col'} rough ${m.getRoughnessFactor()} metal ${m.getMetallicFactor()}]`).join('; '))
console.log('textures', root.listTextures().map((t) => `${t.getMimeType()} ${t.getSize()?.join('x')} ${((t.getImage()?.byteLength ?? 0) / 1e6).toFixed(1)}MB`).join('; '))
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) console.log(' prim', m.getName(), Object.keys(Object.fromEntries(p.listSemantics().map((s) => [s, 1]))).join(','), (p.getIndices()?.getCount() ?? 0) / 3)

// Builds the web copies of the downloaded models (scripts/fetch-assets.mjs → art_source/): NASA's spacecraft, the Poly
// Haven props and the scanned rocks. Parts joined by material, simplified to a budget, textures to WebP, meshopt.
// Run: node scripts/space-build.mjs [name…]   Writes public/models/{space,props,rocks}/*.glb
import { NodeIO, Document, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { weld, quantize, prune, dedup, simplifyPrimitive, textureCompress, flatten, join, mergeDocuments, unpartition } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import draco3d from 'draco3d'
import sharp from 'sharp'
import { mkdirSync, statSync } from 'node:fs'
import { dirname } from 'node:path'

await MeshoptSimplifier.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() })
const N = (n) => `art_source/nasa/${n}.glb`
const P = (n) => `art_source/polyhaven/${n}/${n}.gltf`
const tris = (doc) => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)

/** Scenes of real spacecraft: sources, triangle budget, texture size. */
const SPACE = {
  'lunar-module': [[N('apollo-lunar-module')], 26000, 1024],
  dish: [[N('deep-space-network-34-meter')], 18000, 512],
  habitat: [[N('habitat-demonstration-unit-part-1'), N('habitat-demonstration-unit-part-2')], 7000, 1024],
  clementine: [[N('clementine')], 9000, 512],
  voyager: [[N('voyager-probe-b')], 16000, 512],
  hubble: [[N('hubble-space-telescope-a')], 8000, 1024],
  'lunar-rover': [[N('space-exploration-vehicle')], 34000, 2048],
  rassor: [[N('regolith-advanced-surface-systems-operations-robot-rassor')], 24000, 0],
  viking: [[N('viking-lander')], 22000, 0],
  saturn: [[N('saturn-v')], 20000, 1024],
  suit: [[N('z2-spacesuit')], 14000, 1024],
}
/** Props, each one node of props.glb, standing at its own origin: source, which nodes, budget. */
const PROPS = {
  floodlight: ['flood_lights', /standing_double_a_(?!cable)/, 5000],
  crateClosed: ['old_military_crate', /_a$/, 2200],
  crateOpen: ['old_military_crate', /_b$/, 2600],
  ammo: ['ammo_box', /./, 900],
  radio: ['vintage_radio_transceiver', /^(?!.*curve)/, 7000],
  instrument: ['vintage_spacecraft_instrument', /./, 4000],
  toolbox: ['metal_toolbox', /./, 3000],
  toolchest: ['metal_tool_chest', /./, 3000],
  pick: ['picke_dirty_01', /./, 1200],
  torch: ['pastic_torch_6v', /./, 1500],
  laptop: ['classic_laptop', /./, 3500],
  barrel: ['barrel_03', /./, 1400],
  ladder: ['ladder_sectioned_01', /section/, 3000],
  powerbox: ['power_box_01', /./, 4000],
  utility: ['utility_box_01', /./, 1800],
  sconce: ['industrial_caged_sconce', /sconce_a$/, 2500],
  camera: ['security_camera_01', /./, 2500],
}
/** The scanned rocks, in the atlas's tile order (scripts/surfaces-bake.py). */
const ROCKS = ['namaqualand_boulder_03', 'moon_rock_02', 'moon_rock_03', 'moon_rock_07', 'moon_rock_02', 'moon_rock_04', 'moon_rock_05', 'moon_rock_06']
const ROCK_LODS = [2200, 420, 110, 36]

async function open(files) {
  const doc = new Document()
  for (const f of files) {
    const d = await io.read(f)
    for (const a of d.getRoot().listAnimations()) a.dispose()
    for (const e of d.getRoot().listExtensionsUsed()) if (/draco|materials_/.test(e.extensionName)) e.dispose()
    mergeDocuments(doc, d)
  }
  const [main, ...more] = doc.getRoot().listScenes()
  for (const s of more) {
    for (const c of s.listChildren()) main.addChild(c)
    s.dispose()
  }
  doc.getRoot().setDefaultScene(main)
  return doc
}
/** Only what is drawn: position, normal, the first uv. */
function strip(doc) {
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) {
      for (const s of p.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(s)) p.setAttribute(s, null)
      for (const t of p.listTargets()) p.removeTarget(t)
    }
}
function simplify(doc, target, maxError = 0.02) {
  const total = tris(doc)
  if (total <= target) return
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: target / total, error: maxError, lockBorder: false })
}
async function write(doc, out, tex) {
  if (tex) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 84 }))
  else for (const t of doc.getRoot().listTextures()) t.dispose()
  await doc.transform(dedup(), prune(), unpartition(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  mkdirSync(dirname(out), { recursive: true })
  await io.write(out, doc)
  const b = getBounds(doc.getRoot().listScenes()[0])
  console.log(`${out}: ${Math.round(tris(doc))} triangles, ${doc.getRoot().listMaterials().length} materials, ${(statSync(out).size / 1e6).toFixed(2)} MB, size ${b.max.map((v, i) => (v - b.min[i]).toFixed(2)).join(' x ')}`)
}

const only = process.argv.slice(2)
const want = (n) => !only.length || only.includes(n)

for (const [name, [files, target, tex]] of Object.entries(SPACE)) {
  if (!want(name)) continue
  const doc = await open(files)
  strip(doc)
  if (!tex) for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TEXCOORD_0', null)
  // (no texture, no smooth paint: its normals left out, so its triangles weld whole and it is drawn with flat facets)
  if (name === 'rassor') for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('NORMAL', null)
  await doc.transform(dedup(), flatten(), join({ keepNamed: false }), weld())
  simplify(doc, target, name === 'rassor' ? 0.03 : name === 'lunar-rover' ? 0.08 : 0.02)
  await write(doc, `public/models/space/${name}.glb`, tex)
}

if (want('props')) {
  const all = new Document()
  for (const [name, [src, keep, target]] of Object.entries(PROPS)) {
    const d = await open([P(src)])
    const scene = d.getRoot().listScenes()[0]
    for (const n of scene.listChildren()) if (!keep.test(n.getName()) || !n.getMesh()) n.dispose()
    strip(d)
    await d.transform(flatten(), join({ keepNamed: false }), weld(), prune())
    simplify(d, target)
    // stood at its own origin, middle of its foot
    const b = getBounds(scene)
    const g = d.createNode(name).setTranslation([-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2])
    for (const n of scene.listChildren()) {
      g.addChild(n)
      n.setName(name)
    }
    scene.addChild(g)
    console.log(' ', name, Math.round(tris(d)), b.max.map((v, i) => (v - b.min[i]).toFixed(2)).join(' x '))
    mergeDocuments(all, d)
  }
  const [main, ...more] = all.getRoot().listScenes()
  for (const s of more) {
    for (const c of s.listChildren()) main.addChild(c)
    s.dispose()
  }
  await write(all, 'public/models/props/props.glb', 512)
}

if (want('rocks')) {
  const all = new Document()
  const scene = all.createScene()
  const buf = all.createBuffer()
  for (const [i, src] of ROCKS.entries()) {
    const d = await open([P(src)])
    strip(d)
    await d.transform(flatten(), join({ keepNamed: false }), weld())
    const prim = d.getRoot().listMeshes()[0].listPrimitives()[0]
    const pos0 = prim.getAttribute('POSITION').getArray(),
      uv0 = prim.getAttribute('TEXCOORD_0').getArray(),
      nrm0 = prim.getAttribute('NORMAL').getArray(),
      idx0 = new Uint32Array(prim.getIndices().getArray())
    // unit size: 1 across, its foot sunk 0.2 under the origin (rockScatter.ts sets the origin at the ground)
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9]
    for (let k = 0; k < pos0.length; k++) {
      lo[k % 3] = Math.min(lo[k % 3], pos0[k])
      hi[k % 3] = Math.max(hi[k % 3], pos0[k])
    }
    const s = 1 / Math.max(hi[0] - lo[0], hi[2] - lo[2])
    // (as tall as the rocks they replace: the placing flattens them by 0.5–0.9)
    const sy = Math.min(1.5 * s, Math.max(s, 0.8 / (hi[1] - lo[1])))
    const pos = new Float32Array(pos0.length),
      nrm = new Float32Array(nrm0.length),
      uv = new Float32Array(uv0.length)
    for (let k = 0; k < pos.length; k += 3) {
      pos[k] = (pos0[k] - (lo[0] + hi[0]) / 2) * s
      pos[k + 1] = (pos0[k + 1] - lo[1]) * sy - 0.2
      pos[k + 2] = (pos0[k + 2] - (lo[2] + hi[2]) / 2) * s
      const nx = nrm0[k],
        ny = nrm0[k + 1] * (s / sy),
        nz = nrm0[k + 2],
        l = Math.hypot(nx, ny, nz) || 1
      nrm.set([nx / l, ny / l, nz / l], k)
    }
    // its tile of the atlas (the images are stored top-down, as glTF's uvs are)
    for (let k = 0; k < uv.length; k += 2) {
      uv[k] = ((i % 4) + 0.004 + (uv0[k] - Math.floor(uv0[k])) * 0.992) / 4
      uv[k + 1] = (Math.floor(i / 4) + 0.004 + (uv0[k + 1] - Math.floor(uv0[k + 1])) * 0.992) / 2
    }
    for (const [lod, target] of ROCK_LODS.entries()) {
      const [idx] = MeshoptSimplifier.simplify(idx0, pos, 3, Math.min(idx0.length, target * 3), 1, [])
      const map = new Map(),
        out = []
      for (const v of idx) {
        if (!map.has(v)) map.set(v, map.size)
        out.push(map.get(v))
      }
      const pick = (a, n) => {
        const r = new Float32Array(map.size * n)
        for (const [v, j] of map) for (let q = 0; q < n; q++) r[j * n + q] = a[v * n + q]
        return r
      }
      const acc = (a, t) => all.createAccessor().setType(t).setArray(a).setBuffer(buf)
      const p = all.createPrimitive().setAttribute('POSITION', acc(pick(pos, 3), 'VEC3')).setAttribute('NORMAL', acc(pick(nrm, 3), 'VEC3')).setAttribute('TEXCOORD_0', acc(pick(uv, 2), 'VEC2')).setIndices(acc(new Uint16Array(out), 'SCALAR'))
      scene.addChild(all.createNode(`r${i}l${lod}`).setMesh(all.createMesh(`r${i}l${lod}`).addPrimitive(p)))
    }
    console.log(' ', src, ROCK_LODS.map((_, l) => all.getRoot().listMeshes().at(-4 + l).listPrimitives()[0].getIndices().getCount() / 3).join(' / '), 'height', ((hi[1] - lo[1]) * sy).toFixed(2))
  }
  await write(all, 'public/models/rocks/rocks.glb', 0)
}

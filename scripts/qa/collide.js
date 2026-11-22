// Collision audit (dev server): every solid-looking mesh in the world, sampled at the heights the rover
// and the astronaut occupy (0.15–2.6 m above the ground); each sample is checked against the physics
// colliders (not the ground). Parts drawn where nothing solid is are pass-throughs: reported worst first,
// with where they are. Usage: node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/collide.js x
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(2500)
if (window.__alien) window.__alien.land()
await sleep(2500)
const THREE = await import('/node_modules/.vite/deps/three.js')
const PL = await import('/src/experience/world/planet.ts')
const { world, rapier } = window.__phys
const scene = window.__scene
scene.updateMatrixWorld(true)
const skip = (o) => {
  for (let p = o; p; p = p.parent) {
    if (p.name === 'rover' || p.name === 'terrain' || p.userData?.noCollideAudit || p.userData?.noCollide) return true
  }
  return false
}
const out = []
const v = new THREE.Vector3()
const isHF = (c) => c.shape.type === rapier.ShapeType.HeightField
scene.traverse((o) => {
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.geometry?.attributes?.position) return
  const m = Array.isArray(o.material) ? o.material[0] : o.material
  if (
    !m ||
    m.transparent ||
    m.isShaderMaterial ||
    m.isRawShaderMaterial ||
    m.isMeshBasicMaterial ||
    m.isPointsMaterial ||
    m.isSpriteMaterial ||
    m.colorWrite === false
  )
    return
  let vis = true
  for (let p = o; p; p = p.parent) if (!p.visible) vis = false
  if (!vis || skip(o)) return
  const ws = new THREE.Vector3()
  o.getWorldScale(ws)
  if (ws.x < 1e-3) return
  const pos = o.geometry.attributes.position
  const step = Math.max(1, Math.floor(pos.count / 400))
  let n = 0,
    bad = 0
  const badAt = []
  for (let i = 0; i < pos.count; i += step) {
    v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
    const alt = PL.altitude(v)
    if (alt < 0.15 || alt > 2.6) continue
    if (v.distanceTo(PL.CENTRE) > 400) continue
    n++
    const hit = world.projectPoint({ x: v.x, y: v.y, z: v.z }, true, undefined, undefined, undefined, undefined, (c) => !isHF(c) && !c.isSensor())
    const d = hit ? Math.hypot(hit.point.x - v.x, hit.point.y - v.y, hit.point.z - v.z) : 99
    if (!(hit && (hit.isInside || d < 0.3))) {
      bad++
      if (badAt.length < 1) badAt.push(v.toArray().map((x) => +x.toFixed(1)))
    }
  }
  if (n >= 8 && bad / n > 0.25) {
    const path = []
    for (let p = o; p && path.length < 4; p = p.parent) path.push(p.name || p.type)
    out.push({
      path: path.join(' < '),
      samples: n,
      open: +(bad / n).toFixed(2),
      at: badAt[0],
      mat: m.type + ' #' + (m.color ? m.color.getHexString() : ''),
      geo: o.geometry.type + ' ' + pos.count,
      vis: o.parent?.scale?.x,
    })
  }
})
out.sort((a, b) => b.samples * b.open - a.samples * a.open)
return out.slice(0, 80)

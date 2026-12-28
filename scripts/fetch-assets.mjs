// Downloads the raw third-party models and textures into art_source/ (not in git; docs/ASSETS.md lists them all).
// Every file is checked against the checksum its source publishes. Run: node scripts/fetch-assets.mjs
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

const OUT = resolve('art_source')
const UA = { 'User-Agent': 'asset-fetch' }
const NASA = [
  'Apollo Lunar Module/Apollo Lunar Module', 'Deep Space Network 34-meter/Deep Space Network 34-meter',
  'Habitat Demonstration Unit/Habitat Demonstration Unit (part 1)', 'Habitat Demonstration Unit/Habitat Demonstration Unit (part 2)',
  'Radome/Radome', 'Voyager Probe (B)/Voyager Probe (B)', 'Lunar Reconnaissance Orbiter (B)/Lunar Reconnaissance Orbiter (B)',
  'Hubble Space Telescope (A)/Hubble Space Telescope (A)', 'Saturn V/Saturn V',
  'Regolith Advanced Surface Systems Operations Robot (RASSOR)/Regolith Advanced Surface Systems Operations Robot (RASSOR)',
  'Viking Lander/Viking Lander',
  // (added 2026-12-16, at the owner's word to find and download what suits the game)
  'Space Exploration Vehicle/Space Exploration Vehicle', 'Z2 Spacesuit/Z2 Spacesuit', 'Robonaut 2/Robonaut 2', 'Clementine/Clementine',
  'Tracking and Data Relay Satellites (TDRS) (D)/Tracking and Data Relay Satellites (TDRS) (D)', 'Extravehicular Mobility Unit/Extravehicular Mobility Unit',
  'Chandra X-ray Observatory/Chandra X-ray Observatory', 'Lunar Laser Communications Demonstration (LLCD)/Lunar Laser Communications Demonstration (LLCD)',
]
const MODELS = `flood_lights overhead_crane vintage_radio_transceiver old_military_compressor ladder_sectioned_01
moon_rock_01 moon_rock_02 moon_rock_03 moon_rock_04 moon_rock_05 moon_rock_06 moon_rock_07 namaqualand_boulder_03
rock_face_01 rock_face_02 metal_toolbox metal_tool_chest tool_cart portable_generator portable_searchlight industrial_storage_cart
utility_box_01 power_box_01 modular_industrial_pipes_01 modular_electric_cables security_camera_01 industrial_caged_sconce
mounted_fluorescent_lights propane_tank Barrel_01 barrel_03 ammo_box old_military_crate plastic_crate_03
vintage_spacecraft_instrument steel_frame_shelves_01 classic_laptop picke_dirty_01 pastic_torch_6v`.split(/\s+/)
const TEXTURES = 'rock_boulder_dry rock_face_03 dark_rock_02 moon_meteor_01 moon_02 moon_dusted_02 moon_track_01 rock_wall_08 dark_rock metal_plate blue_metal_plate concrete_floor_worn_001 rusty_metal_02'.split(' ')

const get = async (url) => {
  const r = await fetch(url, { headers: UA })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return Buffer.from(await r.arrayBuffer())
}
const md5 = (b) => createHash('md5').update(b).digest('hex')
const gitSha = (b) => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex')
let bytes = 0,
  files = 0
async function save(rel, url, ok) {
  const p = resolve(OUT, rel)
  if (!p.startsWith(OUT + sep)) throw new Error('outside art_source: ' + rel)
  let b = existsSync(p) ? readFileSync(p) : null
  if (!b || !ok(b)) {
    b = await get(url)
    if (!ok(b)) throw new Error('checksum differs: ' + rel)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, b)
  }
  bytes += b.length
  files++
}

const tree = JSON.parse(await get('https://api.github.com/repos/nasa/NASA-3D-Resources/git/trees/master?recursive=1')).tree
for (const n of NASA) {
  const path = `3D Models/${n}.glb`
  const t = tree.find((x) => x.path === path)
  if (!t) throw new Error('not in the NASA library: ' + path)
  const name = n.split('/')[1].replace(/[^A-Za-z0-9]+/g, '-').replace(/-$/, '').toLowerCase()
  await save(join('nasa', name + '.glb'), 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/' + path.split('/').map(encodeURIComponent).join('/'), (b) => gitSha(b) === t.sha)
}
for (const id of [...MODELS, ...TEXTURES]) {
  const f = JSON.parse(await get('https://api.polyhaven.com/files/' + id)).gltf['1k'].gltf
  await save(join('polyhaven', id, id + '.gltf'), f.url, (b) => md5(b) === f.md5)
  for (const [rel, v] of Object.entries(f.include)) await save(join('polyhaven', id, rel), v.url, (b) => md5(b) === v.md5)
}
console.log(`${NASA.length + MODELS.length + TEXTURES.length} assets, ${files} files, ${(bytes / 1e6).toFixed(1)} MB, all checksums match`)

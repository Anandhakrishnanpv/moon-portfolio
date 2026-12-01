import * as THREE from 'three'
import { flag } from '../stores/profileFlags'

/**
 * Cel shading for the whole world (the comic edition's look in 3D: an original take on the hand-inked, cel-shaded
 * comic style): the sunlight on every lit surface falls in three hard tones — lit, half-lit, shadow — with a narrow
 * soft edge so the steps don't alias. Done once, in three.js's shared lighting code, before any shader compiles:
 * every standard material (the rover, rocket, stations, rocks) and the ground's own lunar lighting
 * (terrain/terrainMaterial.ts builds on the same function) are stepped; the sky, stars, beams and holograms (their
 * own shaders, unlit) are not. The ink outlines and the grade are in app/RenderPipeline.tsx. `?x=nocel`: smooth light.
 */
const STEP = /* glsl */ `
// the comic edition: sunlight in three tones (app/celShading.ts)
float celStep( float x ) {
	float mid = smoothstep( 0.02, 0.14, x );
	float lit = smoothstep( 0.3, 0.46, x );
	return mix( 0.5 * mid, 1.0, lit );
}
`
const DOT = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );'

// (off since 2026-12-01: the world is photographic; ?x=cel brings the three tones back)
if (flag('cel')) {
  const C = THREE.ShaderChunk as unknown as Record<string, string>
  if (!C.common.includes('celStep')) C.common += STEP
  for (const name of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment', 'lights_phong_pars_fragment', 'lights_toon_pars_fragment']) {
    const src = C[name]
    if (src && src.includes(DOT) && !src.includes('celStep( dotNL )')) C[name] = src.split(DOT).join(`${DOT}\n\tdotNL = celStep( dotNL );`)
  }
}

import * as THREE from 'three'
import { onWorldAudio } from './worldAudio'

/**
 * The Hall of the Maker's chant (temple/MakerHall.tsx sets `hallChant`): the minis' voices low and together, made
 * here — three detuned sawtooth drones a fifth and an octave apart through a vowel filter that sways between "o"
 * and "u", swelling with each bow; under it a slow pulse, like a held breath. Heard only near the Hall (within
 * ~70 m), louder the more of them are in it. Nothing recorded.
 */
export const hallChant = { at: new THREE.Vector3(), level: 0, bow: 0, on: false }

let rig: { gain: GainNode; f1: BiquadFilterNode; f2: BiquadFilterNode; oscs: OscillatorNode[] } | null = null
onWorldAudio((A, _t, _dt, camera) => {
  const want = hallChant.on ? hallChant.level * Math.max(0, 1 - camera.position.distanceTo(hallChant.at) / 70) ** 1.5 : 0
  if (!rig) {
    if (want <= 0) return
    const c = A.ctx
    const gain = c.createGain()
    gain.gain.value = 0
    const f1 = c.createBiquadFilter()
    f1.type = 'bandpass'
    f1.Q.value = 6
    f1.frequency.value = 420
    const f2 = c.createBiquadFilter()
    f2.type = 'bandpass'
    f2.Q.value = 8
    f2.frequency.value = 820
    const mix = c.createGain()
    mix.gain.value = 0.5
    const oscs = [73.4, 73.9, 110.0, 146.5].map((f) => {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.connect(f1)
      o.connect(f2)
      o.start()
      return o
    })
    f1.connect(mix)
    f2.connect(mix)
    mix.connect(gain)
    gain.connect(A.master)
    gain.connect(A.verbIn)
    rig = { gain, f1, f2, oscs }
  }
  const c = A.ctx
  const sway = 0.5 + 0.5 * hallChant.bow
  rig.f1.frequency.setTargetAtTime(360 + 120 * sway, c.currentTime, 0.2)
  rig.f2.frequency.setTargetAtTime(700 + 260 * sway, c.currentTime, 0.2)
  rig.gain.gain.setTargetAtTime(want * (0.06 + 0.05 * sway), c.currentTime, 0.4)
  // (silent and far: let it go)
  if (want <= 0 && rig.gain.gain.value < 1e-4) {
    for (const o of rig.oscs) o.stop()
    rig.gain.disconnect()
    rig = null
  }
})

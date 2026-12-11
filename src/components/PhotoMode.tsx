import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { usePhoto } from '../systems/photo/photo'
import { controls } from '../systems/input/controls'
import { useInteraction } from '../systems/interaction/interaction'
import { useMap } from '../systems/map/pauseMap'
import { useReveal } from '../stores/reveal'
import { radioArrive, radioInRover, useRadio, STATIONS as RADIO } from '../systems/audio/radio'
import { TRACKS } from '../content/radioTracks'
import { useOnFoot } from '../systems/player/onFoot'
import { Key } from './Key'
import '../styles/photo.css'

/**
 * Photo mode (P, or pressing the right stick): the world holds still (the physics paused), every bit of
 * HUD goes, and the camera is free to look round the rover (mouse or right stick; wheel to zoom). Space or
 * A saves the frame as a PNG; P, Esc or B goes back. The capture happens in the scene (PhotoCapture), right
 * after the frame is drawn, so the picture is exactly what's on screen.
 */

export function PhotoMode() {
  const on = usePhoto((s) => s.on)
  const saved = usePhoto((s) => s.saved)
  useEffect(
    () =>
      controls.onPress((a) => {
        const p = usePhoto.getState()
        if (a === 'photo') {
          if (!p.on && (useReveal.getState().stage !== 'done' || useInteraction.getState().open || useMap.getState().open)) return
          usePhoto.setState({ on: !p.on })
        } else if (p.on && a === 'exit') usePhoto.setState({ on: false })
        else if (p.on && a === 'interact') usePhoto.setState({ shoot: p.shoot + 1 })
      }),
    [],
  )
  useEffect(() => {
    controls.setLock('photo', on)
    document.body.classList.toggle('is-photo', on)
    if (!on) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) usePhoto.setState((s) => ({ shoot: s.shoot + 1 }))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [on])
  if (!on) return null
  return (
    <div className="photo" aria-live="polite">
      <p className="photo__title">Photo mode</p>
      <p className="photo__keys">
        <span>
          <Key action="look" /> Look
        </span>
        <span>
          <span className="photo__mouse">Wheel</span> Zoom
        </span>
        <span>
          <span className="photo__pad">
            <Key action="interact" />
          </span>
          <span className="photo__mouse">
            <kbd>Space</kbd>
          </span>{' '}
          Save photo
        </span>
        <span>
          <Key action="photo" /> Back
        </span>
      </p>
      {saved > 0 && (
        <p className="photo__saved" key={saved}>
          Photo saved
        </p>
      )}
    </div>
  )
}

/** In the scene: saves the frame just drawn (after the render pipeline's pass, priority 1). */
export function PhotoCapture() {
  const gl = useThree((s) => s.gl)
  useFrame(() => {
    const p = usePhoto.getState()
    if (!p.on || p.shoot === captured) return
    captured = p.shoot
    framed(gl.domElement).toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      const t = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      a.download = `moon-poto-${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}.png`
      a.href = URL.createObjectURL(blob)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      usePhoto.setState((s) => ({ saved: s.saved + 1 }))
    }, 'image/png')
  }, 2)
  return null
}
let captured = 0

/** The radio's station name, shown a moment when it changes (systems/audio/radio.ts). */
export function RadioToast() {
  // N / D-pad right: the next station (in the rover only); out on foot the radio fades away.
  useEffect(() => {
    const off = controls.onPress((a) => {
      if (a !== 'radio' || useReveal.getState().stage !== 'done' || useOnFoot.getState().onFoot) return
      useRadio.getState().next()
    })
    const unsub = useOnFoot.subscribe((s) => radioInRover(!s.onFoot))
    // Arriving at the Moon (the world handed over): Moon FM comes on.
    const arrive = (stage: string) => stage === 'done' && radioArrive()
    arrive(useReveal.getState().stage)
    const unArrive = useReveal.subscribe((s) => arrive(s.stage))
    return () => {
      off()
      unsub()
      unArrive()
    }
  }, [])
  const changed = useRadio((s) => s.changed)
  const station = useRadio((s) => s.station)
  const song = useRadio((s) => s.song)
  if (!changed) return null
  return (
    <div className="radio" key={changed} role="status" aria-live="polite">
      <span className="radio__label">Radio</span>
      <b className="radio__name">{RADIO[station]}</b>
      {station === 1 && <span className="radio__song">{TRACKS[song].title}</span>}
    </div>
  )
}

/**
 * The photo in a comic frame (the comic edition): a cream border, an ink keyline, a caption box with the name in
 * Bangers, and a yellow burst in the corner. Drawn from the frame just rendered (same task: the buffer's still there).
 */
function framed(src: HTMLCanvasElement) {
  const W = src.width,
    H = src.height
  const pad = Math.round(Math.min(W, H) * 0.035)
  const c = document.createElement('canvas')
  c.width = W + pad * 2
  c.height = H + pad * 2
  const x = c.getContext('2d')!
  x.fillStyle = '#f7f0dd'
  x.fillRect(0, 0, c.width, c.height)
  x.drawImage(src, pad, pad)
  x.lineWidth = Math.max(3, pad * 0.18)
  x.strokeStyle = '#10111b'
  x.strokeRect(pad, pad, W, H)
  // the caption box, bottom left, over the picture
  const fs = Math.round(H * 0.045)
  x.font = `400 ${fs}px 'Instrument Serif', Georgia, serif`
  const text = 'ANANDHAKRISHNAN P V · MOON_POTO'
  const tw = x.measureText(text).width
  const bx = pad * 1.6,
    by = pad + H - fs * 2.1
  x.fillStyle = '#ffd23f'
  x.fillRect(bx, by, tw + fs * 0.9, fs * 1.5)
  x.strokeRect(bx, by, tw + fs * 0.9, fs * 1.5)
  x.fillStyle = '#10111b'
  x.textBaseline = 'middle'
  x.fillText(text, bx + fs * 0.45, by + fs * 0.8)
  // a burst, top right
  const cx = pad + W - fs * 2.2,
    cy = pad + fs * 2.1,
    R = fs * 1.7
  x.beginPath()
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const r = i % 2 ? R * 0.62 : R
    x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  x.closePath()
  x.fillStyle = '#ff5b4a'
  x.fill()
  x.stroke()
  x.save()
  x.translate(cx, cy)
  x.rotate(-0.15)
  x.textAlign = 'center'
  x.font = `400 ${Math.round(fs * 0.95)}px 'Instrument Serif', Georgia, serif`
  x.fillStyle = '#f7f0dd'
  x.strokeStyle = '#10111b'
  x.lineWidth = fs * 0.12
  x.strokeText('SNAP!', 0, 0)
  x.fillText('SNAP!', 0, 0)
  x.restore()
  return c
}

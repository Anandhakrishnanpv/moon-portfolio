import { useEffect, useRef, useState } from 'react'
import { useReveal } from '../stores/reveal'
import { Key } from './Key'

/**
 * The HUD's looks and the minimap's kinds of drawing, painted once behind the loader, all but transparent. The browser
 * prepares each the first time it paints it; done as the HUD came up, that stopped the game for over half a second.
 */
export function WarmUi() {
  const stage = useReveal((s) => s.stage)
  const [gone, setGone] = useState(false)
  const c = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (stage === 'done') setGone(true)
  }, [stage])
  useEffect(() => {
    let n = 0
    let raf = 0
    // (several sizes, as the minimap's: a clipped disc, a picture multiplied over, a lens, strokes, letters)
    const draw = () => {
      const k = c.current
      if (!k || n++ > 8) return
      raf = requestAnimationFrame(draw)
      const g = k.getContext('2d')!
      const R = k.width / 2
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, k.width, k.width)
      g.save()
      g.translate(R, R)
      g.beginPath()
      g.arc(0, 0, R - 8, 0, 7)
      g.clip()
      g.fillStyle = '#0d1014'
      g.fillRect(-R, -R, 2 * R, 2 * R)
      g.save()
      g.rotate(0.3 + n * 0.1)
      g.globalAlpha = 0.85
      const pic = document.createElement('canvas')
      pic.width = pic.height = 512
      pic.getContext('2d')!.putImageData(new ImageData(512, 512), 0, 0)
      g.drawImage(pic, -R * 1.5, -R * 1.5, R * 3, R * 3)
      g.restore()
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = 'rgb(150,160,176)'
      g.fillRect(-R, -R, 2 * R, 2 * R)
      g.globalCompositeOperation = 'source-over'
      const v = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R)
      v.addColorStop(0, 'rgba(0,0,0,0)')
      v.addColorStop(1, 'rgba(0,0,0,.42)')
      g.fillStyle = v
      g.fillRect(-R, -R, 2 * R, 2 * R)
      g.lineJoin = g.lineCap = 'round'
      for (const d of [[], [12, 10]]) {
        g.setLineDash(d)
        g.lineDashOffset = -n
        g.strokeStyle = '#f2c14e'
        g.lineWidth = 8
        g.beginPath()
        g.moveTo(0, 0)
        for (let i = 1; i < 12; i++) g.lineTo(i * 8, Math.sin(i) * 20)
        g.stroke()
      }
      g.setLineDash([])
      g.fillStyle = '#fff'
      g.beginPath()
      g.moveTo(0, -19)
      g.lineTo(14, 15)
      g.lineTo(0, 7)
      g.lineTo(-14, 15)
      g.closePath()
      g.stroke()
      g.fill()
      g.beginPath()
      g.moveTo(-12, 14)
      g.quadraticCurveTo(-12, 1, 0, 1)
      g.quadraticCurveTo(12, 1, 12, 14)
      g.fill()
      g.globalAlpha = 0.5
      g.beginPath()
      g.arc(20, 20, 14, 0, 7)
      g.stroke()
      g.restore()
      g.lineWidth = 12
      g.strokeStyle = 'rgba(8,10,14,.92)'
      g.beginPath()
      g.arc(R, R, R - 7, 0, 7)
      g.stroke()
      g.globalAlpha = 1
      g.fillStyle = '#fff'
      g.font = "600 20px 'Bricolage WL', 'Geist Variable', ui-sans-serif, sans-serif"
      g.textAlign = 'center'
      g.fillText('N', R, 20)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  if (gone) return null
  return (
    <div className="warm-ui" aria-hidden="true">
      <canvas ref={c} width={352} height={352} className="minimap is-on" style={{ width: 176, height: 176 }} />
      <section className="objective">
        <p className="objective__label">
          Objective <span className="objective__progress">Mission 1 / 7</span>
        </p>
        <p className="objective__text">
          Drive to <b>About</b> <span className="objective__dist">120 m</span>
          <span className="objective__how">
            <Key action="autodrive" /> autodrive
          </span>
        </p>
      </section>
      <header className="site">
        <a className="site__brand">
          <span className="site__mono">AP</span>
          <span className="site__who">Name</span>
        </a>
        <div className="site__switch">
          <button type="button" className="is-on" tabIndex={-1}>
            Explore
          </button>
          <button type="button" tabIndex={-1}>
            View the work
          </button>
          <i className="site__thumb" />
        </div>
      </header>
      <div className="hud speedo">
        <svg className="speedo__gauge" viewBox="0 0 80 80">
          <circle className="speedo__track" cx="40" cy="40" r="34" strokeDasharray="150 999" />
          <circle className="speedo__fill" cx="40" cy="40" r="34" strokeDasharray="60 999" />
        </svg>
        <p className="speedo__value">12.0</p>
        <p className="speedo__badges">
          <span className="speedo__badge">Turbo</span>
        </p>
      </div>
      <p className="hud hud__keys">
        <Key action="map" /> map
      </p>
      <div className="wpmark" style={{ transform: 'translate(300px, 200px)', opacity: 1 }}>
        <span className="wpmark__pin">
          <span className="wpmark__arrow" />
        </span>
        <span className="wpmark__label">
          <span className="wpmark__name">About</span>
          <span className="wpmark__dist">120 m</span>
        </span>
      </div>
      <div className="mission is-start">
        <p className="mission__number">Mission 1</p>
        <h2 className="mission__title">About</h2>
        <i className="mission__rule" />
        <p className="mission__sub">Drive</p>
      </div>
      <p className="prompt">
        <Key action="interact" /> Open
      </p>
    </div>
  )
}

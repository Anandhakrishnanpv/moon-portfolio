import { useHunt } from '../experience/world/hunt'
import '../styles/undermap.css'

/** What comes over the picture when you're hunted and caught (experience/inner/MatronHunt.tsx). */
export function HorrorOverlay() {
  const { black, vein, text, small } = useHunt()
  if (!black && vein < 0.02 && !text) return null
  return (
    <div className="horror" role="status">
      <div className="horror__vein" style={{ opacity: vein }} />
      <div className="horror__black" style={{ opacity: black }} />
      {text && (
        <p className="horror__text">
          {text}
          {small && <small>{small}</small>}
        </p>
      )}
    </div>
  )
}

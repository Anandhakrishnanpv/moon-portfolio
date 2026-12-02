import { lazy, Suspense, useEffect, useState } from 'react'
import { PortraitSite } from '../components/PortraitSite'
import { flag } from '../stores/profileFlags'
import { useWorkSite } from '../stores/workSite'
import { StartScreen } from '../components/StartScreen'
import { FallbackPage } from './fallback'
import { useFallback } from './fallbackState'
import { Cursor, Curtain, Grain } from '../components/SiteShell'

/**
 * The application shell: the start page, and the game (Game.tsx: the 3D world and everything over it)
 * as a separate chunk. The game's download starts as soon as the shell renders, so it arrives while the
 * start page plays; the start page itself needs none of the 3D libraries and shows at once.
 * Where the 3D world can't run, the portfolio page instead (fallback.tsx).
 */
const Game = lazy(() => import('./Game'))

export function App() {
  const fallback = useFallback((s) => s.reason)
  // No 3D world here: the portfolio as a page (it's already in index.html), and a notice.
  // A phone held upright: the vertical site, until "Explore in 3D" (or turning the phone sideways) asks for the world.
  const [portrait, setPortrait] = useState(isPortraitPhone)
  useEffect(() => {
    const mq = matchMedia(PORTRAIT_MQ)
    const on = () => !mq.matches && setPortrait(false)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const work = useWorkSite((s) => s.open)
  if (fallback) return <FallbackPage reason={fallback} />
  if (portrait) return <PortraitSite onEnter={() => setPortrait(false)} />
  return (
    <>
      {/* (until the game's chunk has arrived: the loader's look, so PLAY pressed early shows loading) */}
      <Suspense fallback={<LoaderPlaceholder />}>
        <Game />
      </Suspense>
      <StartScreen />
      {work && <PortraitSite wide onEnter={() => useWorkSite.getState().enter3d()} onClose={() => useWorkSite.getState().close()} />}
      <Curtain />
      <Grain />
      <Cursor />
    </>
  )
}

function LoaderPlaceholder() {
  return (
    <div className="loader" aria-hidden="true">
      <p className="loader__label">MOON_POTO</p>
      <div className="loader__bar">
        <i style={{ width: '4%' }} />
      </div>
      <p className="loader__stage">Loading the moon</p>
    </div>
  )
}

const PORTRAIT_MQ = '(max-aspect-ratio: 5/6)'
/** A phone (a coarse pointer) held upright — or forced for testing with ?x=portrait. */
function isPortraitPhone() {
  if (typeof matchMedia === 'undefined') return false
  if (flag('noportrait')) return false
  return matchMedia(PORTRAIT_MQ).matches && (flag('portrait') || matchMedia('(pointer: coarse)').matches)
}

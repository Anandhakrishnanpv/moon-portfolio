import { lazy, Suspense } from 'react'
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
  if (fallback) return <FallbackPage reason={fallback} />
  return (
    <>
      {/* (until the game's chunk has arrived: the loader's look, so PLAY pressed early shows loading) */}
      <Suspense fallback={<LoaderPlaceholder />}>
        <Game />
      </Suspense>
      <StartScreen />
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

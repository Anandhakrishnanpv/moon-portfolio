import { Component, useEffect, type ReactNode } from 'react'
import { useFallback, type Reason } from './fallbackState'

const MESSAGE: Record<Reason, string> = {
  nowebgl2: "This browser can't run the 3D moon (it needs WebGL 2), so here is the portfolio as a page.",
  error: "The 3D moon couldn't start on this device, so here is the portfolio as a page.",
  contextlost: 'The graphics card stopped the 3D moon, so here is the portfolio as a page. Reload to try the 3D again.',
}

/** The page shown instead of the world: the portfolio document, uncovered, and a short notice. */
export function FallbackPage({ reason }: { reason: Reason }) {
  useEffect(() => {
    document.body.classList.add('no-webgl')
    document.getElementById('portfolio')?.focus({ preventScroll: true })
    return () => document.body.classList.remove('no-webgl')
  }, [])
  return (
    <p className="pf-notice" role="status">
      {MESSAGE[reason]}
    </p>
  )
}

/** Catches a failure while the 3D world starts or runs, and turns to the page. */
export class WorldBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    console.error('[moon_poto] the 3D world failed; showing the portfolio page', err)
    useFallback.getState().fail('error')
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

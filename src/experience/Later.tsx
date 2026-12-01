import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { useReveal } from '../stores/reveal'

/**
 * Parts of the world nobody sees before landing (the NPC rovers, the astronaut on foot): mounted a moment after
 * the game has started and the reveal is done, in their own Suspense, so their downloads are off the first load
 * and never hold the rest of the world back.
 */
export function Later({ children, delay = 2500 }: { children: ReactNode; delay?: number }) {
  const ready = useReveal((s) => s.started && s.stage === 'done')
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ready || on) return
    const id = setTimeout(() => setOn(true), delay)
    return () => clearTimeout(id)
  }, [ready, on, delay])
  return on ? <Suspense fallback={null}>{children}</Suspense> : null
}

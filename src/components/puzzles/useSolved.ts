import { useEffect, useRef } from 'react'

/** Calls onSolved a beat after `done` turns true (so the solved state is seen first). */
export function useSolved(done: boolean, onSolved: () => void) {
  const fired = useRef(false)
  useEffect(() => {
    if (!done || fired.current) return
    fired.current = true
    const t = setTimeout(onSolved, 900)
    return () => clearTimeout(t)
  }, [done, onSolved])
}


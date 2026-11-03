import { useEffect, useRef } from 'react'
import { STATIONS } from '../content/stations'
import { useInteraction } from '../systems/interaction/interaction'
import { SECTION_CONTENT } from '../content/sections'

/** "E Open About": shown while the rover is in reach of a station and no panel is open. */
export function InteractionPrompt() {
  const nearby = useInteraction((s) => s.nearby)
  const open = useInteraction((s) => s.open)
  const st = STATIONS.find((s) => s.id === nearby)
  if (!st || open) return null
  return (
    <p className="prompt" role="status">
      <kbd>E</kbd> Open {st.title}
    </p>
  )
}

/**
 * A station's panel: a slide-over on the right, so the world stays in view. Keyboard first: focus moves
 * to it when it opens and stays inside it (Tab cycles), Esc or Close shuts it, and focus goes back to
 * where it was.
 */
export function StationPanel() {
  const open = useInteraction((s) => s.open)
  const close = useInteraction((s) => s.close)
  const panel = useRef<HTMLElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const st = STATIONS.find((s) => s.id === open)

  useEffect(() => {
    if (!st) return
    const before = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !panel.current) return
      const f = [...panel.current.querySelectorAll<HTMLElement>('a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])')]
      if (!f.length) return
      const first = f[0],
        last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    addEventListener('keydown', trap)
    return () => {
      removeEventListener('keydown', trap)
      before?.focus?.()
    }
  }, [st])

  if (!st) return null
  const content = SECTION_CONTENT[st.id]
  return (
    <aside ref={panel} className="panel" role="dialog" aria-modal="true" aria-labelledby="panel-title">
      <header className="panel__head">
        <h2 id="panel-title">{st.title}</h2>
        <button ref={closeBtn} type="button" className="panel__close" onClick={close}>
          Close <kbd>Esc</kbd>
        </button>
      </header>
      <div className="panel__body">{content ?? <p className="panel__pending">This section's content is added in Phase 10.</p>}</div>
    </aside>
  )
}

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

/** The admin panel's form pieces: a labelled field, a list of strings, a list of records, tags. */

export function Field({
  label,
  value,
  onChange,
  hint,
  multiline,
  placeholder,
  required,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: string
  multiline?: boolean
  placeholder?: string
  required?: boolean
  type?: string
}) {
  const id = useId()
  const empty = required && !value.trim()
  return (
    <div className={`ad-field${empty ? ' is-invalid' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden> *</span>}
      </label>
      {multiline ? (
        <textarea id={id} value={value} placeholder={placeholder} rows={Math.min(10, Math.max(3, Math.ceil(value.length / 70)))} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      {empty ? <p className="ad-hint is-error">{label} is needed.</p> : hint ? <p className="ad-hint">{hint}</p> : null}
    </div>
  )
}

/**
 * Reordering by dragging: a grip on each row; press and drag (mouse, finger or pen) and the list rearranges live as
 * the row passes its neighbours' middles; near the screen's top or bottom the page scrolls along. On the keyboard,
 * the grip takes ↑ and ↓.
 */
function useReorder<T>(items: T[], onChange: (v: T[]) => void, onMoved?: (from: number, to: number) => void) {
  const list = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const live = useRef({ items, onChange, onMoved, at: -1 })
  live.current.items = items
  live.current.onChange = onChange
  live.current.onMoved = onMoved
  const rows = () => [...(list.current?.querySelectorAll<HTMLElement>(':scope > [data-row]') ?? [])]
  const moveTo = (from: number, to: number) => {
    const L = live.current
    L.onChange(moveIn(L.items, from, to))
    L.onMoved?.(from, to)
    L.at = to
    setDrag(to)
  }
  const grip = (i: number, what: string) => ({
    'aria-label': `Reorder ${what} ${i + 1}: drag, or press up and down`,
    title: 'Drag to reorder',
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return
      e.preventDefault()
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* (an old browser: the drag still follows while the pointer stays over the grip) */
      }
      live.current.at = i
      setDrag(i)
    },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const at = live.current.at
      if (at < 0) return
      const rs = rows()
      const y = e.clientY
      if (at > 0) {
        const r = rs[at - 1].getBoundingClientRect()
        if (y < r.top + r.height / 2) return moveTo(at, at - 1)
      }
      if (at < rs.length - 1) {
        const r = rs[at + 1].getBoundingClientRect()
        if (y > r.top + r.height / 2) return moveTo(at, at + 1)
      }
      // (near the edges of the screen, the page scrolls with the drag)
      if (y < 90) scrollBy(0, -12)
      else if (y > innerHeight - 90) scrollBy(0, 12)
    },
    onPointerUp: () => {
      live.current.at = -1
      setDrag(null)
    },
    onPointerCancel: () => {
      live.current.at = -1
      setDrag(null)
    },
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => {
      const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1
      if (to < 0 || to >= live.current.items.length) return
      e.preventDefault()
      live.current.onChange(moveIn(live.current.items, i, to))
      live.current.onMoved?.(i, to)
      // (the focus follows the row)
      requestAnimationFrame(() => rows()[to]?.querySelector<HTMLButtonElement>('.ad-grip')?.focus())
    },
  })
  return { list, drag, grip }
}

function Grip(props: ReturnType<ReturnType<typeof useReorder>['grip']>) {
  return (
    <button type="button" className="ad-grip" {...props}>
      <svg viewBox="0 0 10 16" width="10" height="16" aria-hidden>
        {[3, 8, 13].map((y) => [2.5, 7.5].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.4" />))}
      </svg>
    </button>
  )
}

function Remove({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className="ad-icon is-danger" onClick={onClick} aria-label={label} title="Delete">
      ×
    </button>
  )
}

const moveIn = <T,>(arr: T[], from: number, to: number) => {
  if (to < 0 || to >= arr.length) return arr
  const a = arr.slice()
  const [x] = a.splice(from, 1)
  a.splice(to, 0, x)
  return a
}

/** a list of one-line (or longer) texts, each editable, reorderable, removable */
export function StringList({ label, items, onChange, hint, what = 'line', multiline }: { label: string; items: string[]; onChange: (v: string[]) => void; hint?: string; what?: string; multiline?: boolean }) {
  const { list, drag, grip } = useReorder(items, onChange)
  return (
    <fieldset className="ad-strings">
      <legend>{label}</legend>
      {hint && <p className="ad-hint">{hint}</p>}
      <div className="ad-rows" ref={list}>
      {items.map((t, i) => (
        <div className={`ad-stringrow${drag === i ? ' is-dragging' : ''}`} key={i} data-row>
          <Grip {...grip(i, what)} />
          {multiline ? (
            <textarea aria-label={`${label} ${i + 1}`} value={t} rows={2} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} />
          ) : (
            <input aria-label={`${label} ${i + 1}`} value={t} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} />
          )}
          <Remove label={`Delete ${what} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      </div>
      <button type="button" className="ad-add" onClick={() => onChange([...items, ''])}>
        + Add {what}
      </button>
    </fieldset>
  )
}

/** tags: comma- or Enter-separated, shown as chips */
export function Tags({ label, items, onChange, hint }: { label: string; items: string[]; onChange: (v: string[]) => void; hint?: string }) {
  const [draft, setDraft] = useState('')
  const id = useId()
  const add = () => {
    const t = draft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (t.length) onChange([...items, ...t])
    setDraft('')
  }
  return (
    <div className="ad-field">
      <label htmlFor={id}>{label}</label>
      <div className="ad-tags">
        {items.map((t, i) => (
          <span className="ad-tag" key={`${t}-${i}`}>
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(items.filter((_, k) => k !== i))}>
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          placeholder="Type, then Enter"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              add()
            } else if (e.key === 'Backspace' && !draft && items.length) onChange(items.slice(0, -1))
          }}
          onBlur={add}
        />
      </div>
      {hint && <p className="ad-hint">{hint}</p>}
    </div>
  )
}

/** a list of records: each a card with a title line, open to edit, reorderable, removable */
export function RecordList<T>({
  label,
  items,
  onChange,
  make,
  title,
  render,
  what,
}: {
  label: string
  items: T[]
  onChange: (v: T[]) => void
  make: () => T
  title: (t: T) => string
  render: (t: T, set: (patch: Partial<T>) => void) => ReactNode
  what: string
}) {
  const [open, setOpen] = useState<number | null>(items.length ? 0 : null)
  const openRef = useRef(open)
  openRef.current = open
  // (the open card stays open as it, or a neighbour, moves)
  const { list, drag, grip } = useReorder(items, onChange, (from, to) => {
    const o = openRef.current
    if (o === null) return
    if (o === from) setOpen(to)
    else if (o === to) setOpen(from)
  })
  return (
    <section className="ad-records" aria-label={label}>
      <div className="ad-records-head">
        <h3>{label}</h3>
        <span className="ad-count">{items.length}</span>
      </div>
      <div className="ad-rows" ref={list}>
      {items.map((t, i) => {
        const isOpen = open === i
        return (
          <article className={`ad-card${isOpen ? ' is-open' : ''}${drag === i ? ' is-dragging' : ''}`} key={i} data-row>
            <header>
              <Grip {...grip(i, what)} />
              <button type="button" className="ad-cardtitle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                <span className="ad-n">{String(i + 1).padStart(2, '0')}</span>
                <span>{title(t) || <em>Untitled {what}</em>}</span>
                <i aria-hidden>{isOpen ? '−' : '+'}</i>
              </button>
              <Remove
                label={`Delete ${what} ${i + 1}`}
                onClick={() => {
                  if (!confirm(`Delete “${title(items[i]) || `this ${what}`}”? It goes when you publish; until then you can discard.`)) return
                  onChange(items.filter((_, j) => j !== i))
                  setOpen(null)
                }}
              />
            </header>
            {isOpen && <div className="ad-cardbody">{render(t, (patch) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x))))}</div>}
          </article>
        )
      })}
      </div>
      <button
        type="button"
        className="ad-add"
        onClick={() => {
          onChange([...items, make()])
          setOpen(items.length)
        }}
      >
        + Add {what}
      </button>
    </section>
  )
}

/** one choice from a short list */
export function Select({ label, value, options, onChange, hint }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void; hint?: string }) {
  const id = useId()
  return (
    <div className="ad-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {!options.includes(value) && <option value={value}>{value || 'Choose…'}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      {hint && <p className="ad-hint">{hint}</p>}
    </div>
  )
}

/** a yes/no switch */
export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="ad-field">
      <label className="ad-switch">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <i aria-hidden />
        <span>{label}</span>
      </label>
      {hint && <p className="ad-hint">{hint}</p>}
    </div>
  )
}

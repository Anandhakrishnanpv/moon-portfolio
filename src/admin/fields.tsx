import { useId, useState, type ReactNode } from 'react'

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

function RowTools({ i, n, move, remove, what }: { i: number; n: number; move: (from: number, to: number) => void; remove: (i: number) => void; what: string }) {
  return (
    <div className="ad-rowtools">
      <button type="button" className="ad-icon" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${what} ${i + 1} up`} title="Move up">
        ↑
      </button>
      <button type="button" className="ad-icon" onClick={() => move(i, i + 1)} disabled={i === n - 1} aria-label={`Move ${what} ${i + 1} down`} title="Move down">
        ↓
      </button>
      <button type="button" className="ad-icon is-danger" onClick={() => remove(i)} aria-label={`Delete ${what} ${i + 1}`} title="Delete">
        ×
      </button>
    </div>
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
  return (
    <fieldset className="ad-strings">
      <legend>{label}</legend>
      {hint && <p className="ad-hint">{hint}</p>}
      {items.map((t, i) => (
        <div className="ad-stringrow" key={i}>
          <span className="ad-n">{String(i + 1).padStart(2, '0')}</span>
          {multiline ? (
            <textarea aria-label={`${label} ${i + 1}`} value={t} rows={2} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} />
          ) : (
            <input aria-label={`${label} ${i + 1}`} value={t} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} />
          )}
          <RowTools i={i} n={items.length} what={what} move={(a, b) => onChange(moveIn(items, a, b))} remove={(k) => onChange(items.filter((_, j) => j !== k))} />
        </div>
      ))}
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
  return (
    <section className="ad-records" aria-label={label}>
      <div className="ad-records-head">
        <h3>{label}</h3>
        <span className="ad-count">{items.length}</span>
      </div>
      {items.map((t, i) => {
        const isOpen = open === i
        return (
          <article className={`ad-card${isOpen ? ' is-open' : ''}`} key={i}>
            <header>
              <button type="button" className="ad-cardtitle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                <span className="ad-n">{String(i + 1).padStart(2, '0')}</span>
                <span>{title(t) || <em>Untitled {what}</em>}</span>
                <i aria-hidden>{isOpen ? '−' : '+'}</i>
              </button>
              <RowTools
                i={i}
                n={items.length}
                what={what}
                move={(a, b) => {
                  onChange(moveIn(items, a, b))
                  if (open === a) setOpen(b)
                }}
                remove={(k) => {
                  if (!confirm(`Delete “${title(items[k]) || `this ${what}`}”? It goes when you publish; until then you can discard.`)) return
                  onChange(items.filter((_, j) => j !== k))
                  setOpen(null)
                }}
              />
            </header>
            {isOpen && <div className="ad-cardbody">{render(t, (patch) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x))))}</div>}
          </article>
        )
      })}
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

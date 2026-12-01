import { GLYPHS, splitWord } from '../content/wordGlyphs'

/**
 * A word logo (content/wordGlyphs.ts): the phrase as text, with one letter of its key word swapped for a symbol of
 * what it means, drawn in the text's own colour and weight and sized to the letter it stands for (a capital's
 * height, or a small letter's). Screen readers get the plain words. `all`: every key word gets its symbol, not
 * only the first.
 */
export function Wordmark({ text, all = false, className }: { text: string; all?: boolean; className?: string }) {
  const parts = splitWord(text, all)
  if (parts.length === 1 && typeof parts[0] === 'string') return <>{text}</>
  return (
    <span className={`wm${className ? ' ' + className : ''}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {parts.map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <Glyph key={i} name={p.glyph} small={isSmall(p.letter)} />))}
      </span>
    </span>
  )
}

// a small letter without an ascender (o, u, …) is drawn at the x-height; capitals, i and l at the cap height
const isSmall = (c: string) => c === c.toLowerCase() && !'bdfhiklt'.includes(c)

export function Glyph({ name, small }: { name: string; small?: boolean }) {
  const g = GLYPHS[name]
  if (!g) return null
  return (
    <svg className={`wm__g${small ? ' is-small' : ''}`} viewBox={`-1.5 -1.5 ${g.w + 3} 27`} preserveAspectRatio="xMidYMax meet">
      {g.faint?.map((d, i) => <path key={'f' + i} d={d} className="wm__faint" />)}
      {g.fill?.map((d, i) => <path key={'p' + i} d={d} className="wm__fill" />)}
      {g.stroke?.map((d, i) => <path key={'s' + i} d={d} className="wm__stroke" />)}
    </svg>
  )
}

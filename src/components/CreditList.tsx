import { CREDITS, CREDITS_NOTE } from '../content/credits'
import '../styles/credits.css'

/** The models' and textures' makers, with their licences (content/credits.ts). */
export function CreditList() {
  return (
    <div className="credits">
      <ul className="credits__list">
        {CREDITS.map((c) => (
          <li key={c.title}>
            <span className="credits__use">{c.use}</span>
            <span className="credits__work">
              <a href={c.href} target="_blank" rel="noreferrer">
                {c.title}
              </a>
              {c.by !== c.title && <> by {c.by}</>}
            </span>
            <span className="credits__licence">
              {c.licenceHref ? (
                <a href={c.licenceHref} target="_blank" rel="noreferrer">
                  {c.licence}
                </a>
              ) : (
                c.licence
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="credits__note">{CREDITS_NOTE}</p>
    </div>
  )
}

/** The same, folded away until asked for (the end of the work page). */
export function CreditFold() {
  return (
    <details className="credits-fold">
      <summary>Model and texture credits</summary>
      <CreditList />
    </details>
  )
}

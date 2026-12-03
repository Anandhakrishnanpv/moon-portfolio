import { Fragment, type ReactNode } from 'react'
import { PORTFOLIO, jobDates } from './portfolioData'
import { OWNER } from './work'
import { ProjectMedia } from '../components/ProjectMedia'

/**
 * Each portfolio section's content, by station id (content/stations.ts), rendered in the station panel
 * (components/StationUI.tsx), the tour and the phone and desktop pages. Built from content/portfolio.json (the
 * admin panel edits it); the markup and classes are the page's own.
 */

/** text with **figures** set off in gold */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g)
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <b className="cv-stat" key={i}>
            {p}
          </b>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

const D = PORTFOLIO
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const bare = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')

export const SECTION_CONTENT: Record<string, ReactNode> = {
  start: (
    <>
      <h3 className="cv-name">{D.owner.name}</h3>
      <p className="cv-role">{D.owner.role}</p>
      <p>
        Follow the gold route on the minimap to each station. Press <kbd>Q</kbd> to drive there and <kbd>E</kbd> to open a station.
      </p>
    </>
  ),

  about: (
    <>
      <h3>Career objective</h3>
      <p>{D.about.objective}</p>
      {D.about.interpersonal.length > 0 && (
        <>
          <h3>Interpersonal skills</h3>
          <ul className="cv-list">
            {D.about.interpersonal.map((t, i) => (
              <li key={i}>
                <Rich text={t} />
              </li>
            ))}
          </ul>
        </>
      )}
      {D.about.activities.length > 0 && (
        <>
          <h3>Extra-curricular activities</h3>
          <ul className="cv-items">
            {D.about.activities.map((a, i) => (
              <li key={i}>
                <p className="cv-row">
                  <strong>{a.title}</strong>
                  <span className="cv-date">{a.date}</span>
                </p>
                {a.text && <p>{a.text}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  ),

  skills: (
    <dl className="cv-skills">
      {D.skills.map((g, i) => (
        <Fragment key={i}>
          <dt>{g.group}</dt>
          <dd>
            {g.items.map((s, k) => (
              <Fragment key={k}>
                {k > 0 && ', '}
                <span>{s}</span>
              </Fragment>
            ))}
          </dd>
        </Fragment>
      ))}
    </dl>
  ),

  projects: (
    <>
      {D.projects.map((p) => (
        <section className="cv-entry" aria-labelledby={`cv-${p.id || slug(p.title)}`} key={p.id || p.title}>
          <div className="cv-row">
            <h3 id={`cv-${p.id || slug(p.title)}`}>{p.title}</h3>
            <span className="cv-date">{p.date}</span>
          </div>
          {p.kind && <p className="cv-meta">{p.kind}</p>}
          {p.media && p.media.length > 0 && <ProjectMedia items={p.media} title={p.title} />}
          <ul className="cv-list">
            {p.points.map((t, i) => (
              <li key={i}>
                <Rich text={t} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  ),

  experience: (
    <>
      {D.experience.jobs.length > 0 && (
        <>
          <h3>Work experience</h3>
          <ul className="cv-items">
            {D.experience.jobs.map((j, i) => {
              const dates = jobDates(j)
              const meta = [j.company, j.type, j.location].filter(Boolean).join(' · ')
              return (
                <li key={i}>
                  {dates ? (
                    <p className="cv-row">
                      <strong>{j.title}</strong>
                      <span className="cv-date">{dates}</span>
                    </p>
                  ) : (
                    <p>
                      <strong>{j.title}</strong>
                    </p>
                  )}
                  {meta && <p className="cv-meta">{meta}</p>}
                  {j.points.length > 0 && (
                    <ul className="cv-list">
                      {j.points.map((t, k) => (
                        <li key={k}>
                          <Rich text={t} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {D.experience.achievements.length > 0 && (
        <>
          <h3>Achievements</h3>
          <ul className="cv-list">
            {D.experience.achievements.map((t, i) => (
              <li key={i}>
                <Rich text={t} />
              </li>
            ))}
          </ul>
        </>
      )}
      {D.experience.workshops.length > 0 && (
        <>
          <h3>Workshops attended</h3>
          <ul className="cv-items">
            {D.experience.workshops.map((w, i) => (
              <li key={i}>
                <p className="cv-row">
                  <strong>{w.title}</strong>
                  <span className="cv-date">{w.date}</span>
                </p>
                <p className="cv-meta">{w.place}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  ),

  education: (
    <ul className="cv-items">
      {D.education.map((e, i) => (
        <li key={i}>
          <p className="cv-row">
            <strong>{e.degree}</strong>
            <span className="cv-date">{e.date}</span>
          </p>
          <p className="cv-meta">{e.school}</p>
          {e.score && <p>{e.score}</p>}
        </li>
      ))}
    </ul>
  ),

  certifications: (
    <ul className="cv-items">
      {D.certifications.map((c, i) => (
        <li key={i}>
          <p className="cv-row">
            <strong>{c.title}</strong>
            <span className="cv-date">{c.date}</span>
          </p>
          <p className="cv-meta">{c.issuer}</p>
        </li>
      ))}
    </ul>
  ),

  contact: (
    <dl className="cv-contact">
      <dt>Email</dt>
      <dd>
        <a href={`mailto:${OWNER.email}`}>{OWNER.email}</a>
      </dd>
      <dt>Phone</dt>
      <dd>
        <a href={OWNER.phoneHref}>{OWNER.phone}</a>
      </dd>
      <dt>LinkedIn</dt>
      <dd>
        <a href={OWNER.linkedin} target="_blank" rel="noreferrer">
          {bare(OWNER.linkedin)}
        </a>
      </dd>
      <dt>GitHub</dt>
      <dd>
        <a href={OWNER.github} target="_blank" rel="noreferrer">
          {bare(OWNER.github)}
        </a>
      </dd>
    </dl>
  ),
}

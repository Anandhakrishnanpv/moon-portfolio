import raw from './portfolio.json'

/**
 * The portfolio's content: every fact on the site, in one file (content/portfolio.json) — edited from the admin
 * panel (admin.html → src/admin), which commits it to the repository; the site rebuilds from it. The rest of the
 * content modules (work.ts, sections.tsx) only shape it for the page.
 *
 * In text, **bold** marks a figure to set off (the gold numerals in the projects).
 */
export interface Portfolio {
  owner: { name: string; first: string; last: string; role: string; monogram: string; email: string; phone: string; linkedin: string; github: string }
  intros: Record<string, { title: string; kicker: string; lead: string; chip?: string }>
  about: { objective: string; interpersonal: string[]; activities: { title: string; date: string; text: string }[] }
  skills: { group: string; items: string[] }[]
  projects: {
    id: string
    title: string
    date: string
    year: string
    kind: string
    summary: string
    points: string[]
    stats: { value: string; label: string }[]
    highlights: string[]
    stack: string[]
    /** images, GIFs and videos: the first leads the project's gallery */
    media?: Media[]
    /** where to see it: the live site, the source… */
    links?: { label: string; url: string }[]
  }[]
  experience: {
    /** work experience: jobs, internships, freelance — most recent first */
    jobs: Job[]
    achievements: string[]
    workshops: { title: string; date: string; place: string }[]
  }
  education: { degree: string; date: string; school: string; score: string }[]
  certifications: { title: string; date: string; issuer: string }[]
}

/** a picture or a film of the work: `src` is a file in the repository's public/media (uploaded from the admin
 * panel), or a full https:// address */
export interface Media {
  src: string
  type: 'image' | 'video'
  alt: string
  caption: string
}

export const JOB_TYPES = ['Full-time', 'Part-time', 'Internship', 'Freelance', 'Contract', 'Volunteer'] as const
export interface Job {
  title: string
  company: string
  type: string
  location: string
  /** e.g. "Jun 2025"; an empty end with `current` reads "Present" */
  start: string
  end: string
  current: boolean
  points: string[]
}
/** "Jun 2025 – Present", "Jan – May 2024", or just one date */
export const jobDates = (j: Job) => {
  const end = j.current ? 'Present' : j.end
  return j.start && end ? `${j.start} – ${end}` : j.start || end
}

export const SECTION_IDS = ['start', 'about', 'skills', 'projects', 'experience', 'education', 'certifications', 'contact'] as const

export const PORTFOLIO = raw as Portfolio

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
  }[]
  experience: {
    internships: { role: string; org: string; date: string }[]
    achievements: string[]
    workshops: { title: string; date: string; place: string }[]
  }
  education: { degree: string; date: string; school: string; score: string }[]
  certifications: { title: string; date: string; issuer: string }[]
}

export const SECTION_IDS = ['start', 'about', 'skills', 'projects', 'experience', 'education', 'certifications', 'contact'] as const

export const PORTFOLIO = raw as Portfolio

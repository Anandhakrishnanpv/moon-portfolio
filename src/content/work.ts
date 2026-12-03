/**
 * "View the Work" (components/Tour.tsx): how each section is introduced on the page, and the projects as
 * case studies. Every fact is from content/portfolio.json (edited from the admin panel); the kickers and leads only frame it.
 */
import { PORTFOLIO } from './portfolioData'

const O = PORTFOLIO.owner
export const OWNER = {
  ...O,
  phoneHref: `tel:${O.phone.replace(/[^+\d]/g, '')}`,
}

export interface SectionIntro {
  id: string
  title: string
  kicker: string // the mono label over the title
  lead: string // one line under it
  chip?: string // what's inside, in a few words (the station's preview in the world)
}

export const INTROS: Record<string, SectionIntro> = Object.fromEntries(Object.entries(PORTFOLIO.intros).map(([id, v]) => [id, { id, ...v }]))

export interface CaseStudy {
  id: string
  title: string
  year: string
  kind: string
  summary: string
  stats: { value: string; label: string }[]
  points: string[]
  stack: string[]
}

export const CASE_STUDIES: CaseStudy[] = PORTFOLIO.projects.map((p) => ({
  id: p.id,
  title: p.title,
  year: p.year,
  kind: p.kind,
  summary: p.summary,
  stats: p.stats,
  points: p.highlights,
  stack: p.stack,
}))

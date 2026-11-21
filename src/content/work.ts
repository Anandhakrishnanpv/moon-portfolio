/**
 * "View the Work" (components/Tour.tsx): how each section is introduced on the page, and the projects as
 * case studies. Every fact is from the résumé (content/sections.tsx); the kickers and leads only frame it.
 */
export const OWNER = {
  name: 'Anandhakrishnan P V',
  first: 'Anandhakrishnan',
  last: 'P V',
  role: 'Software Developer',
  monogram: 'AP',
  email: 'ananthak676@gmail.com',
  phone: '+91 81130 28055',
  phoneHref: 'tel:+918113028055',
  linkedin: 'https://linkedin.com/in/anandhakrishnan-pv',
  github: 'https://github.com/Anandhakrishnanpv',
}

export interface SectionIntro {
  id: string
  title: string
  kicker: string // the mono label over the title
  lead: string // one line under it
  chip?: string // what's inside, in a few words (the station's preview in the world)
}

export const INTROS: Record<string, SectionIntro> = {
  start: { id: 'start', title: 'Mission brief', kicker: 'Landing site', lead: 'Who built this moon, and how to read it: start here.', chip: 'Profile' },
  about: { id: 'about', title: 'About', kicker: 'Mission profile', lead: 'Python, Java, web applications and databases — built to scale and to be kept.', chip: 'Profile · objective' },
  skills: { id: 'skills', title: 'Skills', kicker: 'Instrument payload', lead: 'The languages, platforms and practices I work with.', chip: '4 skill groups' },
  projects: { id: 'projects', title: 'Selected work', kicker: 'Field experiments', lead: 'Two projects, from a machine-learning pipeline to a working point of sale.', chip: '2 case studies' },
  experience: { id: 'experience', title: 'Experience', kicker: 'Flight record', lead: 'An internship, a flagship event’s website and the workshops along the way.', chip: 'Internship · 2 workshops' },
  education: { id: 'education', title: 'Education', kicker: 'Training', lead: 'Computer applications, from the bachelor’s to the master’s in progress.', chip: '4 records' },
  certifications: { id: 'certifications', title: 'Certifications', kicker: 'Credentials', lead: 'Cloud, security and office certifications.', chip: '4 credentials' },
  contact: { id: 'contact', title: 'Contact', kicker: 'Open channel', lead: 'Available for software development roles.', chip: '4 channels' },
}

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

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'ids',
    title: 'Intrusion Detection System',
    year: '2025',
    kind: 'Machine learning project',
    summary: 'A machine learning–based intrusion detection system on the CIC-IDS 2018 dataset: an end-to-end pipeline in Python, Pandas and Scikit-learn.',
    stats: [
      { value: '92%', label: 'Detection accuracy' },
      { value: '+25%', label: 'Minority attack detection' },
      { value: '−40%', label: 'Feature dimensionality' },
      { value: '15+', label: 'Attack categories visualised' },
    ],
    points: [
      'Optimized an SVM classifier with GridSearchCV to 92% detection accuracy',
      'Improved minority attack detection by 25% using SMOTE',
      'Reduced feature dimensionality by 40% with PCA',
      'Visualized patterns across 15+ network attack categories using Matplotlib',
    ],
    stack: ['Python', 'Pandas', 'Scikit-learn', 'SVM', 'SMOTE', 'PCA', 'Matplotlib'],
  },
  {
    id: 'pos',
    title: 'Point of Sale Management System',
    year: 'Jan – May 2024',
    kind: 'Group project · team of 2',
    summary: 'A web-based POS application that automates canteen operations: order management, billing and daily revenue tracking.',
    stats: [
      { value: '3', label: 'Operations automated: orders, billing, revenue' },
      { value: '2', label: 'Developers' },
    ],
    points: [
      'Real-time order processing, invoicing and a product management dashboard, improving transaction efficiency and workflow',
      'A user-friendly interface that let staff manage daily activities with minimal training and less manual effort',
    ],
    stack: ['HTML', 'CSS', 'JavaScript', 'PHP', 'Bootstrap'],
  },
]

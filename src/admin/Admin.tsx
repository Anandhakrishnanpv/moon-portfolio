import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Portfolio } from '../content/portfolioData'
import { JOB_TYPES, SECTION_IDS, jobDates, type Job } from '../content/portfolioData'
import { DEFAULT_REPO, GitHub, GitHubError, type Commit, type RepoRef, type Run } from './github'
import { Field, RecordList, Select, StringList, Tags, Toggle } from './fields'
import { MediaEditor } from './MediaEditor'

/**
 * Mission control: the portfolio's admin panel (admin.html). Sign in with a GitHub token; the content
 * (src/content/portfolio.json) loads from the repository; every edit is kept as a draft on this device until it's
 * published — one commit — after which GitHub Pages rebuilds the site (its progress shown here). The history lists
 * every published version, any of which can be brought back as a draft.
 */

type Section = 'profile' | 'intros' | 'about' | 'skills' | 'projects' | 'experience' | 'education' | 'certifications' | 'history' | 'settings'
const NAV: { id: Section; label: string; group: string }[] = [
  { id: 'profile', label: 'Profile', group: 'Content' },
  { id: 'intros', label: 'Section intros', group: 'Content' },
  { id: 'about', label: 'About', group: 'Content' },
  { id: 'skills', label: 'Skills', group: 'Content' },
  { id: 'projects', label: 'Projects', group: 'Content' },
  { id: 'experience', label: 'Experience', group: 'Content' },
  { id: 'education', label: 'Education', group: 'Content' },
  { id: 'certifications', label: 'Certifications', group: 'Content' },
  { id: 'history', label: 'History', group: 'Site' },
  { id: 'settings', label: 'Settings', group: 'Site' },
]
const SITE_URL = 'https://anandhakrishnanpv.github.io/moon-portfolio/'
const K_TOKEN = 'mp-admin-token'
const K_REPO = 'mp-admin-repo'
const K_DRAFT = 'mp-admin-draft'

const store = {
  get(k: string) {
    try {
      return sessionStorage.getItem(k) ?? localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set(k: string, v: string, persist: boolean) {
    try {
      ;(persist ? localStorage : sessionStorage).setItem(k, v)
    } catch {
      /* (private mode) */
    }
  },
  del(k: string) {
    try {
      sessionStorage.removeItem(k)
      localStorage.removeItem(k)
    } catch {
      /* */
    }
  },
}
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40)
const stringify = (d: Portfolio) => JSON.stringify(d, null, 2) + '\n'
const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** content from before work experience existed (an internships list): its entries become jobs */
function upgrade(d: Portfolio): Portfolio {
  const ex = d.experience as Portfolio['experience'] & { internships?: { role: string; org: string; date: string }[] }
  if (ex.jobs) return d
  const jobs: Job[] = (ex.internships ?? []).map((i) => ({ title: i.role, company: i.org, type: 'Internship', location: '', start: i.date ?? '', end: '', current: false, points: [] }))
  const { internships: _drop, ...rest } = ex
  void _drop
  return { ...d, experience: { ...rest, jobs } }
}

/** what's missing that the site needs */
function problems(d: Portfolio): string[] {
  const p: string[] = []
  if (!d.owner.name.trim()) p.push('Profile: the name is empty')
  if (!d.owner.email.trim()) p.push('Profile: the email is empty')
  for (const id of SECTION_IDS) if (!d.intros[id]?.title.trim()) p.push(`Section intros: “${id}” has no title`)
  d.projects.forEach((x, i) => !x.title.trim() && p.push(`Projects: project ${i + 1} has no title`))
  d.experience.jobs.forEach((x, i) => !x.title.trim() && p.push(`Experience: role ${i + 1} has no job title`))
  d.experience.jobs.forEach((x) => x.title.trim() && !x.company.trim() && p.push(`Experience: “${x.title}” has no company`))
  d.education.forEach((x, i) => !x.degree.trim() && p.push(`Education: entry ${i + 1} has no degree`))
  d.certifications.forEach((x, i) => !x.title.trim() && p.push(`Certifications: entry ${i + 1} has no title`))
  return p
}

/** which parts differ from the published version */
function changedParts(a: Portfolio, b: Portfolio) {
  const keys: (keyof Portfolio)[] = ['owner', 'intros', 'about', 'skills', 'projects', 'experience', 'education', 'certifications']
  return keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
}

export function Admin() {
  const [token, setToken] = useState(() => store.get(K_TOKEN) ?? '')
  const [repo, setRepo] = useState<RepoRef>(() => {
    try {
      return { ...DEFAULT_REPO, ...JSON.parse(store.get(K_REPO) ?? '{}') }
    } catch {
      return DEFAULT_REPO
    }
  })
  const gh = useMemo(() => (token ? new GitHub(token, repo) : null), [token, repo])
  const [phase, setPhase] = useState<'signin' | 'loading' | 'ready' | 'error'>(token ? 'loading' : 'signin')
  const [me, setMe] = useState<{ login: string; avatar: string; canWrite: boolean; repoUrl: string } | null>(null)
  const [err, setErr] = useState('')
  const [published, setPublished] = useState<Portfolio | null>(null)
  const [data, setData] = useState<Portfolio | null>(null)
  const [sha, setSha] = useState('')
  const [section, setSection] = useState<Section>('profile')
  const [toast, setToast] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [dialog, setDialog] = useState(false)
  const [message, setMessage] = useState('')
  const [run, setRun] = useState<Run | null>(null)
  const [watching, setWatching] = useState(false)
  const [history, setHistory] = useState<Commit[] | null>(null)
  const [navOpen, setNavOpen] = useState(false)

  const say = useCallback((kind: 'ok' | 'err' | 'info', text: string) => {
    setToast({ kind, text })
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 5200)
  }, [])

  // sign in and load
  const load = useCallback(
    async (g: GitHub) => {
      setPhase('loading')
      setErr('')
      try {
        const who = await g.whoami()
        setMe(who)
        const { text, sha } = await g.load()
        const pub = upgrade(JSON.parse(text) as Portfolio)
        setPublished(pub)
        setSha(sha)
        // a draft left on this device, made against this same version: offered back
        const raw = store.get(K_DRAFT)
        const draft = raw ? (JSON.parse(raw) as { sha: string; data: Portfolio }) : null
        if (draft && draft.sha === sha && stringify(draft.data) !== stringify(pub)) {
          setData(upgrade(draft.data))
          say('info', 'Your unpublished draft from last time is back.')
        } else {
          if (draft && draft.sha !== sha) store.del(K_DRAFT)
          setData(structuredClone(pub))
        }
        setPhase('ready')
        void g.latestRun().then(setRun)
      } catch (e) {
        const st = e instanceof GitHubError ? e.status : 0
        setErr(
          st === 401
            ? 'GitHub didn’t accept that token. Check it was copied whole and hasn’t expired.'
            : st === 404
              ? `Couldn’t find ${repo.owner}/${repo.repo} or its content file with this token. Give the token access to that repository (Contents: read and write).`
              : `Couldn’t reach GitHub: ${(e as Error).message}. Check your connection and try again.`,
        )
        setPhase(st === 401 ? 'signin' : 'error')
      }
    },
    [repo.owner, repo.repo, say],
  )
  useEffect(() => {
    if (gh && phase === 'loading' && !data) void load(gh)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gh])

  // the draft, kept on this device as it's edited
  const dirty = !!data && !!published && stringify(data) !== stringify(published)
  useEffect(() => {
    if (!data || !sha) return
    if (dirty) store.set(K_DRAFT, JSON.stringify({ sha, data }), true)
    else store.del(K_DRAFT)
  }, [data, sha, dirty])
  // (leaving with unpublished changes: the browser asks)
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', h)
    return () => removeEventListener('beforeunload', h)
  }, [dirty])

  // the deploy after a publish: watched until it finishes
  const watch = useRef(0)
  useEffect(() => {
    if (!watching || !gh) return
    const id = ++watch.current
    const t0 = Date.now()
    const tick = async () => {
      if (id !== watch.current) return
      const r = await gh.latestRun()
      if (id !== watch.current) return
      setRun(r)
      if (r && r.status === 'completed' && Date.now() - t0 > 8000) {
        setWatching(false)
        say(r.conclusion === 'success' ? 'ok' : 'err', r.conclusion === 'success' ? 'Live: the site is updated.' : 'The site’s rebuild failed. Open the deploy log for why.')
        return
      }
      if (Date.now() - t0 < 6 * 60 * 1000) window.setTimeout(tick, 6000)
      else setWatching(false)
    }
    window.setTimeout(tick, 4000)
  }, [watching, gh, say])

  const openHistory = useCallback(async () => {
    if (!gh) return
    setHistory(null)
    try {
      setHistory(await gh.history())
    } catch (e) {
      say('err', `Couldn’t load the history: ${(e as Error).message}`)
      setHistory([])
    }
  }, [gh, say])
  useEffect(() => {
    if (section === 'history') void openHistory()
  }, [section, openHistory])

  const publish = async () => {
    if (!gh || !data) return
    setPublishing(true)
    try {
      const msg = message.trim() || `Content: ${changedParts(published!, data).join(', ') || 'update'}`
      const r = await gh.save(stringify(data), sha, msg)
      setSha(r.sha)
      setPublished(structuredClone(data))
      store.del(K_DRAFT)
      setDialog(false)
      setMessage('')
      say('ok', 'Published. The site is rebuilding: about a minute.')
      setWatching(true)
    } catch (e) {
      const st = e instanceof GitHubError ? e.status : 0
      if (st === 409)
        say('err', 'The content changed on GitHub since you loaded it (another edit, or another tab). Your draft is kept: reload to get the latest, then redo your changes.')
      else if (st === 403 || st === 404) say('err', 'This token can read but not write. Give it Contents: read and write on the repository.')
      else say('err', `Couldn’t publish: ${(e as Error).message}. Your draft is kept; try again.`)
    } finally {
      setPublishing(false)
    }
  }

  const signIn = (t: string, persist: boolean) => {
    store.set(K_TOKEN, t.trim(), persist)
    setData(null)
    setToken(t.trim())
    setPhase('loading')
  }
  const signOut = () => {
    if (dirty && !confirm('Sign out with unpublished changes? They stay saved as a draft on this device.')) return
    store.del(K_TOKEN)
    setToken('')
    setMe(null)
    setData(null)
    setPublished(null)
    setPhase('signin')
  }

  if (phase === 'signin' || (!token && phase !== 'loading')) return <SignIn onSignIn={signIn} error={err} />
  if (phase === 'loading' || !data || !published)
    return (
      <div className="ad-center">
        {phase === 'error' ? (
          <div className="ad-panel ad-narrow">
            <p className="ad-kicker">Mission control</p>
            <h1>Something’s in the way</h1>
            <p className="ad-lead">{err}</p>
            <div className="ad-actions">
              <button type="button" className="ad-btn is-primary" onClick={() => gh && void load(gh)}>
                Try again
              </button>
              <button type="button" className="ad-btn" onClick={signOut}>
                Use another token
              </button>
            </div>
          </div>
        ) : (
          <p className="ad-loading">
            <span /> Loading the content…
          </p>
        )}
      </div>
    )

  const set = (patch: Partial<Portfolio>) => setData((d) => (d ? { ...d, ...patch } : d))
  const parts = changedParts(published, data)
  const issues = problems(data)

  return (
    <div className={`ad${navOpen ? ' is-nav' : ''}`}>
      <aside className="ad-side">
        <div className="ad-brand">
          <span className="ad-dot" aria-hidden />
          <div>
            <b>Mission control</b>
            <small>{data.owner.name || 'Portfolio'}</small>
          </div>
        </div>
        <nav aria-label="Admin sections">
          {['Content', 'Site'].map((g) => (
            <div key={g} className="ad-navgroup">
              <p>{g}</p>
              {NAV.filter((n) => n.group === g).map((n) => (
                <button
                  type="button"
                  key={n.id}
                  className={section === n.id ? 'is-on' : ''}
                  aria-current={section === n.id ? 'page' : undefined}
                  onClick={() => {
                    setSection(n.id)
                    setNavOpen(false)
                  }}
                >
                  {n.label}
                  {parts.includes(n.id === 'profile' ? 'owner' : (n.id as keyof Portfolio)) && <i className="ad-changed" title="Changed" aria-label="changed" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="ad-user">
          {me && <img src={me.avatar} alt="" width={28} height={28} />}
          <div>
            <b>{me?.login}</b>
            <small>{me?.canWrite ? 'Can publish' : 'Read only'}</small>
          </div>
          <button type="button" className="ad-link" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="ad-main">
        <header className="ad-top">
          <button type="button" className="ad-icon ad-menu" aria-label="Sections" aria-expanded={navOpen} onClick={() => setNavOpen((o) => !o)}>
            ≡
          </button>
          <div className="ad-status" aria-live="polite">
            {dirty ? (
              <span className="is-dirty">
                <i /> Unpublished changes · {parts.length} {parts.length === 1 ? 'part' : 'parts'}
              </span>
            ) : (
              <span>
                <i /> Everything published
              </span>
            )}
            {run && (
              <a className={`ad-run is-${run.status === 'completed' ? (run.conclusion ?? 'unknown') : 'running'}`} href={run.url} target="_blank" rel="noreferrer">
                {run.status !== 'completed' ? 'Site rebuilding…' : run.conclusion === 'success' ? `Live · ${ago(run.created)}` : `Rebuild ${run.conclusion}`}
              </a>
            )}
          </div>
          <div className="ad-actions">
            <a className="ad-btn" href={SITE_URL} target="_blank" rel="noreferrer">
              View site ↗
            </a>
            <button
              type="button"
              className="ad-btn"
              disabled={!dirty}
              onClick={() => confirm('Discard every unpublished change?') && setData(structuredClone(published))}
            >
              Discard
            </button>
            <button type="button" className="ad-btn is-primary" disabled={!dirty || !me?.canWrite} onClick={() => setDialog(true)}>
              Publish
            </button>
          </div>
        </header>

        <div className="ad-content">
          {section === 'profile' && (
            <Page title="Profile" lead="Who you are, and how to reach you: the name and role on every page, and the contact links.">
              <div className="ad-grid">
                <Field label="Full name" required value={data.owner.name} onChange={(v) => set({ owner: { ...data.owner, name: v } })} />
                <Field label="Role" value={data.owner.role} onChange={(v) => set({ owner: { ...data.owner, role: v } })} placeholder="Software Developer" />
                <Field label="First name (big)" value={data.owner.first} onChange={(v) => set({ owner: { ...data.owner, first: v } })} hint="Set large on the start page" />
                <Field label="Last name (gold italic)" value={data.owner.last} onChange={(v) => set({ owner: { ...data.owner, last: v } })} />
                <Field label="Monogram" value={data.owner.monogram} onChange={(v) => set({ owner: { ...data.owner, monogram: v.slice(0, 3) } })} hint="Two or three letters" />
                <Field label="Email" type="email" required value={data.owner.email} onChange={(v) => set({ owner: { ...data.owner, email: v } })} />
                <Field label="Phone" type="tel" value={data.owner.phone} onChange={(v) => set({ owner: { ...data.owner, phone: v } })} hint="As shown, e.g. +91 81130 28055" />
                <Field label="LinkedIn URL" type="url" value={data.owner.linkedin} onChange={(v) => set({ owner: { ...data.owner, linkedin: v } })} />
                <Field label="GitHub URL" type="url" value={data.owner.github} onChange={(v) => set({ owner: { ...data.owner, github: v } })} />
              </div>
            </Page>
          )}

          {section === 'intros' && (
            <Page title="Section intros" lead="How each section opens: its title, the small label above it, and one line under it.">
              {SECTION_IDS.map((id) => {
                const it = data.intros[id] ?? { title: '', kicker: '', lead: '', chip: '' }
                const up = (patch: Partial<typeof it>) => set({ intros: { ...data.intros, [id]: { ...it, ...patch } } })
                return (
                  <section className="ad-panel ad-intro" key={id}>
                    <p className="ad-kicker">{id}</p>
                    <div className="ad-grid">
                      <Field label="Title" required value={it.title} onChange={(v) => up({ title: v })} />
                      <Field label="Label above" value={it.kicker} onChange={(v) => up({ kicker: v })} />
                    </div>
                    <Field label="Line under" value={it.lead} onChange={(v) => up({ lead: v })} />
                    <Field label="Preview in the 3D world" value={it.chip ?? ''} onChange={(v) => up({ chip: v })} hint="A few words, e.g. “2 case studies”" />
                  </section>
                )
              })}
            </Page>
          )}

          {section === 'about' && (
            <Page title="About" lead="Your objective, your strengths and what you do beyond work.">
              <Field label="Career objective" multiline value={data.about.objective} onChange={(v) => set({ about: { ...data.about, objective: v } })} />
              <StringList label="Interpersonal skills" what="skill" items={data.about.interpersonal} onChange={(v) => set({ about: { ...data.about, interpersonal: v } })} />
              <RecordList
                label="Extra-curricular activities"
                what="activity"
                items={data.about.activities}
                onChange={(v) => set({ about: { ...data.about, activities: v } })}
                make={() => ({ title: '', date: '', text: '' })}
                title={(a) => a.title}
                render={(a, up) => (
                  <>
                    <div className="ad-grid">
                      <Field label="Title" required value={a.title} onChange={(v) => up({ title: v })} />
                      <Field label="Dates" value={a.date} onChange={(v) => up({ date: v })} placeholder="2019 – 2021" />
                    </div>
                    <Field label="Description" multiline value={a.text} onChange={(v) => up({ text: v })} />
                  </>
                )}
              />
            </Page>
          )}

          {section === 'skills' && (
            <Page title="Skills" lead="Your skills in groups. They also run along the phone page’s marquee.">
              <RecordList
                label="Skill groups"
                what="group"
                items={data.skills}
                onChange={(v) => set({ skills: v })}
                make={() => ({ group: '', items: [] })}
                title={(g) => `${g.group}${g.items.length ? ` · ${g.items.length}` : ''}`}
                render={(g, up) => (
                  <>
                    <Field label="Group name" required value={g.group} onChange={(v) => up({ group: v })} placeholder="Programming languages" />
                    <Tags label="Skills" items={g.items} onChange={(v) => up({ items: v })} hint="Type a skill and press Enter (or paste a comma-separated list)" />
                  </>
                )}
              />
            </Page>
          )}

          {section === 'projects' && (
            <Page title="Projects" lead="Your work, as it appears in the sections and as case studies.">
              <RecordList
                label="Projects"
                what="project"
                items={data.projects}
                onChange={(v) => set({ projects: v })}
                make={() => ({ id: '', title: '', date: '', year: '', kind: '', summary: '', points: [], stats: [], highlights: [], stack: [], media: [] })}
                title={(p) => p.title}
                render={(p, up) => (
                  <>
                    <div className="ad-grid">
                      <Field label="Title" required value={p.title} onChange={(v) => up({ title: v, id: p.id || slug(v) })} />
                      <Field label="Kind" value={p.kind} onChange={(v) => up({ kind: v })} placeholder="Machine Learning Project" />
                      <Field label="Dates" value={p.date} onChange={(v) => up({ date: v })} placeholder="Jan 2024 – May 2024" />
                      <Field label="Short date" value={p.year} onChange={(v) => up({ year: v })} placeholder="2024" hint="On the case study" />
                    </div>
                    <Field label="Summary" multiline value={p.summary} onChange={(v) => up({ summary: v })} />
                    <section className="ad-panel ad-sub">
                      <h3>Images, GIFs and videos</h3>
                      <MediaEditor items={p.media ?? []} onChange={(v) => up({ media: v })} gh={gh} project={p.id || p.title} say={say} />
                    </section>
                    <StringList label="What you did" what="point" multiline items={p.points} onChange={(v) => up({ points: v })} hint="Wrap a figure in **double stars** to set it in gold: **92%**" />
                    <RecordList
                      label="Key figures"
                      what="figure"
                      items={p.stats}
                      onChange={(v) => up({ stats: v })}
                      make={() => ({ value: '', label: '' })}
                      title={(s) => (s.value ? `${s.value} · ${s.label}` : s.label)}
                      render={(s, us) => (
                        <div className="ad-grid">
                          <Field label="Figure" value={s.value} onChange={(v) => us({ value: v })} placeholder="92%" />
                          <Field label="What it measures" value={s.label} onChange={(v) => us({ label: v })} placeholder="Detection accuracy" />
                        </div>
                      )}
                    />
                    <StringList label="Case study highlights" what="highlight" multiline items={p.highlights} onChange={(v) => up({ highlights: v })} />
                    <Tags label="Built with" items={p.stack} onChange={(v) => up({ stack: v })} />
                    <Field label="ID" value={p.id} onChange={(v) => up({ id: slug(v) })} hint="Used in links; letters, numbers and dashes" />
                  </>
                )}
              />
            </Page>
          )}

          {section === 'experience' && (
            <Page title="Experience" lead="Your work experience — jobs, internships, freelance — then achievements and workshops. Most recent first.">
              <RecordList
                label="Work experience"
                what="role"
                items={data.experience.jobs}
                onChange={(v) => set({ experience: { ...data.experience, jobs: v } })}
                make={() => ({ title: '', company: '', type: 'Full-time', location: '', start: '', end: '', current: false, points: [] })}
                title={(j) => [j.title, j.company].filter(Boolean).join(' · ') + (jobDates(j) ? `  —  ${jobDates(j)}` : '')}
                render={(j, up) => (
                  <>
                    <div className="ad-grid">
                      <Field label="Job title" required value={j.title} onChange={(v) => up({ title: v })} placeholder="Software Developer" />
                      <Field label="Company" required value={j.company} onChange={(v) => up({ company: v })} placeholder="Company name" />
                      <Select label="Employment type" value={j.type} options={JOB_TYPES} onChange={(v) => up({ type: v })} />
                      <Field label="Location" value={j.location} onChange={(v) => up({ location: v })} placeholder="Kochi, India · Remote" />
                      <Field label="Start" value={j.start} onChange={(v) => up({ start: v })} placeholder="Jun 2025" />
                      {!j.current && <Field label="End" value={j.end} onChange={(v) => up({ end: v })} placeholder="Dec 2025" />}
                    </div>
                    <Toggle
                      label="I currently work here"
                      checked={j.current}
                      onChange={(v) => up({ current: v, end: v ? '' : j.end })}
                      hint={jobDates(j) ? `Shows as: ${jobDates(j)}` : 'The dates show as “Start – End”, or “Start – Present”'}
                    />
                    <StringList label="What you did" what="point" multiline items={j.points} onChange={(v) => up({ points: v })} hint="One line each. Wrap a figure in **double stars** to set it in gold: cut load time by **40%**" />
                  </>
                )}
              />
              <StringList label="Achievements" what="achievement" multiline items={data.experience.achievements} onChange={(v) => set({ experience: { ...data.experience, achievements: v } })} />
              <RecordList
                label="Workshops attended"
                what="workshop"
                items={data.experience.workshops}
                onChange={(v) => set({ experience: { ...data.experience, workshops: v } })}
                make={() => ({ title: '', date: '', place: '' })}
                title={(w) => w.title}
                render={(w, up) => (
                  <div className="ad-grid">
                    <Field label="Title" required value={w.title} onChange={(v) => up({ title: v })} />
                    <Field label="Date" value={w.date} onChange={(v) => up({ date: v })} placeholder="August 2025" />
                    <Field label="Where" value={w.place} onChange={(v) => up({ place: v })} />
                  </div>
                )}
              />
            </Page>
          )}

          {section === 'education' && (
            <Page title="Education" lead="Degrees and schooling, most recent first.">
              <RecordList
                label="Education"
                what="entry"
                items={data.education}
                onChange={(v) => set({ education: v })}
                make={() => ({ degree: '', date: '', school: '', score: '' })}
                title={(e) => e.degree}
                render={(e, up) => (
                  <div className="ad-grid">
                    <Field label="Degree or level" required value={e.degree} onChange={(v) => up({ degree: v })} />
                    <Field label="Dates" value={e.date} onChange={(v) => up({ date: v })} placeholder="2024 – 2026" />
                    <Field label="Institution" value={e.school} onChange={(v) => up({ school: v })} />
                    <Field label="Result" value={e.score} onChange={(v) => up({ score: v })} placeholder="CGPA: 6.9 (In Progress)" />
                  </div>
                )}
              />
            </Page>
          )}

          {section === 'certifications' && (
            <Page title="Certifications" lead="Credentials, with who issued them.">
              <RecordList
                label="Certifications"
                what="certification"
                items={data.certifications}
                onChange={(v) => set({ certifications: v })}
                make={() => ({ title: '', date: '', issuer: '' })}
                title={(c) => c.title}
                render={(c, up) => (
                  <div className="ad-grid">
                    <Field label="Title" required value={c.title} onChange={(v) => up({ title: v })} />
                    <Field label="Date" value={c.date} onChange={(v) => up({ date: v })} placeholder="March 2025" />
                    <Field label="Issuer and ID" value={c.issuer} onChange={(v) => up({ issuer: v })} placeholder="Issued by … · Certificate ID: …" />
                  </div>
                )}
              />
            </Page>
          )}

          {section === 'history' && (
            <Page title="History" lead="Every published version of the content. Bring any of them back as a draft, then publish it to restore it.">
              {!history ? (
                <p className="ad-loading">
                  <span /> Loading the history…
                </p>
              ) : history.length === 0 ? (
                <p className="ad-hint">No history to show.</p>
              ) : (
                <ol className="ad-history">
                  {history.map((c, i) => (
                    <li key={c.sha}>
                      <div>
                        <b>{c.message}</b>
                        <small>
                          {c.author} · {ago(c.date)} · <code>{c.sha.slice(0, 7)}</code>
                          {i === 0 && <span className="ad-badge">Live</span>}
                        </small>
                      </div>
                      <div className="ad-actions">
                        <a className="ad-btn is-small" href={c.url} target="_blank" rel="noreferrer">
                          Changes ↗
                        </a>
                        {i > 0 && (
                          <button
                            type="button"
                            className="ad-btn is-small"
                            onClick={async () => {
                              if (!gh) return
                              if (dirty && !confirm('Replace your unpublished changes with this version?')) return
                              try {
                                const { text } = await gh.load(c.sha)
                                setData(upgrade(JSON.parse(text) as Portfolio))
                                say('info', `“${c.message}” is now your draft. Publish to restore it.`)
                                setSection('profile')
                              } catch (e) {
                                say('err', `Couldn’t load that version: ${(e as Error).message}`)
                              }
                            }}
                          >
                            Use as draft
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Page>
          )}

          {section === 'settings' && (
            <Page title="Settings" lead="Where the content lives, and a copy of it.">
              <section className="ad-panel">
                <h3>Repository</h3>
                <RepoForm
                  value={repo}
                  onSave={(r) => {
                    store.set(K_REPO, JSON.stringify(r), true)
                    setRepo(r)
                    setData(null)
                    setPhase('loading')
                  }}
                />
              </section>
              <section className="ad-panel">
                <h3>Backup</h3>
                <p className="ad-hint">Download the content as a file, or load one in as a draft.</p>
                <div className="ad-actions">
                  <button
                    type="button"
                    className="ad-btn"
                    onClick={() => {
                      const a = document.createElement('a')
                      a.href = URL.createObjectURL(new Blob([stringify(data)], { type: 'application/json' }))
                      a.download = `portfolio-${new Date().toISOString().slice(0, 10)}.json`
                      a.click()
                      URL.revokeObjectURL(a.href)
                    }}
                  >
                    Download content
                  </button>
                  <label className="ad-btn">
                    Load a file…
                    <input
                      type="file"
                      accept="application/json,.json"
                      hidden
                      onChange={async (e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (!f) return
                        try {
                          const d = JSON.parse(await f.text()) as Portfolio
                          if (!d.owner || !d.intros || !Array.isArray(d.projects)) throw new Error('not a portfolio content file')
                          setData(upgrade(d))
                          say('info', `${f.name} is now your draft. Publish to make it live.`)
                        } catch (er) {
                          say('err', `Couldn’t use that file: ${(er as Error).message}`)
                        }
                      }}
                    />
                  </label>
                </div>
              </section>
            </Page>
          )}
        </div>
      </main>

      {dialog && (
        <div className="ad-modal" role="dialog" aria-modal="true" aria-labelledby="ad-pub-h" onKeyDown={(e) => e.key === 'Escape' && setDialog(false)}>
          <div className="ad-panel ad-narrow">
            <p className="ad-kicker">Publish</p>
            <h2 id="ad-pub-h">Make these changes live</h2>
            <p className="ad-lead">
              Changed: <b>{parts.map((p) => (p === 'owner' ? 'profile' : p)).join(', ')}</b>. This commits the content to {repo.owner}/{repo.repo}; the site rebuilds in about a minute.
            </p>
            {issues.length > 0 && (
              <div className="ad-warn">
                <b>Worth a look first</b>
                <ul>
                  {issues.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            <Field label="What changed (optional)" value={message} onChange={setMessage} placeholder={`Content: ${parts.join(', ')}`} hint="The note in the history" />
            <div className="ad-actions">
              <button type="button" className="ad-btn" onClick={() => setDialog(false)}>
                Keep editing
              </button>
              <button type="button" className="ad-btn is-primary" disabled={publishing} onClick={() => void publish()} autoFocus>
                {publishing ? 'Publishing…' : 'Publish now'}
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className={`ad-toast is-${toast.kind}`} role={toast.kind === 'err' ? 'alert' : 'status'}>
          {toast.text}
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}

function Page({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="ad-page">
      <h1>{title}</h1>
      <p className="ad-lead">{lead}</p>
      {children}
    </div>
  )
}

function RepoForm({ value, onSave }: { value: RepoRef; onSave: (r: RepoRef) => void }) {
  const [r, setR] = useState(value)
  return (
    <>
      <div className="ad-grid">
        <Field label="Owner" value={r.owner} onChange={(v) => setR({ ...r, owner: v.trim() })} />
        <Field label="Repository" value={r.repo} onChange={(v) => setR({ ...r, repo: v.trim() })} />
        <Field label="Branch" value={r.branch} onChange={(v) => setR({ ...r, branch: v.trim() })} />
        <Field label="Content file" value={r.path} onChange={(v) => setR({ ...r, path: v.trim() })} />
      </div>
      <div className="ad-actions">
        <button type="button" className="ad-btn" onClick={() => setR(DEFAULT_REPO)}>
          Reset
        </button>
        <button type="button" className="ad-btn is-primary" disabled={JSON.stringify(r) === JSON.stringify(value)} onClick={() => onSave(r)}>
          Save and reload
        </button>
      </div>
    </>
  )
}

function SignIn({ onSignIn, error }: { onSignIn: (t: string, persist: boolean) => void; error: string }) {
  const [t, setT] = useState('')
  const [persist, setPersist] = useState(false)
  return (
    <div className="ad-center">
      <form
        className="ad-panel ad-narrow ad-signin"
        onSubmit={(e) => {
          e.preventDefault()
          if (t.trim()) onSignIn(t, persist)
        }}
      >
        <p className="ad-kicker">
          <span className="ad-dot" aria-hidden /> Mission control
        </p>
        <h1>
          Sign in to <em>edit</em>
        </h1>
        <p className="ad-lead">Your content lives in your GitHub repository. Sign in with a GitHub token that can write to it.</p>
        {error && (
          <p className="ad-warn" role="alert">
            {error}
          </p>
        )}
        <Field label="GitHub token" type="password" value={t} onChange={setT} placeholder="github_pat_…" />
        <label className="ad-check">
          <input type="checkbox" checked={persist} onChange={(e) => setPersist(e.target.checked)} /> Remember me on this device
        </label>
        <button type="submit" className="ad-btn is-primary is-wide" disabled={!t.trim()}>
          Sign in
        </button>
        <details className="ad-help">
          <summary>How to make a token</summary>
          <ol>
            <li>
              Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">GitHub → Settings → Fine-grained tokens → Generate new token</a>.
            </li>
            <li>Repository access: <b>Only select repositories</b> → your portfolio repository.</li>
            <li>
              Permissions: <b>Contents: Read and write</b>, and <b>Actions: Read-only</b> (to show the rebuild).
            </li>
            <li>Generate, copy it, and paste it here. It stays in this browser and is only sent to GitHub.</li>
          </ol>
        </details>
      </form>
    </div>
  )
}

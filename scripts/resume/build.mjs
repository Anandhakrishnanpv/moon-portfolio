// The résumé, from the site's own content (src/content/portfolio.json): writes scripts/resume/resume.html and
// prints it to public/resume.pdf with a local Chrome or Edge in headless mode.
//   node scripts/resume/build.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const d = JSON.parse(readFileSync(join(root, 'src/content/portfolio.json'), 'utf8'))
const o = d.owner

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
const bare = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
const site = 'https://anandhakrishnanpv.github.io/moon-portfolio/'

const jobs = d.experience.jobs.filter((j) => j.title)
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(o.name)} — Résumé</title>
<style>
@page { size: A4; margin: 11mm 13mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 9.2pt/1.33 "Segoe UI", Inter, Arial, sans-serif; color: #1a1c22; }
h1 { margin: 0; font: 600 22pt/1.1 Georgia, "Times New Roman", serif; letter-spacing: -0.01em; }
.role { margin: 2px 0 6px; font-size: 11pt; color: #8a6a1f; font-weight: 600; }
.contact { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 9pt; color: #444; }
.contact a { color: inherit; text-decoration: none; }
h2 { margin: 11px 0 5px; padding-bottom: 3px; border-bottom: 1px solid #d8d2c4; font-size: 9pt; letter-spacing: 0.14em; text-transform: uppercase; color: #8a6a1f; }
p { margin: 0 0 4px; }
.item { margin-bottom: 6px; break-inside: avoid; }
.row { display: flex; justify-content: space-between; gap: 12px; }
.row b { font-weight: 600; }
.date { color: #666; white-space: nowrap; font-size: 9pt; }
.meta { color: #555; font-size: 9pt; }
ul { margin: 3px 0 0; padding-left: 15px; }
li { margin-bottom: 2px; }
.skills { display: grid; grid-template-columns: 150px 1fr; gap: 2px 10px; }
.skills dt { font-weight: 600; }
.skills dd { margin: 0; }
.links a { color: #8a6a1f; }
</style></head><body>
<h1>${esc(o.name)}</h1>
<p class="role">${esc(o.role)}</p>
<p class="contact">
  <a href="mailto:${esc(o.email)}">${esc(o.email)}</a>
  ${o.phone ? `<span>${esc(o.phone)}</span>` : ''}
  <a href="${esc(o.linkedin)}">${esc(bare(o.linkedin))}</a>
  <a href="${esc(o.github)}">${esc(bare(o.github))}</a>
  <a href="${site}">${esc(bare(site))}</a>
</p>

<h2>Profile</h2>
<p>${md(d.about.objective)}</p>

<h2>Skills</h2>
<dl class="skills">${d.skills.map((g) => `<dt>${esc(g.group)}</dt><dd>${g.items.map(esc).join(' · ')}</dd>`).join('')}</dl>

<h2>Projects</h2>
${d.projects
  .map(
    (p) => `<div class="item"><div class="row"><span><b>${esc(p.title)}</b> <span class="meta">— ${esc(p.kind)}</span></span><span class="date">${esc(p.date)}</span></div>
<ul>${p.points.slice(0, 3).map((x) => `<li>${md(x)}</li>`).join('')}</ul>
<p class="meta">${p.stack.map(esc).join(' · ')}${(p.links ?? []).length ? ` · <span class="links">${p.links.map((l) => `<a href="${esc(l.url)}">${esc(bare(l.url))}</a>`).join(' · ')}</span>` : ''}</p></div>`,
  )
  .join('')}

${
  jobs.length || d.experience.achievements.length
    ? `<h2>Experience</h2>
${jobs
  .map(
    (j) => `<div class="item"><div class="row"><span><b>${esc(j.title)}</b>, ${esc(j.company)} <span class="meta">· ${esc(j.type)}</span></span><span class="date">${esc([j.start, j.current ? 'Present' : j.end].filter(Boolean).join(' – '))}</span></div>
${j.points.length ? `<ul>${j.points.map((x) => `<li>${md(x)}</li>`).join('')}</ul>` : ''}</div>`,
  )
  .join('')}
${d.experience.achievements.length ? `<ul>${d.experience.achievements.map((x) => `<li>${md(x)}</li>`).join('')}</ul>` : ''}`
    : ''
}

<h2>Education</h2>
${d.education
  .slice(0, 2)
  .map(
    (e) => `<div class="item"><div class="row"><span><b>${esc(e.degree)}</b>, ${esc(e.school)}${e.score ? ` <span class="meta">· ${esc(e.score)}</span>` : ''}</span><span class="date">${esc(e.date)}</span></div></div>`,
  )
  .join('')}

<h2>Certifications</h2>
<ul>${d.certifications.map((c) => `<li><b>${esc(c.title)}</b> <span class="meta">· ${esc(c.issuer.split(' · ')[0])}, ${esc(c.date)}</span></li>`).join('')}</ul>
</body></html>`

const htmlPath = join(here, 'resume.html')
writeFileSync(htmlPath, html)
const out = join(root, 'public/resume.pdf')
const browsers = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]
const exe = browsers.find((b) => existsSync(b))
if (!exe) throw new Error('No Chrome or Edge found to print the PDF')
execFileSync(exe, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${out}`, pathToFileURL(htmlPath).href], { stdio: 'inherit' })
console.log('wrote', out)

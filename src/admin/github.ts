/**
 * The admin panel's backend: the repository itself, through GitHub's REST API, from the browser. The content is one
 * file (src/content/portfolio.json); reading it, committing it, its history, and the Pages deploy that a commit
 * sets off. The token is the owner's own (a fine-grained personal access token with Contents: read and write on
 * this one repository, plus Actions: read for the deploy status); it is sent only to api.github.com.
 */

export interface RepoRef {
  owner: string
  repo: string
  branch: string
  path: string
}
export const DEFAULT_REPO: RepoRef = { owner: 'Anandhakrishnanpv', repo: 'moon-portfolio', branch: 'master', path: 'src/content/portfolio.json' }

export interface Commit {
  sha: string
  message: string
  date: string
  author: string
  url: string
}
export interface Run {
  status: string
  conclusion: string | null
  url: string
  created: string
  title: string
}

// UTF-8 safe base64 (the content has curly quotes, dashes, the degree sign…)
export const toB64 = (s: string) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
export const fromB64 = (b: string) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

export class GitHubError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

export class GitHub {
  constructor(
    private token: string,
    public ref: RepoRef,
  ) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`https://api.github.com${path}`, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
    if (!res.ok) {
      let msg = res.statusText
      try {
        msg = ((await res.json()) as { message?: string }).message ?? msg
      } catch {
        /* (no body) */
      }
      throw new GitHubError(msg, res.status)
    }
    return (await res.json()) as T
  }

  private get base() {
    return `/repos/${this.ref.owner}/${this.ref.repo}`
  }

  /** who the token belongs to, and whether it may write to the repository */
  async whoami() {
    const user = await this.call<{ login: string; avatar_url: string }>('/user')
    const repo = await this.call<{ permissions?: { push?: boolean }; html_url: string; homepage?: string | null }>(this.base)
    return { login: user.login, avatar: user.avatar_url, canWrite: !!repo.permissions?.push, repoUrl: repo.html_url, homepage: repo.homepage ?? '' }
  }

  /** the content, and the blob sha a save must name (so two edits can't silently overwrite each other) */
  async load(at?: string) {
    const r = await this.call<{ content: string; sha: string }>(`${this.base}/contents/${this.ref.path}?ref=${encodeURIComponent(at ?? this.ref.branch)}`)
    return { text: fromB64(r.content), sha: r.sha }
  }

  /** commit the content; returns the new blob sha and the commit */
  async save(text: string, sha: string, message: string) {
    const r = await this.call<{ content: { sha: string }; commit: { sha: string; html_url: string } }>(`${this.base}/contents/${this.ref.path}`, {
      method: 'PUT',
      body: JSON.stringify({ message, content: toB64(text), sha, branch: this.ref.branch }),
    })
    return { sha: r.content.sha, commit: r.commit.sha, url: r.commit.html_url }
  }

  /** add a file (a picture or a film for the site) as its own commit; it must not exist yet */
  async upload(path: string, bytes: Uint8Array, message: string) {
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    const r = await this.call<{ commit: { sha: string } }>(`${this.base}/contents/${path}`, {
      method: 'PUT',
      body: JSON.stringify({ message, content: btoa(bin), branch: this.ref.branch }),
    })
    return r.commit.sha
  }

  /** where a committed file can be seen straight away (before the site has rebuilt) */
  rawUrl(path: string) {
    return `https://raw.githubusercontent.com/${this.ref.owner}/${this.ref.repo}/${this.ref.branch}/${path}`
  }

  /** the file's recent history */
  async history(n = 15): Promise<Commit[]> {
    const r = await this.call<{ sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } } }[]>(
      `${this.base}/commits?path=${encodeURIComponent(this.ref.path)}&sha=${encodeURIComponent(this.ref.branch)}&per_page=${n}`,
    )
    return r.map((c) => ({ sha: c.sha, message: c.commit.message.split('\n')[0], date: c.commit.author.date, author: c.commit.author.name, url: c.html_url }))
  }

  /** the latest Pages deploy on the branch (needs Actions: read; null if the token can't see it) */
  async latestRun(): Promise<Run | null> {
    try {
      const r = await this.call<{ workflow_runs: { status: string; conclusion: string | null; html_url: string; created_at: string; display_title: string }[] }>(
        `${this.base}/actions/runs?branch=${encodeURIComponent(this.ref.branch)}&per_page=1`,
      )
      const w = r.workflow_runs[0]
      return w ? { status: w.status, conclusion: w.conclusion, url: w.html_url, created: w.created_at, title: w.display_title } : null
    } catch {
      return null
    }
  }
}

import { useRef, useState } from 'react'
import type { Media } from '../content/portfolioData'
import type { GitHub } from './github'
import { Field, RecordList, Select } from './fields'

/**
 * A project's gallery in the admin panel: drop (or choose) images, GIFs and videos — each uploaded at once into the
 * repository's public/media as its own commit — or add one by its address; then caption, describe and order them.
 * They show on the site once the content is published.
 */
const MAX_MB = 25
const IMG = /^image\/(jpeg|png|webp|gif|avif|svg\+xml)$/
const VID = /^video\/(mp4|webm|quicktime)$/
// (previews of files uploaded in this session, before GitHub serves them)
const local = new Map<string, string>()

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 32) || 'project'

export function MediaEditor({ items, onChange, gh, project, say }: { items: Media[]; onChange: (v: Media[]) => void; gh: GitHub | null; project: string; say: (k: 'ok' | 'err' | 'info', t: string) => void }) {
  const [busy, setBusy] = useState<string[]>([])
  const [over, setOver] = useState(false)
  const [link, setLink] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef(items)
  latest.current = items

  const preview = (m: Media) => local.get(m.src) ?? (/^https?:\/\//.test(m.src) ? m.src : gh ? gh.rawUrl(`public/${m.src}`) : m.src)

  const add = async (files: FileList | File[]) => {
    if (!gh) return
    for (const f of [...files]) {
      const type = IMG.test(f.type) ? 'image' : VID.test(f.type) ? 'video' : null
      if (!type) {
        say('err', `${f.name}: use an image (JPG, PNG, WebP, GIF, AVIF, SVG) or a video (MP4, WebM).`)
        continue
      }
      if (f.size > MAX_MB * 1024 * 1024) {
        say('err', `${f.name} is ${(f.size / 1048576).toFixed(1)} MB: keep files under ${MAX_MB} MB (compress the video, or link to it instead).`)
        continue
      }
      const ext = (f.name.split('.').pop() || (type === 'video' ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '')
      const name = `${slug(project)}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${ext}`
      setBusy((b) => [...b, f.name])
      try {
        await gh.upload(`public/media/${name}`, new Uint8Array(await f.arrayBuffer()), `Media: ${f.name} for ${project || 'a project'}`)
        const src = `media/${name}`
        local.set(src, URL.createObjectURL(f))
        onChange([...latest.current, { src, type, alt: '', caption: '' }])
        latest.current = [...latest.current, { src, type, alt: '', caption: '' }]
        if (f.size > 8 * 1024 * 1024) say('info', `${f.name} is uploaded. It’s large (${(f.size / 1048576).toFixed(0)} MB): it will load slowly on phones.`)
      } catch (e) {
        say('err', `Couldn’t upload ${f.name}: ${(e as Error).message}`)
      } finally {
        setBusy((b) => b.filter((n) => n !== f.name))
      }
    }
  }

  return (
    <div className="ad-media">
      <div
        className={`ad-drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          void add(e.dataTransfer.files)
        }}
      >
        <p>
          <b>Drop images, GIFs or videos here</b>
          <small>JPG, PNG, WebP, GIF, MP4 or WebM, up to {MAX_MB} MB each. They upload to your repository straight away and appear on the site when you publish.</small>
        </p>
        <button type="button" className="ad-btn" onClick={() => input.current?.click()} disabled={!gh}>
          Choose files…
        </button>
        <input ref={input} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" multiple hidden onChange={(e) => e.target.files && void add(e.target.files).then(() => (e.target.value = ''))} />
      </div>
      {busy.length > 0 && (
        <p className="ad-loading">
          <span /> Uploading {busy.join(', ')}…
        </p>
      )}
      <div className="ad-linkrow">
        <Field label="Or add by link" value={link} onChange={setLink} placeholder="https://… .gif / .mp4 / .jpg" type="url" />
        <button
          type="button"
          className="ad-btn"
          disabled={!/^https:\/\/\S+$/.test(link.trim())}
          onClick={() => {
            const u = link.trim()
            onChange([...items, { src: u, type: /\.(mp4|webm|mov)(\?|$)/i.test(u) ? 'video' : 'image', alt: '', caption: '' }])
            setLink('')
          }}
        >
          Add
        </button>
      </div>
      {items.length > 0 && (
        <RecordList
          label="Gallery"
          what="piece"
          items={items}
          onChange={onChange}
          make={(): Media => ({ src: '', type: 'image', alt: '', caption: '' })}
          title={(m) => m.caption || m.alt || m.src.split('/').pop() || ''}
          render={(m, up) => (
            <div className="ad-mediabody">
              <div className="ad-thumb">
                {m.type === 'video' ? <video src={preview(m)} muted loop autoPlay playsInline /> : <img src={preview(m)} alt="" />}
              </div>
              <div className="ad-mediafields">
                <Field label="Caption" value={m.caption} onChange={(v) => up({ caption: v })} placeholder="Shown under it" />
                <Field label="Description (for screen readers)" value={m.alt} onChange={(v) => up({ alt: v })} placeholder="What it shows" />
                <Select label="Kind" value={m.type} options={['image', 'video']} onChange={(v) => up({ type: v as Media['type'] })} hint="GIFs are images" />
              </div>
            </div>
          )}
        />
      )}
    </div>
  )
}

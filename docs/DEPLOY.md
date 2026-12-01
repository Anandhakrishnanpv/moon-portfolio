# Putting the site online

The site is a static build (`npm run build` → `dist/`), so any static host works. Both configs are in the repo:
`netlify.toml` and `vercel.json` (build command, output folder, long caching for the hashed assets).

## Netlify (simplest)
1. Push this repository to GitHub (your account).
2. On netlify.com: Add new site → Import from Git → pick the repository. The settings are read from
   `netlify.toml`; press Deploy.
3. Site settings → Domain management: add your own domain if you have one.

## Vercel
1. Push to GitHub. 2. On vercel.com: Add New → Project → import the repository (`vercel.json` sets the
   rest). 3. Deploy; add a domain under Settings → Domains.

## After it's online
- Share previews: `index.html` points `og:image` at `/og.jpg`. Some sites (LinkedIn) want an absolute address:
  once the domain is known, change it to `https://<your-domain>/og.jpg` (and `twitter:image`).
- Check it on a real phone and on a laptop with integrated graphics.

## GitHub Pages (live)
The repository https://github.com/Anandhakrishnanpv/moon-portfolio publishes itself to
https://anandhakrishnanpv.github.io/moon-portfolio/ on every push to master (.github/workflows/pages.yml).
The site is served from a folder there, so the build takes it from BASE_PATH (vite.config.ts), public files are
addressed through `asset()` (src/utils/asset.ts) and the share image has an absolute address in index.html.
Building for a folder on Windows in Git Bash: set MSYS_NO_PATHCONV=1, or Git Bash rewrites /moon-portfolio/ into a
Windows path.

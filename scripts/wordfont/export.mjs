// Prints content/wordGlyphs.ts's GLYPHS and WORD_RULES as JSON (for build.py): esbuild turns the TypeScript into a
// module, which is imported from a data: URL.
import { build } from 'esbuild'
const out = await build({ entryPoints: ['src/content/wordGlyphs.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral' })
const code = out.outputFiles[0].text
const m = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
process.stdout.write(JSON.stringify({ GLYPHS: m.GLYPHS, WORD_RULES: m.WORD_RULES }))

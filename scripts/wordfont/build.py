"""
Word-logo fonts: the site's three typefaces with a symbol for one letter of each key word, swapped in by the font
itself (content/wordGlyphs.ts holds the symbols and the words). Run from the project root:

    python scripts/wordfont/build.py

For each font (Bangers, Bricolage Grotesque, Geist Mono: the latin files from @fontsource), and each symbol, two
glyphs are added — one a capital's height (for a capital, or an i / l / t), one a small letter's (o, u, a …) —
drawn from the SVG paths: strokes outlined at a weight to suit the font (skia-pathops), everything unioned, scaled
to the cap or x height, leaned with Bangers' slant, fitted into a monospace cell for Geist Mono. Then contextual
substitutions, one rule per word and case: the letter at the word's index becomes the symbol when the letters
round it spell the word (case-insensitive), and not when the word runs on into more letters. The rules go in
'calt' (on by default: canvases get them) and in 'ss01' (switched on by the page, styles/comic.css: browsers turn
'calt' off wherever letter-spacing is set). Out: public/fonts/*-wl.woff2, served as 'Bangers WL' etc.

Needs: pip install fonttools brotli skia-pathops
"""
import json
import os
import subprocess
import sys

import pathops
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NM = os.path.join(ROOT, 'node_modules')
OUT = os.path.join(ROOT, 'public', 'fonts')

FONTS = [
    # file, out name, stroke width (in the 24-unit design), slant (x per y), monospace, side bearing (of the em:
    # Bangers sets its capitals tight, so its symbols sit close too)
    ('@fontsource/bangers/files/bangers-latin-400-normal.woff2', 'bangers-wl.woff2', 3.6, 0.13, False, -0.012),
    ('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2', 'bricolage-wl.woff2', 2.9, 0.0, False, 0.012),
    ('@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2', 'geist-mono-wl.woff2', 2.5, 0.0, True, 0.035),
]


def load_defs():
    js = subprocess.run(['node', os.path.join(ROOT, 'scripts', 'wordfont', 'export.mjs')], cwd=ROOT, capture_output=True, text=True, shell=False)
    if js.returncode:
        sys.exit(js.stderr)
    return json.loads(js.stdout)


def svg_path(d):
    p = pathops.Path()
    parse_path(d, p.getPen())
    return p


def symbol_path(g, sw):
    """The symbol's shape, filled: its fills, and its strokes outlined at `sw`, unioned (design units, y down)."""
    parts = []
    for d in g.get('fill', []):
        p = svg_path(d)
        parts.append(p)
    for d in g.get('stroke', []):
        p = svg_path(d)
        p.stroke(sw, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
        p.convertConicsToQuads(0.05)
        parts.append(p)
    return pathops.op(parts[0], pathops.Path(), pathops.PathOp.UNION) if len(parts) == 1 else union(parts)


def union(parts):
    out = parts[0]
    for p in parts[1:]:
        out = pathops.op(out, p, pathops.PathOp.UNION)
    return out


def build_font(src, out, sw, slant, mono, sb, defs):
    f = TTFont(os.path.join(NM, src))
    upm = f['head'].unitsPerEm
    os2 = f['OS/2']
    cap = os2.sCapHeight or int(upm * 0.7)
    xh = os2.sxHeight or int(cap * 0.75)
    cmap = f.getBestCmap()
    gs = f.getGlyphSet()
    hmtx = f['hmtx']
    glyf = f['glyf']
    order = list(f.getGlyphOrder())
    mono_w = hmtx[cmap[ord('M')]][0] if mono else None
    side = upm * sb
    used = sorted({r[1] for r in defs['WORD_RULES'].values()})
    added = {}
    for name in used:
        g = defs['GLYPHS'][name]
        shape = symbol_path(g, sw)
        for variant, height in (('C', cap), ('s', xh)):
            k = height / 24.0
            if mono:
                k = min(k, (mono_w - 2 * upm * sb) / (g['w'] + sw))
            # the drawn extent, leaned (design y down, 24 at the baseline → font units, y up, 0 at the baseline)
            m = (k, 0, -slant * k, -k, 0, 24 * k)
            bp = BoundsPen(None)
            shape.draw(TransformPen(bp, m))
            xmin, _, xmax, _ = bp.bounds
            ink = xmax - xmin
            if mono:
                adv = mono_w
                dx = (adv - ink) / 2 - xmin
            elif sb < 0:
                # Bangers: its letters overlap their neighbours a little (wider than their advance): the same here
                adv = int(round(ink * (1 + 2 * sb * upm / max(ink, 1))))
                dx = -xmin + sb * upm * 0.5
            else:
                adv = int(round(ink + 2 * sb * upm))
                dx = sb * upm - xmin
            adv = int(round(adv))
            tt = TTGlyphPen(None)
            shape.draw(TransformPen(Cu2QuPen(tt, 1.0, reverse_direction=True), (k, 0, -slant * k, -k, dx, 24 * k)))
            gname = f'wl.{name}.{variant}'
            glyf[gname] = tt.glyph()
            hmtx[gname] = (adv, int(round(xmin + dx)))
            order.append(gname)
            added[(name, variant)] = gname
    f.setGlyphOrder(order)
    if 'gvar' in f:
        for gname in added.values():
            f['gvar'].variations[gname] = []
    # (an HVAR's advance map can't take the new glyphs: browsers fall back to the outlines' phantom points)
    if 'HVAR' in f:
        del f['HVAR']
    f['maxp'].numGlyphs = len(order)
    if 'post' in f and f['post'].formatType == 2.0:
        f['post'].extraNames = []
        f['post'].mapping = {}

    # the rules
    def cls(ch):
        names = [cmap.get(ord(ch.upper())), cmap.get(ord(ch.lower()))]
        return '[' + ' '.join(n for n in names if n) + ']'

    letters = ' '.join(sorted({cmap[c] for c in list(range(65, 91)) + list(range(97, 123)) if c in cmap}))
    small_tall = set('bdfhiklt')
    lines = [f'@L = [{letters}];']
    # longest words first: a longer word's rule wins where one word starts another
    words = sorted(defs['WORD_RULES'].items(), key=lambda kv: -len(kv[0]))
    subs = []
    for word, (idx, sym) in words:
        before = ' '.join(cls(c) for c in word[:idx])
        after = ' '.join(cls(c) for c in word[idx + 1:])
        target = word[idx]
        for ch in (target.upper(), target.lower()):
            gname_src = cmap.get(ord(ch))
            if not gname_src:
                continue
            variant = 'C' if ch.isupper() or ch in small_tall else 's'
            dst = added[(sym, variant)]
            subs.append(f'  ignore sub @L {before} {gname_src}\' {after};')
            subs.append(f'  ignore sub {before} {gname_src}\' {after} @L;')
            subs.append(f'  sub {before} {gname_src}\' {after} by {dst};')
    lookup = 'lookup wordlogo {\n' + '\n'.join(subs) + '\n} wordlogo;'
    fea = '\n'.join(lines) + '\n' + 'languagesystem DFLT dflt;\nlanguagesystem latn dflt;\n' + lookup + '\nfeature calt { lookup wordlogo; } calt;\nfeature ss01 { lookup wordlogo; } ss01;\n'
    # (keep the font's own GSUB features: rebuilt alongside ours would drop them, so only the rules are added
    # through a fresh GSUB when there's nothing worth keeping — the latin subsets' ccmp/frac/locl are dropped)
    if 'GSUB' in f:
        del f['GSUB']
    addOpenTypeFeaturesFromString(f, fea, tables=['GSUB'])
    # a family name of its own
    for rec in f['name'].names:
        if rec.nameID in (1, 4, 6, 16):
            try:
                s = rec.toUnicode()
            except Exception:
                continue
            rec.string = (s + ' WL') if rec.nameID != 6 else (s.replace(' ', '') + '-WL')
    f.flavor = 'woff2'
    os.makedirs(OUT, exist_ok=True)
    f.save(os.path.join(OUT, out))
    print(out, len(added), 'symbol glyphs,', len(words), 'words,', os.path.getsize(os.path.join(OUT, out)), 'bytes')


if __name__ == '__main__':
    d = load_defs()
    for args in FONTS:
        build_font(*args, d)

"""Packs the scanned surfaces (art_source/, scripts/fetch-assets.mjs) into the textures the shaders sample.
 regolith-scan.jpg   R: the orbital photo (regolith-detail.jpg), G/B: moon_02's relief (normal x, y)
 cave-rock.jpg       R/G: rock_face_03's relief (normal x, y), B: its tone, high-passed (mid = 128)
 rocks-atlas.jpg     the same packing for the eight scanned rocks, 4 x 2 tiles (scripts/space-build.mjs: ROCKS)
Run: python scripts/surfaces-bake.py"""
import numpy as np
from PIL import Image, ImageFilter

P = 'art_source/polyhaven/{0}/textures/{0}_{1}_1k.jpg'
OUT = 'public/textures/moon/'
ROCKS = ['namaqualand_boulder_03', 'moon_rock_02', 'moon_rock_03', 'moon_rock_07', 'moon_rock_02', 'moon_rock_04', 'moon_rock_05', 'moon_rock_06']

def load(name, kind, size=1024):
    import glob
    f = P.format(name, kind)
    if not glob.glob(f):
        f = glob.glob(f'art_source/polyhaven/{name}/textures/*{kind}*')[0]
    return Image.open(f).convert('RGB').resize((size, size), Image.LANCZOS)

def tone(img, r=60, wrap=True):
    """Its tone with the broad differences taken out (so tiles don't show), mid-grey on average."""
    g = np.asarray(img.convert('L'), np.float32)
    n = g.shape[0]
    big = np.pad(g, n // 2, mode='wrap' if wrap else 'edge')
    low = np.asarray(Image.fromarray(big.astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)[n // 2:n // 2 + n, n // 2:n // 2 + n]
    return np.clip(128 * (g + 8) / (low + 8), 0, 255)

def save(r, g, b, name):
    Image.fromarray(np.dstack([r, g, b]).astype(np.uint8)).save(OUT + name, quality=88, subsampling=0, optimize=True)

nor = np.asarray(load('moon_02', 'nor_gl'), np.float32)
save(np.asarray(Image.open(OUT + 'regolith-detail.jpg').convert('L')), nor[..., 0], nor[..., 1], 'regolith-scan.jpg')
nor = np.asarray(load('rock_face_03', 'nor_gl'), np.float32)
save(nor[..., 0], nor[..., 1], tone(load('rock_face_03', 'diff')), 'cave-rock.jpg')
T = 512
at = np.full((T * 2, T * 4, 3), 128, np.float32)
for i, n in enumerate(ROCKS):
    x, y = (i % 4) * T, (i // 4) * T
    k = np.asarray(load(n, 'nor_gl', T), np.float32)
    at[y:y + T, x:x + T, :2] = k[..., :2]
    at[y:y + T, x:x + T, 2] = tone(load(n, 'diff', T), 90, False)
save(at[..., 0], at[..., 1], at[..., 2], 'rocks-atlas.jpg')

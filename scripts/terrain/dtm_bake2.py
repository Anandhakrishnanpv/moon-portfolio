"""Bake the Apollo 11 LRO NAC DTM into the game's six face patches (2.2 km moon, 2026-12-10).

usage: python dtm_bake2.py <dtm.npy> <out.bin> <preview.png>
Each face gets N x N posts at 2 m (+-304 m: a face is +-275 m on the 350 m-radius moon, plus the band where
faces blend). The top face is centred on the Lunar Module; the others are the gentlest windows of the model
(low relief, few steep slopes), so the little moon stays round. Each patch is detrended with a plane,
its one-post stitching seams softened, and its relief eased toward the edges so neighbouring faces meet.
"""
import sys, numpy as np
from PIL import Image
a = np.load(sys.argv[1]); H, W = a.shape
bad = ~np.isfinite(a) | (a < -1e30)
N = 305; HALF = (N - 1)  # metres (2 m posts)
def win(r, c):
    if r < 0 or c < 0 or r + N > H or c + N > W or bad[r:r+N, c:c+N].any(): return None
    w = a[r:r+N, c:c+N].astype(np.float64)
    y, x = np.mgrid[0:N, 0:N]; A = np.c_[x.ravel(), y.ravel(), np.ones(N*N)]
    k = np.linalg.lstsq(A, w.ravel(), rcond=None)[0]
    return w - (A @ k).reshape(N, N)
def stats(d):
    gy, gx = np.gradient(d, 2.0); s = np.degrees(np.arctan(np.hypot(gx, gy)))
    return d.max() - d.min(), np.percentile(s, 99), (s > 13).mean()
LM = (8526 - N // 2, 1529 - N // 2)
cands = []
for r in range(0, H - N, 50):
    for c in range(0, W - N, 50):
        d = win(r, c)
        if d is None: continue
        rng, s99, frac = stats(d)
        cands.append((rng + 40 * frac + 0.3 * s99, r, c))
cands.sort()
picked = []
for _, r, c in cands:
    if abs(r - LM[0]) < N and abs(c - LM[1]) < N: continue
    if all(abs(r - p[0]) >= N or abs(c - p[1]) >= N for p in picked): picked.append((r, c))
    if len(picked) == 5: break
TOP = 2; it = iter(picked)
order = [LM if f == TOP else next(it) for f in range(6)]
u = (np.arange(N) * 2.0 - HALF)
U, V = np.meshgrid(u, u)
m = np.maximum(abs(U), abs(V))
t = np.clip((m - 220) / (300 - 220), 0, 1); taper = 1 - 0.55 * t * t * (3 - 2 * t)
out = np.zeros((6, N, N), np.int16); tiles = []
for f, (r, c) in enumerate(order):
    d = win(r, c)
    p = np.pad(d, 1, mode='edge'); box = sum(p[i:i+N, j:j+N] for i in range(3) for j in range(3)) / 9
    d = 0.5 * d + 0.5 * box; d -= d.mean(); d *= taper
    rng, s99, frac = stats(d)
    print(f, r, c, 'range %.1f m, slope99 %.1f deg, >13deg %.3f' % (rng, s99, frac))
    out[f] = np.clip(np.round(d * 1000), -32767, 32767).astype(np.int16)
    gy, gx = np.gradient(d, 2.0); L = np.array([-1, -1, 1.2]); L /= np.linalg.norm(L)
    n = np.dstack([-gx, -gy, np.ones_like(d)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    tiles.append(np.clip((n @ L) * 255, 0, 255).astype(np.uint8))
# Stored as residuals of a planar prediction (left + up − up-left), which gzip packs to about half (841 → 432 KB
# over the wire); experience/terrain/heightfield.ts rebuilds the heights as it loads them.
A = out.astype(np.int32)
P = np.zeros_like(A)
P[:, 1:, 1:] = A[:, 1:, :-1] + A[:, :-1, 1:] - A[:, :-1, :-1]
P[:, 0, 1:] = A[:, 0, :-1]
P[:, 1:, 0] = A[:, :-1, 0]
(A - P).astype('<i2').tofile(sys.argv[2])
Image.fromarray(np.hstack(tiles)).save(sys.argv[3])

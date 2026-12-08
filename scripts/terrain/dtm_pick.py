import sys, numpy as np
a=np.load(sys.argv[1]); H,W=a.shape
bad=~np.isfinite(a)|(a<-1e30)
N=181  # 181 posts at 2 m: -180..180 m
def win(r,c):
    w=a[r:r+N,c:c+N].astype(np.float64)
    if w.shape!=(N,N) or bad[r:r+N,c:c+N].any(): return None
    y,x=np.mgrid[0:N,0:N]; A=np.c_[x.ravel(),y.ravel(),np.ones(N*N)]
    k,_,_,_=np.linalg.lstsq(A,w.ravel(),rcond=None)
    d=w-(A@k).reshape(N,N)
    return d
def stats(d):
    gy,gx=np.gradient(d,2.0); s=np.degrees(np.arctan(np.hypot(gx,gy)))
    return d.max()-d.min(), d.std(), np.percentile(s,99), (s>15).mean()
lm=(8526,1529)
d=win(lm[0]-90,lm[1]-90); print('LM',None if d is None else stats(d))
cands=[]
for r in range(0,H-N,60):
    for c in range(0,W-N,60):
        d=win(r,c)
        if d is None: continue
        rng,sd,s99,frac=stats(d)
        cands.append((frac,rng,sd,s99,r,c))
print(len(cands))
cands.sort(reverse=True)
for x in cands[:40]: print(['%.3f'%x[0]]+['%.1f'%v for v in x[1:4]]+list(x[4:]))

import sys, numpy as np
from PIL import Image
exec(open('pick.py').read().split("lm=(")[0])
TOP=2
others=[(10845,1800),(3060,180),(8865,675),(12735,630),(1845,1665)]
lm=(8526-90,1529-90)
order=[]; it=iter(others)
for f in range(6): order.append(lm if f==TOP else next(it))
out=np.zeros((6,N,N),np.int16); tiles=[]
for f,(r,c) in enumerate(order):
    d=win(r,c)
    # (soften the DTM's one-post stitching seams: half the field blended with its 3x3 mean)
    p=np.pad(d,1,mode='edge'); box=sum(p[i:i+N,j:j+N] for i in range(3) for j in range(3))/9
    d=0.5*d+0.5*box; d-=d.mean()
    print(f,r,c,'range %.1f'%(d.max()-d.min()))
    out[f]=np.clip(np.round(d*1000),-32767,32767).astype(np.int16)
    gy,gx=np.gradient(d,2.0); L=np.array([-1,-1,1.2]);L/=np.linalg.norm(L)
    n=np.dstack([-gx,-gy,np.ones_like(d)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
    tiles.append(np.clip((n@L)*255,0,255).astype(np.uint8))
out.astype('<i2').tofile(sys.argv[2])
Image.fromarray(np.hstack(tiles)).resize((N*6*2,N*2)).save(sys.argv[3])

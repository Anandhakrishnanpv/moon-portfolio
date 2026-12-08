import sys, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
im=Image.open(sys.argv[1]); print(im.mode, im.size)
a=np.array(im,dtype=np.float32); print(a.dtype,a.shape)
v=a[(a>-1e30)&np.isfinite(a)]; print('valid',v.size/a.size, v.min(), v.max(), np.median(v))
np.save(sys.argv[2],a)

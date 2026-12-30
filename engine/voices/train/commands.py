import glob,random,collections,numpy as np,soundfile as sf,os
random.seed(1); by=collections.defaultdict(list)
for f in glob.glob('sc/*/*.wav'):
    if '_background' not in f: by[os.path.basename(f).split('_')[0]].append(f)
def trim(x):
    n=len(x)//160
    if n<20: return None
    e=np.sqrt((x[:n*160].reshape(n,160)**2).mean(1))
    if e.max()<0.003: return None
    k=np.where(e>e.max()*0.06)[0]; a,b=max(0,k[0]-2),min(n,k[-1]+3)
    return x[a*160:b*160] if b-a>=20 else None
out=open('set/sc.raw','wb'); idx=[]; at=0
for s,l in by.items():
    if len(l)<6: continue
    random.shuffle(l)
    for f in l[:24]:
        x=trim(sf.read(f,dtype='float32')[0])
        if x is None: continue
        y=(x*32767).astype(np.int16); out.write(y.tobytes()); idx.append(('sc'+s,at,len(y))); at+=len(y)
np.save('set/sc.npy',np.array(idx,dtype=[('s','U40'),('a','i8'),('n','i4')])); print('sc',len(idx),len(set(i[0] for i in idx)))

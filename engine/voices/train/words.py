# streams one language of MSWC: keeps up to CAP clips a speaker (different recordings first), 16 kHz int16, silence cut
import sys,tarfile,io,csv,glob,random,collections,numpy as np,soundfile as sf,urllib.request
from scipy.signal import resample_poly
lang,CAP=sys.argv[1],int(sys.argv[2]); random.seed(1)
f=glob.glob(f'splits/{lang}/**/{lang}_splits.csv',recursive=True)[0]; by=collections.defaultdict(list)
for r in csv.DictReader(open(f)): by[r['SPEAKER']].append(r['LINK'])
want={}
for s,l in by.items():
    if len(l)<6: continue
    random.shuffle(l); seen=collections.Counter(); 
    l=sorted(l,key=lambda x:(seen.update([x.split('/')[-1]]) or seen[x.split('/')[-1]]))
    for x in l[:CAP]: want[x]=s
def trim(x):
    n=len(x)//160
    if n<20: return None
    e=np.sqrt((x[:n*160].reshape(n,160).astype(np.float32)**2).mean(1)); 
    if e.max()<0.003: return None
    k=np.where(e>e.max()*0.04)[0]; a,b=max(0,k[0]-2),min(n,k[-1]+3)
    return x[a*160:b*160] if b-a>=25 else None
out=open(f'set/{lang}.raw','wb'); idx=[]; at=0; bad=0
import subprocess
p=subprocess.Popen(f'curl -s --retry 3 https://storage.googleapis.com/public-datasets-mswc/audio/{lang}.tar.gz | gzip -dc',shell=True,stdout=-1,bufsize=1<<22); R=p.stdout.read
def entries():
    long=None
    while True:
        h=R(512)
        if len(h)<512 or h[0]==0: return
        n=int(h[124:135].strip(b' \0') or b'0',8); body=R((n+511)//512*512)[:n]; k=chr(h[156])
        if k=='L': long=body.rstrip(b'\0').decode(); continue
        if k=='x':
            for l in body.split(b'\n'):
                if b' path=' in l: long=l.split(b' path=',1)[1].decode()
            continue
        name=long or (h[345:500].split(b'\0')[0].decode()+'/' if h[345] and h[257:262]==b'ustar' and h[263:265]==b'00' else '')+h[:100].split(b'\0')[0].decode(); long=None
        yield name,body
for name,body in entries():
    k=name.split('clips/')[-1]
    if k not in want: continue
    try:
        x,sr=sf.read(io.BytesIO(body),dtype='float32')
        if x.ndim>1: x=x.mean(1)
        if sr!=16000: x=resample_poly(x,16000,sr) if 16000%sr else resample_poly(x,16000//sr,1)
        x=trim(x)
    except Exception as e: bad+=1; x=None
    if x is None: continue
    y=np.clip(x*32767,-32768,32767).astype(np.int16); out.write(y.tobytes()); idx.append((lang+want[k][:24],at,len(y))); at+=len(y)
out.close(); np.save(f'set/{lang}.npy',np.array(idx,dtype=[('s','U40'),('a','i8'),('n','i4')]))
print(lang,len(idx),len(set(i[0] for i in idx)),'bad',bad,flush=True)

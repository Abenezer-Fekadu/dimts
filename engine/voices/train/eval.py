"""python -I eval.py model.pt out.json, then score.mjs: how well people are told apart, on voices the model never learned from.
arabic: made-up talks of 2-4 people (speaker labels of MSWC). amharic: a man and a woman taking turns; FLEURS does not say
who reads, so two readings by the same sex may be one person and are not used. one: a single Amharic reading, so one person.
meeting: 30-second excerpts of real AMI meetings, with people talking over each other."""
import json,sys,os,glob,collections,itertools,numpy as np,torch,soundfile as sf
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from model import *
torch.set_num_threads(2); rng=np.random.default_rng(5)
net=Net(); net.load_state_dict(torch.load(sys.argv[1],weights_only=True)); net.eval()
WL,WH=25600,12800
def emb(xs):
    with torch.no_grad(): e=torch.cat([net(feats(torch.from_numpy(np.stack(xs[i:i+64])))) for i in range(0,len(xs),64)])
    return F.normalize(e).numpy()
def norm(y): y=y.astype(np.float32); return y*(0.08/(np.sqrt((y*y).mean())+1e-4))
def eer(e,l):
    s=e@e.T; i,j=np.triu_indices(len(l),1); s=s[i,j]; t=l[i]==l[j]; o=np.argsort(-s); t=t[o]; fa=np.cumsum(~t)/(~t).sum(); fr=1-np.cumsum(t)/t.sum(); k=np.argmin(abs(fa-fr)); return fa[k],s[o][k]
d=np.load('set/ar.npy'); r=np.memmap('set/ar.raw',np.int16,'r'); xs=[];l=[]
for s in np.unique(d['s'])[:120]:
    c=d[d['s']==s]; 
    x=np.concatenate([norm(r[a:a+n]/32768) for _,a,n in c]) 
    for k in range(min(4,len(x)//WL)): xs.append(x[k*WL:(k+1)*WL]); l.append(s)
e=emb(xs); print('Arabic EER %.3f at %.2f'%eer(e,np.array(l)))
real=[]; R=collections.defaultdict(list)
for q in open('dia/all.rttm'): p=q.split(); R[p[1]].append((float(p[3]),float(p[4]),p[7]))
for n,v in R.items():
    if not os.path.exists(f'dia/{n}.wav'): continue
    x=sf.read(f'dia/{n}.wav',dtype='float32')[0]; ref=[set() for _ in range(len(x)//160)]; 
    for a,b,s in v:
        for t in range(int(a*100),min(len(ref),int((a+b)*100))): ref[t].add(s)
    c=collections.Counter(s for q in ref for s in q); real.append((x,ref,sum(1 for s in c if c[s]>=100),n))
def looks(ref):
    runs=[]
    for t,q in enumerate(ref):
        if not q: continue
        if runs and t-runs[-1][1]<25: runs[-1][1]=t+1
        else: runs.append([t,t+1])
    o=[]
    for a,b in runs:
        a/=100;b/=100
        if b-a<=1.6: m=(a+b)/2;h=max(.4,(b-a)/2); o.append((max(0,m-h),m+h)); continue
        t=a
        while t+1.6<b: o.append((t,t+1.6)); t+=.8
        o.append((b-1.6,b))
    return o
def run(x,ref):
    at=looks(ref); w=[norm(x[int(a*16000):int(b*16000)]) for a,b in at]
    e=emb([np.pad(q,(0,WL),'wrap')[:WL] if len(q)<WL else q[:WL] for q in w]); return at,e
rng=np.random.default_rng(11); d=np.load('set/ar.npy'); r=np.memmap('set/ar.raw',np.int16,'r'); P=[]
for s in np.unique(d['s']):
    c=d[d['s']==s]; x=np.concatenate([norm(r[a:a+n]/32768) for _,a,n in c])
    if len(x)>=16000*7: P.append(x)
J=[]
for x,r_,k,n in real: at,e=run(x,r_); J.append(dict(kind='meeting',name=n,k=k,at=at,e=np.round(e,4).tolist(),ref=[sorted(map(str,q)) for q in r_]))
print('Arabic speakers',len(P))
for t in range(90):
    k=2+t%3; who=rng.permutation(len(P))[:k]; pos=[0]*k; x=[];ref=[]; last=-1
    for turn in range(k*4):
        s=turn%k if turn<k else int(rng.choice([q for q in range(k) if q!=last])); n=int(rng.uniform(1.2,4)*16000)//160*160; y=P[who[s]][pos[s]:pos[s]+n]
        if len(y)<12800: continue
        y=y[:len(y)//160*160]; pos[s]+=len(y); last=s; x+=[y,np.zeros(4800,np.float32)]; ref+=[{s}]*(len(y)//160)+[set()]*30
    x=np.concatenate(x); x=x+rng.normal(0,.001,len(x)).astype(np.float32); at,e=run(x,ref); J.append(dict(kind='arabic',name='',k=len(set().union(*ref)),at=at,e=np.round(e,4).tolist(),ref=[sorted(map(str,q)) for q in ref]))
L=sorted(glob.glob('fl/am_et/audio/*/*.wav')); rng.shuffle(L); n=0
for f in L:
    x=sf.read(f,dtype='float32')[0]; x=norm(x[3200:-3200])
    if len(x)<16000*10: continue
    ref=[{0}]*(len(x)//160); at,e=run(x,ref); J.append(dict(kind='one',name='',k=1,at=at,e=np.round(e,4).tolist(),ref=[['0']]*len(ref))); n+=1
    if n>=60: break
# amharic: a man and a woman, the only pairs that are certainly two people (FLEURS does not say who reads)
G={'MALE':[],'FEMALE':[]}
for q in open('fl/am_et/train.tsv'):
    q=q.rstrip('\n').split('\t'); p='fl/am_et/audio/train/'+q[1]
    if os.path.exists(p): G[q[-1]].append(p)
print({k:len(v) for k,v in G.items()})
for g in G.values(): rng.shuffle(g)
for a,b in list(zip(*G.values()))[:60]:
    X=[norm(sf.read(p,dtype='float32')[0][3200:-3200]) for p in (a,b)]; pos=[0,0]; x=[];ref=[]
    for turn in range(10):
        s=turn%2; n=int(rng.uniform(1.2,4)*16000)//160*160; y=X[s][pos[s]:pos[s]+n]; y=y[:len(y)//160*160]
        if len(y)<12800: continue
        pos[s]+=len(y); x+=[y,np.zeros(4800,np.float32)]; ref+=[{s}]*(len(y)//160)+[set()]*30
    x=np.concatenate(x); at,e=run(x,ref); J.append(dict(kind='amharic',name='',k=len(set().union(*ref)),at=at,e=np.round(e,4).tolist(),ref=[sorted(map(str,q)) for q in ref]))
json.dump(J,open(sys.argv[2],'w')); print(len(J))

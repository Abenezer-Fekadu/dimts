# python -I eval.py model.pt : same speaker or not (Arabic, never trained on), simulated Amharic talks (FLEURS), real meetings (AMI excerpts)
import sys,os,glob,collections,itertools,numpy as np,torch,soundfile as sf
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
def ahc(e,thr,k=None):
    n=len(e); C=[[i] for i in range(n)]; S=e@e.T; np.fill_diagonal(S,-9); S=S.copy(); act=list(range(n))
    while len(act)>1:
        sub=S[np.ix_(act,act)]; m=np.unravel_index(sub.argmax(),sub.shape); v=sub[m]
        if (k is None and v<thr) or (k is not None and len(act)<=k): break
        a,b=act[m[0]],act[m[1]]; na,nb=len(C[a]),len(C[b]); S[a]=(S[a]*na+S[b]*nb)/(na+nb); S[:,a]=S[a]; S[a,a]=-9; C[a]+=C[b]; act.remove(b)
    y=np.zeros(n,int)
    for q,a in enumerate(act): y[C[a]]=q
    return y
def refine(e,y,it=3,small=1):
    for _ in range(it):
        ks=[k for k in np.unique(y) if (y==k).sum()>small] or [np.bincount(y).argmax()]
        c=np.stack([e[y==k].mean(0) for k in ks]); c/=np.linalg.norm(c,axis=1,keepdims=True); y=(e@c.T).argmax(1)
    return y
def score(hyp,ref):
    # frames of 10 ms; ref: list of sets; only frames with speech; the best mapping
    hs=sorted(set(hyp)); rs=sorted(set().union(*ref)); M=np.zeros((len(hs),len(rs)))
    for h,q in zip(hyp,ref):
        for s in q: M[hs.index(h),rs.index(s)]+=1
    from scipy.optimize import linear_sum_assignment as L
    a,b=L(-M); return M[a,b].sum()/len([1 for q in ref if q])
def talk(x,ref,thr,k):
    T=len(ref); sp=np.array([len(q)>0 for q in ref]); w=[];at=[]
    t=0
    while t<T:
        if not sp[t]: t+=1; continue
        u=t
        while u<T and sp[u:u+20].any(): u+=1
        a=t
        while True:
            c=min(a,max(t,u-160)); c=max(0,min(c,T-160)); w.append(norm(x[c*160:c*160+WL])); at.append((max(t,c)+min(u,c+160))/2)
            if a+160>=u: break
            a+=80
        t=u
    e=emb([np.pad(q,(0,WL-len(q))) for q in w]); y=refine(e,ahc(e,thr,k)); at=np.array(at)
    f=[t for t in range(T) if sp[t]]; hyp=[y[np.abs(at-t).argmin()] for t in f]
    return score(hyp,[ref[t] for t in f]),len(set(hyp)),e,y
# simulated Amharic talks: the same sentence read by different people, cut into turns
row=collections.defaultdict(list)
for f in ('dev','test'):
    p=f'fl/am_et/{f}.tsv'
    if os.path.exists(p):
        for q in open(p): q=q.rstrip('\n').split('\t'); row[(f,q[0])].append((f,q[1]))
sims=[]
for key,v in row.items():
    v=[f'fl/am_et/audio/{a}/{b}' for a,b in v]; v=[q for q in v if os.path.exists(q)]
    if len(v)<2: continue
    turns=[]
    for s,q in enumerate(v[:3]):
        x=sf.read(q,dtype='float32')[0]; x=norm(x[3200:-3200]); a=0
        while a+24000<len(x): n=int(rng.uniform(1.5,5)*16000); turns.append((s,x[a:a+n])); a+=n
    if len(turns)<4: continue
    rng.shuffle(order:=np.arange(len(turns))); x=[];ref=[]
    for o in order: s,y=turns[o]; y=y[:len(y)//160*160]; x+=[y,np.zeros(3200,np.float32)]; ref+=[{s}]*(len(y)//160)+[set()]*20
    sims.append((np.concatenate(x)+rng.normal(0,.001,sum(map(len,x))).astype(np.float32),ref,len(set(s for s,_ in turns))))
    if len(sims)>=int(os.environ.get('SIMS',40)): break
real=[]; R=collections.defaultdict(list)
for q in open('dia/all.rttm'): p=q.split(); R[p[1]].append((float(p[3]),float(p[4]),p[7]))
for n,v in R.items():
    if not os.path.exists(f'dia/{n}.wav'): continue
    x=sf.read(f'dia/{n}.wav',dtype='float32')[0]; ref=[set() for _ in range(len(x)//160)]; 
    for a,b,s in v:
        for t in range(int(a*100),min(len(ref),int((a+b)*100))): ref[t].add(s)
    c=collections.Counter(s for q in ref for s in q); real.append((x,ref,sum(1 for s in c if c[s]>=100),n))
if __name__=='__main__':
    for thr in (.15,.2,.25,.3,.35,.4,.45):
        a=[talk(x,r,thr,None) for x,r,_ in sims]; b=[talk(x,r,thr,None) for x,r,_,_ in real]
        print('thr %.2f  Amharic right %.3f, number right %.2f | meetings right %.3f, number %s'%(thr,np.mean([q[0] for q in a]),np.mean([q[1]==s[2] for q,s in zip(a,sims)]),np.mean([q[0] for q in b]),[(q[1],s[2]) for q,s in zip(b,real)]))
    a=[talk(x,r,0,k) for x,r,k in sims]; b=[talk(x,r,0,k) for x,r,k,_ in real]; print('number given: Amharic %.3f meetings %.3f'%(np.mean([q[0] for q in a]),np.mean([q[0] for q in b])),{s[3]:round(float(q[0]),2) for q,s in zip(b,real)})
    base=[max(collections.Counter(s for q in r for s in q).values())/sum(1 for q in r if q) for _,r,_ in sims],[max(collections.Counter(s for q in r for s in q).values())/sum(1 for q in r if q) for _,r,_,_ in real]; print('everything one person: %.3f %.3f'%(np.mean(base[0]),np.mean(base[1])), 'talks',len(sims))

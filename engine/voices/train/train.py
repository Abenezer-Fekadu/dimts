# speaker embedding from single spoken words, joined to about two seconds; additive angular margin over all speakers
import sys,os,time,glob,numpy as np,torch,torch.nn as nn,torch.nn.functional as F
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from model import *
import soundfile as sf
torch.set_num_threads(1); rng=np.random.default_rng(int(time.time())); TOTAL=int(sys.argv[1]); out=sys.argv[2]; init=None
raw,clip=[],[]
for f in sorted(glob.glob('set/*.npy')):
    l=os.path.basename(f)[:-4]
    if l=='ar': continue  # never trained on: for checking
    d=np.load(f); raw.append(np.memmap(f'set/{l}.raw',np.int16,'r')); o=np.argsort(d['s'],kind='stable'); d=d[o]; u,a=np.unique(d['s'],return_index=True); a=list(a)+[len(d)]
    for i in range(len(u)):
        if a[i+1]-a[i]>=6: clip.append((len(raw)-1,d['a'][a[i]:a[i+1]],d['n'][a[i]:a[i+1]]))
S=len(clip); print('speakers',S,'clips',sum(len(c[1]) for c in clip),flush=True)
noise=np.concatenate([sf.read(f,dtype='float32')[0] for f in glob.glob('sc/_background_noise_/*.wav')])
N=28000
def one(s):
    r,a,n=clip[s]; x=[]; k=0; at=rng.permutation(len(a))
    n0=int(rng.uniform(0.7,1)*N) if rng.random()<.3 else N
    for j in np.tile(at,4):
        y=np.asarray(raw[r][a[j]:a[j]+n[j]]).astype(np.float32)/32768; y=y*(0.08/(np.sqrt((y*y).mean())+1e-4)); x.append(y); k+=len(y)
        if k>=N+1600: break
    x=np.concatenate(x); o=int(rng.integers(max(1,len(x)-N))); x=x[o:o+N]
    if len(x)<N: x=np.pad(x,(0,N-len(x)),'wrap') if len(x) else np.zeros(N,np.float32)
    return s,x
def batch(B):
    ss=rng.permutation(S)[:B//2]; z=[one(int(s)) for s in np.concatenate([ss,ss])]; y=torch.tensor([s for s,_ in z]); x=torch.from_numpy(np.stack([a for _,a in z]))
    # a room: decaying noise after the direct sound
    m=rng.random(B)<.5; k=int(m.sum())
    if k:
        t=torch.arange(4800)/16000; h=torch.randn(k,4800)*torch.exp(-t*6.9/torch.from_numpy(rng.uniform(.1,.6,(k,1)).astype(np.float32)))*torch.from_numpy(rng.uniform(.01,.12,(k,1)).astype(np.float32)); h[:,0]=1
        i=torch.from_numpy(np.where(m)[0]); L=1<<16; x[i]=torch.fft.irfft(torch.fft.rfft(x[i],L)*torch.fft.rfft(h,L),L)[:,:N]
    # noise of rooms and streets, and of other people
    e=x.pow(2).mean(1,keepdim=True).sqrt(); o=rng.integers(0,len(noise)-N,B); w=torch.from_numpy(np.stack([noise[j:j+N] for j in o])); 
    c=torch.from_numpy(rng.random(B)<.3)[:,None]; w=torch.where(c,sum(x[torch.randperm(B)] for _ in range(3)),w); w=w/(w.pow(2).mean(1,keepdim=True).sqrt()+1e-4)*e
    g=torch.from_numpy(np.where(rng.random(B)<.75,10**(-rng.uniform(5,30,B)/20),0).astype(np.float32))[:,None]*torch.where(c,.6,1.); x=x+w*g
    f=feats(x)
    # a cheap microphone or a phone line: the high bands are gone
    for j in np.where(rng.random(B)<.2)[0]: q=int(rng.integers(26,38)); f[j,q:]=-torch.rand(1)*.5+torch.randn(MEL-q,f.shape[2])*.3
    for j in np.where(rng.random(B)<.4)[0]: q=int(rng.integers(0,34)); f[j,q:q+int(rng.integers(1,6))]=0
    return f,y
import multiprocessing as mp
def feed(q,seed):
    global rng
    torch.set_num_threads(1); rng=np.random.default_rng(seed); torch.manual_seed(seed)
    while True: x,y=batch(192); q.put((x.numpy().astype(np.float16),y.numpy()))
Q=mp.get_context('fork').Queue(6); PS=[mp.get_context('fork').Process(target=feed,args=(Q,int(time.time())*10+k),daemon=True) for k in range(int(os.environ.get('W','1')))]
for w in PS: w.start()
torch.set_num_threads(int(os.environ.get('TH','3')))
torch.manual_seed(1); net=Net(); cls=nn.Parameter(torch.randn(S,96)*.01)
print('params',sum(p.numel() for p in net.parameters())); B=192
opt=torch.optim.AdamW([{'params':net.parameters(),'weight_decay':.02},{'params':[cls],'weight_decay':0.,'k':4.}],lr=1e-3); T=time.time(); step=0; avg=None; q=None
import copy; ema=copy.deepcopy(net)
if os.path.exists(out+'.all'):
    torch.serialization.add_safe_globals([np._core.multiarray.scalar,np.dtype,np.dtypes.Float64DType]); c=torch.load(out+'.all',weights_only=True); net.load_state_dict(c['net']); ema.load_state_dict(c['ema']); opt.load_state_dict(c['opt']); cls.data.copy_(c['cls']); step=c['step']; print('goes on at',step,flush=True)
while True:
    p=step/TOTAL
    if p>=1: break
    lr=min(1,(step+1)/300)*(.02+.98*.5*(1+np.cos(np.pi*p)))*(2e-3 if not init else 1e-3)
    for g in opt.param_groups: g['lr']=float(lr*g.get('k',1.))
    x,y=Q.get(); x=torch.from_numpy(x).float(); y=torch.from_numpy(y)
    z=F.normalize(net(x)); H=B//2; pair=F.cross_entropy(z[:H]@z[H:].T*15,torch.arange(H)); hit=((z[:H]@z[H:].T).argmax(1)==torch.arange(H)).float().mean().item(); c=z@F.normalize(cls).T; mar=.2*min(1,p*5 if not init else 1); t=c.gather(1,y[:,None]).clamp(-.999,.999); u=torch.cos(torch.acos(t)+mar); c2=c.scatter(1,y[:,None],u)*(18+12*min(1,2*p))
    loss=F.cross_entropy(c2,y)+pair*(1.5-p); opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(),5.); opt.step(); step+=1
    with torch.no_grad():
        for a,b in zip(ema.state_dict().values(),net.state_dict().values()): a.copy_(b) if a.dtype!=torch.float32 else a.lerp_(b,.005 if step>500 else .05)
    acc=(c.argmax(1)==y).float().mean().item(); new=(loss.item(),acc,pair.item(),hit); avg=new if avg is None else tuple(a*.95+b*.05 for a,b in zip(avg,new))
    if step in (5,10,20) or step%50==0: print(step,'%.2f'%p,'loss %.2f acc %.3f pair %.2f hit %.3f'%avg,'%.0fs'%(time.time()-T),flush=True)
    if step%200==0: torch.save(ema.state_dict(),out); torch.save({'net':net.state_dict(),'ema':ema.state_dict(),'opt':opt.state_dict(),'cls':cls.data,'step':step},out+'.tmp'); os.replace(out+'.tmp',out+'.all')
torch.save(ema.state_dict(),out); print('done',step,flush=True)

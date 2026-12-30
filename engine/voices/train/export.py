"""python -I export.py model.pt voices.bin [check.f32]: folds batch normalization in, 8 bits a weight, and writes the file the Rust code reads."""
import sys,os,struct,numpy as np,torch
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from model import *
net=Net(); net.load_state_dict(torch.load(sys.argv[1],weights_only=True)); net.eval()
out=open(sys.argv[2],'wb'); N=lambda t:t.detach().numpy().astype(np.float32)
def put(w,b):  # w: out x in
    s=np.maximum(np.abs(w).max(1),1e-9)/127; q=np.round(w/s[:,None]).clip(-127,127).astype(np.int8)
    out.write(struct.pack('<HH',*w.shape)+s.astype('<f4').tobytes()+b.astype('<f4').tobytes()+q.tobytes())
def bn(w,n,b=0):
    g=N(n.weight)/np.sqrt(N(n.running_var)+n.eps); return w*g[:,None],(b-N(n.running_mean))*g+N(n.bias)
w=N(net.i.weight); put(*bn(w.transpose(0,2,1).reshape(len(w),-1),net.n))  # [channel][step][band]
for l in net.l: put(*bn(N(l.a.weight)[:,:,0],l.n1)); put(*bn(N(l.d.weight)[:,0],l.n2)); put(*bn(N(l.b.weight)[:,:,0],l.n3))
put(*bn(N(net.m.weight)[:,:,0],net.mn)); put(N(net.q.weight)[:,:,0],N(net.q.bias)); put(N(net.r.weight)[:,:,0],N(net.r.bias))
g=N(net.pn.weight)/np.sqrt(N(net.pn.running_var)+net.pn.eps); o=N(net.o.weight)*g[None]; b=N(net.o.weight)@(N(net.pn.bias)-N(net.pn.running_mean)*g); put(*bn(o,net.on,b)); out.close(); print(os.path.getsize(sys.argv[2]))
if len(sys.argv)>3:
    x=torch.from_numpy(np.fromfile(sys.argv[3],np.float32)); y=x*(0.08/(x.pow(2).mean().sqrt()+1e-4)); print(*F.normalize(net(feats(y[None])))[0].tolist())

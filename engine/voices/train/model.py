import torch,torch.nn as nn,torch.nn.functional as F,math
SR,NF,WIN,HOP,MEL=16000,512,400,160,40
def melbank():
    m=lambda f:2595*math.log10(1+f/700); inv=lambda x:700*(10**(x/2595)-1)
    p=[inv(m(60)+(m(7600)-m(60))*i/(MEL+1)) for i in range(MEL+2)]; b=torch.zeros(MEL,NF//2+1)
    for i in range(MEL):
        for k in range(NF//2+1):
            f=k*SR/NF; b[i,k]=max(0,min((f-p[i])/(p[i+1]-p[i]),(p[i+2]-f)/(p[i+2]-p[i+1])))
    return b
BANK=melbank(); W=torch.hann_window(WIN,periodic=False)
def feats(x):  # B,N -> B,MEL,T   (T = (N-400)//160+1), each band's mean over the window removed
    f=x.unfold(1,WIN,HOP)*W; p=torch.fft.rfft(f,NF).abs()**2
    y=torch.log(p@BANK.T+1e-6).transpose(1,2); return y-y.mean(2,keepdim=True)
def pw(c,x): return c(x)
class Block(nn.Module):
    def __init__(s,C,k,d):
        super().__init__(); s.a=nn.Conv1d(C,C,1,bias=False); s.n1=nn.BatchNorm1d(C); s.d=nn.Conv1d(C,C,k,dilation=d,padding=d*(k//2),groups=C,bias=False); s.n2=nn.BatchNorm1d(C); s.b=nn.Conv1d(C,C,1,bias=False); s.n3=nn.BatchNorm1d(C)
    def forward(s,x): return x+s.n3(pw(s.b,F.relu(s.n2(s.d(F.relu(s.n1(pw(s.a,x))))))))
class Net(nn.Module):
    def __init__(s,C=160,L=5,P=256,E=96):
        super().__init__(); s.i=nn.Conv1d(MEL,C,5,stride=2,padding=2,bias=False); s.n=nn.BatchNorm1d(C)
        s.l=nn.ModuleList([Block(C,5,d) for d in (1,2,3,4,6)[:L]]); s.m=nn.Conv1d(C*L,P,1,bias=False); s.mn=nn.BatchNorm1d(P)
        s.q=nn.Conv1d(P,64,1); s.r=nn.Conv1d(64,P,1); s.pn=nn.BatchNorm1d(2*P); s.o=nn.Linear(2*P,E,bias=False); s.on=nn.BatchNorm1d(E)
    def forward(s,x):
        x=F.relu(s.n(s.i(x))); h=[]
        for b in s.l: x=b(x); h.append(x)
        x=F.relu(s.mn(pw(s.m,torch.cat(h,1)))); a=torch.softmax(pw(s.r,torch.tanh(pw(s.q,x))),2)
        m=(a*x).sum(2); v=((a*x*x).sum(2)-m*m).clamp(min=1e-6).sqrt(); return s.on(s.o(s.pn(torch.cat([m,v],1))))

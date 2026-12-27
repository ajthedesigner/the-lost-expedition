"""Turns the reduced model, its baked maps and the motion files into game assets.
python3 5_build.py <folder with the baked maps> <work folder>   then   node 6_pack.mjs <work folder> assets"""
import sys,os,json,colorsys;H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import numpy as np;from PIL import Image,ImageDraw,ImageFilter;from glb import GLB
B,W=sys.argv[1]+'/',sys.argv[2]+'/';E=H+'/../../../design/explorer/';os.makedirs(W,exist_ok=True);A=H+'/../../../assets/'
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
SH=np.array([0,0,.0036])                       # my mesh -> game body space (her hips sit just ahead of the origin)
RZ=np.array([0,0,-.03])                        # rig space -> game body space
# --- mesh
g=GLB(E+'view.glb');pr=g.j['meshes'][0]['primitives'][0];a=pr['attributes'];P=g.acc(a['POSITION']).astype(float)+SH;N=g.acc(a['NORMAL']);T=g.acc(a['TEXCOORD_0']);IX=g.acc(pr['indices']).reshape(-1,3).astype(np.uint32)
r=GLB(E+'clips/459.glb');ra=r.j['meshes'][0]['primitives'][0]['attributes'];RP=r.acc(ra['POSITION']).astype(float)+RZ;RJ=r.acc(ra['JOINTS_0']);RW=r.acc(ra['WEIGHTS_0']).astype(float)
def bind(G):
    s=G.j['skins'][0];return {G.j['nodes'][j]['name']:np.linalg.inv(m) for j,m in zip(s['joints'],G.acc(s['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float))},[G.j['nodes'][j]['name'] for j in s['joints']]
BM,JN=bind(r);J={k:m[:3,3]+RZ for k,m in BM.items()}
# --- skeleton: the rig's joints, with knees and ankles moved to the middle of the leg, plus fingers, forearm twist and pack
for S,sg in(('Left',1),('Right',-1)):
    J[S+'Leg']=np.array([sg*.127,.541,.052]);J[S+'Foot']=np.array([sg*.161,.148,-.018]);J[S+'ToeBase']=np.array([sg*.190,.050,.078]);J[S+'UpLeg']=np.array([sg*.094,.906,.006])
    J[S+'Arm']=np.array([sg*.157,1.356,-.020]);J[S+'Shoulder']=np.array([sg*.032,1.356,.018])
for k in('Hips','Spine02','Spine01','Spine','neck','Head'):J[k][0]=0
bones=[('hips',-1,J['Hips']),('waist',0,J['Spine02']),('spine',1,J['Spine01']),('chest',2,J['Spine']),('neck',3,J['neck']),('head',4,J['Head']),('pack',3,np.array([0,1.38,-.075]))]
src={'hips':'Hips','waist':'Spine02','spine':'Spine01','chest':'Spine','neck':'neck','head':'Head'};hand={}
for s,S,sg in(('L','Left',1),('R','Right',-1)):
    b=len(bones);w=np.array([.411,1.012,.056] if sg>0 else [-.417,1.011,.059])+RZ
    tip=np.array([.535,.835,.102] if sg>0 else [-.534,.836,.103])+RZ;u=tip-w;L=np.linalg.norm(u);u/=L
    n=np.array([-.755,-.599,-.264] if sg>0 else [.768,-.582,-.265]);v=np.cross(n,u);v*=np.sign(v[2]);k=L/.221;hand[s]=dict(w=w,u=u,v=v,n=n,k=k)
    at=lambda x,y,z=0:w+(u*x+v*y+n*z)*k
    fo=J[S+'ForeArm'];bones+=[('cla'+s,3,J[S+'Shoulder']),('arm'+s,b,J[S+'Arm']),('fore'+s,b+1,fo),('tw'+s,b+2,(fo+w)/2),('hand'+s,b+2,w),('fing'+s,b+4,at(.125,0,-.006)),('tip'+s,b+5,at(.176,0,.004)),('thumb'+s,b+4,at(.055,.036,.010)),('thumbt'+s,b+7,at(.115,.060,.014))]
    src.update({'cla'+s:S+'Shoulder','arm'+s:S+'Arm','fore'+s:S+'ForeArm','hand'+s:S+'Hand'})
for s,S in(('L','Left'),('R','Right')):
    b=len(bones);bones+=[('thigh'+s,0,J[S+'UpLeg']),('shin'+s,b,J[S+'Leg']),('foot'+s,b+1,J[S+'Foot']),('toe'+s,b+2,J[S+'ToeBase'])];src.update({'thigh'+s:S+'UpLeg','shin'+s:S+'Leg','foot'+s:S+'Foot','toe'+s:S+'ToeBase'})
ID={n:i for i,(n,_,_) in enumerate(bones)};NB=len(bones)
# --- weights: copied from the rig by position, then cleaned up
inv={v:k for k,v in src.items()};inv.update(head_end='head',headfront='head');jm=[ID[inv[n]] for n in JN]
key=lambda p:tuple(np.round(p*4000).astype(int));look={}
for i,p in enumerate(RP):look.setdefault(key(p),i)
from itertools import product
near=np.zeros(len(P),int);miss=0
for i,p in enumerate(P):
    q=np.round(p*4000).astype(int);h=look.get(tuple(q))
    if h is None:
        h=next((look[t] for t in (tuple(q+np.array(o)) for o in product((-1,0,1),repeat=3)) if t in look),None)
    if h is None:miss+=1;h=int(np.argmin(((RP-p)**2).sum(1)))
    near[i]=h
print('weights matched, by search:',miss,'worst distance mm',round(1000*np.sqrt(((RP[near]-P)**2).sum(1)).max(),2))
D=np.zeros((len(P),NB))
for k in range(4):np.add.at(D,(np.arange(len(P)),np.array(jm)[RJ[near,k]]),RW[near,k])
def only(m,keep,to):    # inside mask m (0..1) drop every bone except `keep`, giving what is left to `to`
    k=np.zeros(NB,bool);k[[ID[x] for x in keep]]=1;x=D*np.where(k,1,1-m[:,None]);x[:,ID[to]]+=D.sum(1)-x.sum(1);D[:]=x
x,y,z=P.T
only(sm(1.475,1.51,y)*(abs(x)<.2),['head'],'head')
pk=(abs(x)<.172)*(y>1.047)*(y<1.50)*sm(np.where(y>1.33,-.098,-.074),np.where(y>1.33,-.118,-.098),z)
only(pk,['chest'],'chest');D[:,ID['pack']]=D[:,ID['chest']]*pk;D[:,ID['chest']]*=1-pk
# everything this far out is hand; the automatic rig left some fingertips on the thigh
for s,sg in(('L',1),('R',-1)):only((x*sg>.33)*(y<1.09),['fore'+s,'hand'+s],'hand'+s)
# nothing below the belt follows an arm, however close the hand hangs
ARM=[ID[b+s] for b in('arm','fore','hand') for s in'LR'];far=(D[:,ARM].sum(1)<.5)&(y<1.02);only(far*1.,[b for b in ID if ID[b] not in ARM],'hips')
for s,sg in(('L',1),('R',-1)):
    h=hand[s];q=(P-h['w'])/h['k'];uu,vv,nn=q@h['u'],q@h['v'],q@h['n'];own=D[:,[ID[b+s] for b in('arm','fore','hand')]].sum(1)>.5;side=own&(x*sg>.33)&(y<1.09)
    f=J[('Left' if sg>0 else 'Right')+'ForeArm'];ax=h['w']-f;t=((P-f)@ax)/(ax@ax);arm=own&(x*sg>.2)&(y<1.25)
    # cuff and palm stiff, a soft wrist just behind the cuff
    c=side*sm(-.035,.012,uu);only(c,['hand'+s],'hand'+s);only(arm*sm(-.2,.1,t)*(1-c)*sm(.35,.6,t),['fore'+s,'hand'+s],'fore'+s)
    tw=sm(.22,.92,t)*arm;D[:,ID['tw'+s]]=D[:,ID['fore'+s]]*tw;D[:,ID['fore'+s]]*=1-tw
    hw=D[:,ID['hand'+s]].copy();line=.047+.1*np.clip(uu-.115,0,1);th=side*sm(.036,.050,vv+.35*np.clip(uu-.085,-.05,.0))*sm(.040,.075,uu)*(uu<.17);th=np.where(uu>.118,side*(vv>line)*1.,th);t2=th*sm(.106,.124,uu)
    fi=side*(1-(th>.5))*sm(.112,.140,uu)*(vv<.046);f2=fi*sm(.166,.187,uu)
    D[:,ID['thumbt'+s]]=hw*t2;D[:,ID['thumb'+s]]=hw*(th-t2);D[:,ID['tip'+s]]=hw*f2;D[:,ID['fing'+s]]=hw*(fi-f2);D[:,ID['hand'+s]]=hw*np.clip(1-th-fi,0,1)
    # holster, thigh pocket: ride the thigh, not the hip
    only((x*sg<.33)*sm(.158,.185,x*sg)*sm(.60,.64,y)*(1-sm(.80,.86,y)),['thigh'+s],'thigh'+s)
    # boots stay stiff above the ankle, soles bend at the ball
    only(sm(.250,.215,y)*(x*sg>0)*(y<.3),['foot'+s,'toe'+s,'shin'+s],'foot'+s)
# soften the seams the region edits made, a little, along the surface
edges=np.unique(np.sort(np.concatenate([IX[:,[0,1]],IX[:,[1,2]],IX[:,[2,0]]]),1),axis=0)
_,weld=np.unique(np.round(P*20000).astype(int),axis=0,return_inverse=True);weld=weld.ravel();nw=weld.max()+1;X=np.zeros((nw,NB));cn=np.bincount(weld,minlength=nw);np.add.at(X,weld,D);X/=cn[:,None];e=weld[edges];e=e[e[:,0]!=e[:,1]]
stiff=np.zeros(nw);np.maximum.at(stiff,weld,np.maximum(pk>.98,(y>1.52)).astype(float))
for _ in range(3):
    s_=np.zeros_like(X);c=np.zeros(nw);np.add.at(s_,e[:,0],X[e[:,1]]);np.add.at(s_,e[:,1],X[e[:,0]]);np.add.at(c,e[:,0],1);np.add.at(c,e[:,1],1);X=X+(s_/np.maximum(c,1)[:,None]-X)*(.5*(1-stiff))[:,None]
D=X[weld];o=np.argsort(-D,1)[:,:4];w=np.take_along_axis(D,o,1);w/=w.sum(1,keepdims=True)
print('bones',NB,'heaviest dropped influence',round(1-np.take_along_axis(D/D.sum(1,keepdims=True),o,1).sum(1).min(),3))
P.astype(np.float32).tofile(W+'pos.f32');N.astype(np.float32).tofile(W+'nrm.f32');T.astype(np.float32).tofile(W+'uv.f32');o.astype(np.uint8).tofile(W+'joint.u8');w.astype(np.float32).tofile(W+'weight.f32');IX.tofile(W+'index.u32')
# --- motion: each bone's turn away from the rest pose, relative to its parent
def quat(m):
    q=np.empty(4);t=np.trace(m)
    if t>0:s=np.sqrt(t+1)*2;q[:]=((m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4)
    else:
        i=int(np.argmax(np.diag(m)));j,k=(i+1)%3,(i+2)%3;s=np.sqrt(1+m[i,i]-m[j,j]-m[k,k])*2;q[i]=s/4;q[j]=(m[j,i]+m[i,j])/s;q[k]=(m[k,i]+m[i,k])/s;q[3]=(m[k,j]-m[j,k])/s
    return q/np.linalg.norm(q)
def rot(q):
    x,y,z,w=q/np.linalg.norm(q);return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
CL={'kong':431,'lazy':432,'hurdle':428,'dive':433,'fliproll':459,'back':452,'wallflip':450,'roll':159,'slide':517,'sprint':509,'bar':495,'wall':445}
CB=[b for b in src];out=[];clips={};fr=0
for name,num in CL.items():
    G=GLB(E+f'clips/{num}.glb');M,_=bind(G);nd=G.j['nodes'];par={c:i for i,n in enumerate(nd) for c in n.get('children',[])};an=G.j['animations'][0];ch={}
    for c in an['channels']:s=an['samplers'][c['sampler']];ch[(c['target']['node'],c['target']['path'])]=(G.acc(s['input']),G.acc(s['output']))
    n=max(len(v[0]) for v in ch.values());nm={x.get('name'):i for i,x in enumerate(nd)}
    def world(i,f,memo):
        if i in memo:return memo[i]
        v=nd[i];get=lambda p,d:(lambda c:c[1][min(f,len(c[1])-1)])(ch[(i,p)]) if (i,p) in ch else np.array(v.get(p,d),float)
        m=np.eye(4);m[:3,:3]=rot(np.array(get('rotation',[0,0,0,1]),float))*np.array(get('scale',[1,1,1]),float);m[:3,3]=get('translation',[0,0,0])
        if i in par:m=world(par[i],f,memo)@m
        memo[i]=m;return m
    fs=[]
    for f in range(n):
        memo={};dl={}
        for b,S in src.items():
            m=world(nm[S],f,memo)[:3,:3];m=m/np.linalg.norm(m,axis=0);k=M[S][:3,:3];k=k/np.linalg.norm(k,axis=0);dl[b]=m@k.T
        hp=world(nm['Hips'],f,memo)[:3,3]+RZ-J['Hips'];row=[hp]
        for b in CB:
            p=bones[ID[b]][1];row.append(quat(dl[b] if p<0 else dl[bones[p][0]].T@dl[b]))
        fs.append(row)
    H=np.array([f[0] for f in fs]);Q=np.array([f[1:] for f in fs])
    for f in range(1,n):Q[f]*=np.where((Q[f]*Q[f-1]).sum(1,keepdims=True)<0,-1,1)
    out.append((H,Q));clips[name]=dict(at=fr,n=n);fr+=n;print(name.ljust(9),n,'frames, hips',H.min(0).round(2),H.max(0).round(2))
H=np.concatenate([o[0] for o in out]);Q=np.concatenate([o[1] for o in out]);(np.round(H*4000).astype(np.int16)).tofile(W+'hips.i16');(np.round(Q*32767).astype(np.int16)).tofile(W+'quat.i16')
R3=lambda v:[round(float(c),5) for c in v]
json.dump(dict(bones=[dict(name=n,parent=p,pos=R3(q)) for n,p,q in bones],hand={s:{k:R3(hand[s][k]) for k in'uvn'} for s in hand},clipBones=CB,clips=clips,frames=fr,fps=30),open(W+'def.json','w'))
# --- maps
al=Image.open(B+'albedo.png').convert('RGB').resize((2048,2048),Image.LANCZOS);c=np.asarray(al).astype(float)/255;S=2048
reg=Image.new('L',(S,S));d=ImageDraw.Draw(reg);px=np.stack([T[:,0]*S,T[:,1]*S],1);cen=P[IX].mean(1)
for t,m in zip(IX,cen):
    if m[1]>1.44:d.polygon([tuple(v) for v in px[t]],fill=90 if (m[2]>.055 and 1.525<m[1]<1.63 and abs(m[0])<.075) else 255)
reg=np.asarray(reg.filter(ImageFilter.MaxFilter(9))).astype(float)/255
mx,mn=c.max(2),c.min(2);sat=(mx-mn)/np.maximum(mx,1e-4);lum=c@np.array([.3,.55,.15]);hue=(np.where(mx==c[...,0],(c[...,1]-c[...,2])/np.maximum(mx-mn,1e-4),9))*60
skin=sm(4,9,hue)*(1-sm(34,42,hue))*sm(.18,.26,sat)*(1-sm(.62,.72,sat))*sm(.50,.62,mx)
hair=(reg>.9)*(1-sm(.36,.50,lum))*(1-skin)*(1-sm(.42,.5,c[...,2]))
hair=np.asarray(Image.fromarray((hair*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(float)/255
k=np.clip(lum/.42,0,1)[...,None]**.85;warm=np.array([.16,.085,.055])*(1-k)+np.array([.66,.40,.255])*k;c=c+(warm-c)*(hair*.80)[...,None]
Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8)).save(A+'explorer/colour.webp',quality=91,method=6)
Image.open(B+'normal.png').convert('RGB').resize((S,S),Image.LANCZOS).save(A+'explorer/normal.jpg',quality=93,subsampling=0)
g1=lambda f:np.asarray(Image.open(B+f+'.png').convert('L').resize((1024,1024),Image.LANCZOS)).astype(float)/255
half=lambda m:np.asarray(Image.fromarray((np.clip(m,0,1)*255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS)).astype(float)/255
ro,me,sk,ha=g1('rough'),sm(.42,.62,g1('metal')),half(skin),half(hair);ro=np.clip(ro,.34,.95);ro=ro+(.50-ro)*sk;ro=ro+(.46-ro)*ha
ao=g1('ao');soft=np.asarray(Image.open(B+'ao.png').convert('L').resize((1024,1024),Image.LANCZOS).filter(ImageFilter.GaussianBlur(2.5))).astype(float)/255
ao=1-(1-ao)*(1-sk)*.9-(1-soft)*sk*.34   # skin bounces light into its own creases, cloth and leather do not
Image.fromarray((np.stack([np.clip(ao,0,1),ro,np.maximum(me*(1-sk),sk*.33)],2)*255).astype(np.uint8)).save(A+'explorer/surface.jpg',quality=92,subsampling=0)
print('skin',round(skin.mean(),3),'hair',round(hair.mean(),3),{f:os.path.getsize(A+'explorer/'+f)//1024 for f in os.listdir(A+'explorer')})

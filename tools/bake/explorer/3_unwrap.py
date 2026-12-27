# blender -b --factory-startup -P 3_unwrap.py -- <work folder>
import sys,os;W=os.path.join(sys.argv[-1],'')
import bpy,bmesh,math,heapq,numpy as np
from collections import defaultdict
bpy.ops.wm.open_mainfile(filepath=W+'low.blend')
lo=bpy.data.objects['low'];sc=bpy.context.scene
for x in sc.objects:x.select_set(False)
lo.select_set(True);bpy.context.view_layer.objects.active=lo
def reg(c):
    if c.z>1.44 and c.y<-.005: return 'face'
    if abs(c.x)>.44: return 'hand'
    if c.z>1.44: return 'hair'
    if c.z<.32: return 'boot'
    return 'body'
bm=bmesh.new();bm.from_mesh(lo.data);bm.faces.ensure_lookup_table()
F=len(bm.faces);A=[f.calc_area() for f in bm.faces];N=[f.normal.copy() for f in bm.faces];K=[reg(f.calc_center_median()) for f in bm.faces]
AD=[[(g.index,e.calc_length()) for e in f.edges for g in e.link_faces if g is not f] for f in bm.faces]
flat=[sum(1-N[i].dot(N[j]) for j,_ in AD[i]) for i in range(F)]
R=[0]*F
def cluster(fs,cone,amin,base):
    S=set(fs);r={i:-1 for i in fs};mem={};nor={};k=0;cc=math.cos(math.radians(cone))
    for s in sorted(fs,key=lambda i:flat[i]):
        if r[s]!=-1:continue
        n=N[s]*0;h=[(0,s)];r[s]=-2;m=[]
        while h:
            c,i=heapq.heappop(h)
            if m and n.normalized().dot(N[i])<cc:r[i]=-1;continue
            r[i]=k;m.append(i);n=n+N[i]*A[i];nn=n.normalized()
            for j,_ in AD[i]:
                if j in S and r[j]==-1:r[j]=-2;heapq.heappush(h,(1-nn.dot(N[j]),j))
        mem[k]=m;nor[k]=n;k+=1
    area={q:sum(A[i] for i in m) for q,m in mem.items()};q=[(area[x],x) for x in mem];heapq.heapify(q)
    while q:
        a,x=heapq.heappop(q)
        if x not in mem or abs(a-area[x])>1e-12:continue
        if a>amin:break
        b=defaultdict(float)
        for i in mem[x]:
            for j,l in AD[i]:
                if j in S and r[j]!=x:b[r[j]]+=l
        if not b:continue
        t=max(b,key=lambda y:b[y]*(1.05+nor[y].normalized().dot(nor[x].normalized())))
        for i in mem[x]:r[i]=t
        mem[t]+=mem.pop(x);area[t]+=a;nor[t]=nor[t]+nor[x];heapq.heappush(q,(area[t],t))
    out={}
    for m in mem.values():out[base]=m;base+=1
    return out,base
def overlap(P):  # share of covered cells hit by more than one triangle
    mn=P.reshape(-1,2).min(0);sz=(P.reshape(-1,2).max(0)-mn).max();G=220;Q=(P-mn)/sz*(G-1);c=np.zeros((G+1,G+1),np.int16)
    d=(Q[:,1]-Q[:,0]);e=(Q[:,2]-Q[:,0]);ar=d[:,0]*e[:,1]-d[:,1]*e[:,0]
    for t,a in zip(Q,ar):
        if abs(a)<1e-7:continue
        x0,y0=np.ceil(t.min(0)).astype(int);x1,y1=np.floor(t.max(0)).astype(int)
        if x1<x0 or y1<y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));w1=((X-t[0,0])*(t[2,1]-t[0,1])-(Y-t[0,1])*(t[2,0]-t[0,0]))/a;w2=((Y-t[0,1])*(t[1,0]-t[0,0])-(X-t[0,0])*(t[1,1]-t[0,1]))/a
        c[y0:y1+1,x0:x1+1]+=(w1>1e-6)&(w2>1e-6)&(w1+w2<1-1e-6)
    return (c>1).sum()/max(1,(c>0).sum())
def squashed(P,ids): # share of the piece's surface that got far less texture than the rest of it
    d=P[:,1]-P[:,0];e=P[:,2]-P[:,0];u=abs(d[:,0]*e[:,1]-d[:,1]*e[:,0])/2;a=np.array([A[i] for i in ids]);t=np.sqrt(u/np.maximum(a,1e-12));m=np.median(np.repeat(t,1+(a/a.mean()*4).astype(int)));m=max(m,np.sqrt(u.sum()/a.sum()));return a[(t<.4*m)].sum()/a.sum()
mem,base=cluster(list(range(F)),68,.0009,0);lev={r:0 for r in mem};print('start',len(mem))
L=[(68,.0009),(60,.0005),(55,.0002),(50,.00008),(45,.00003),(40,0)]
ch=None
for it in range(7):
    for r,m in mem.items():
        for i in m:R[i]=r
    for e in bm.edges:e.seam=len({R[f.index] for f in e.link_faces})>1
    bm.to_mesh(lo.data)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.001);bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.average_islands_scale();bpy.ops.object.mode_set(mode='OBJECT')
    U=np.zeros(F*3*2,np.float32);lo.data.uv_layers.active.data.foreach_get('uv',U);U=U.reshape(F,3,2).astype(float)
    bad=[r for r,m in mem.items() if lev[r]<5 and (overlap(U[m])>.006 or squashed(U[m],m)>.03)];print(it,'islands',len(mem),'overlapping',len(bad))
    if not bad or it==6:break
    for r in bad:
        l=lev[r]+1;new,base=cluster(mem.pop(r),*L[l],base);mem.update(new)
        for k in new:lev[k]=l
# whatever is still squashed is laid flat triangle group by triangle group: straight projection along the piece's own normal
for r,m in mem.items():
    if squashed(U[m],m)>.03:
        n=sum((N[i]*A[i] for i in m),N[0]*0).normalized();x=n.orthogonal().normalized();y=n.cross(x);sc_=1;V=np.array([[(v.co.dot(x),v.co.dot(y)) for v in bm.faces[i].verts] for i in m]);a3=sum(A[i] for i in m);good=np.sqrt(sum(abs((U[i][1]-U[i][0])[0]*(U[i][2]-U[i][0])[1]-(U[i][1]-U[i][0])[1]*(U[i][2]-U[i][0])[0])/2 for q in mem.values() for i in q)/sum(A));U[m]=V*good;print('projected',r,len(m),round(a3*1e4,1),'cm2')
S={'face':1.9,'hand':1.25,'hair':1.15,'body':1,'boot':1}
for r,m in mem.items():
    c=defaultdict(float)
    for i in m:c[K[i]]+=A[i]
    U[m]*=S[max(c,key=c.get)]
lo.data.uv_layers.active.data.foreach_set('uv',U.astype(np.float32).ravel())
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.pack_islands(rotate=True,margin=.003,shape_method='CONCAVE');bpy.ops.object.mode_set(mode='OBJECT')
U=np.zeros(F*6,np.float32);lo.data.uv_layers.active.data.foreach_get('uv',U);U=U.reshape(F,3,2);U[:,:,1]*=.95;lo.data.uv_layers.active.data.foreach_set('uv',U.ravel())
d=U[:,1]-U[:,0];e=U[:,2]-U[:,0];a=(d[:,0]*e[:,1]-d[:,1]*e[:,0])/2;print('coverage',abs(a).sum(),'flipped',(a<=0).sum())
bpy.ops.wm.save_as_mainfile(filepath=W+'low3.blend')

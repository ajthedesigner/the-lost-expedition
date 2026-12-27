import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,p):
        b=open(p,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.j=json.loads(b[20:20+n]);s.b=b[20+n+8:]
    def acc(s,i):
        a=s.j['accessors'][i];v=s.j['bufferViews'][a['bufferView']];t=CT[a['componentType']];k=NC[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride',0);sz=np.dtype(t).itemsize*k
        if st and st!=sz:
            r=np.frombuffer(s.b,np.uint8,count=st*(a['count']-1)+sz,offset=o);x=np.stack([r[q*st:q*st+sz] for q in range(a['count'])]).copy().view(t)
        else:x=np.frombuffer(s.b,t,count=a['count']*k,offset=o)
        x=x.reshape(a['count'],k) if k>1 else x
        return x.astype(np.float32)/np.iinfo(t).max if a.get('normalized') else x

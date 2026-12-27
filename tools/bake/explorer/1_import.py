# blender -b --factory-startup -P 1_import.py -- <work folder>
import sys,os;W=os.path.join(sys.argv[-1],'')
import bpy,bmesh,sys,mathutils,math
D=os.path.dirname(os.path.abspath(__file__))+'/../../../design/explorer/'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=D+'model.glb')
o=[x for x in bpy.data.objects if x.type=='MESH'][0]
bpy.context.view_layer.objects.active=o;o.select_set(True)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
zs=[v.co.z for v in o.data.vertices];xs=[v.co.x for v in o.data.vertices];ys=[v.co.y for v in o.data.vertices]
print('bounds',min(xs),max(xs),min(ys),max(ys),min(zs),max(zs))
s=1.80/(max(zs)-min(zs))
o.data.transform(mathutils.Matrix.Scale(s,4)@mathutils.Matrix.Translation((-(min(xs)+max(xs))/2,0,-min(zs))))
bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5);bm.to_mesh(o.data)
print('verts',len(bm.verts),'faces',len(bm.faces),'nonmanifold',sum(not e.is_manifold for e in bm.edges))
# loose parts
seen=set();parts=[]
bm.verts.ensure_lookup_table()
for v in bm.verts:
    if v.index in seen: continue
    st=[v];seen.add(v.index);c=[]
    while st:
        a=st.pop();c.append(a.co)
        for e in a.link_edges:
            b=e.other_vert(a)
            if b.index not in seen: seen.add(b.index);st.append(b)
    parts.append(c)
parts.sort(key=len,reverse=True);print('parts',len(parts))
for c in parts[:40]:
    print(len(c),*[f'{min(p[i] for p in c):.2f}..{max(p[i] for p in c):.2f}' for i in range(3)])
bm.free()
o.name='high'
bpy.ops.wm.save_as_mainfile(filepath=W+'high.blend')

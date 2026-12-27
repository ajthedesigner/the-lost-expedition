# blender -b --factory-startup -P 2_reduce.py -- <work folder>
import sys,os;W=os.path.join(sys.argv[-1],'')
import bpy,bmesh,math,time,mathutils
bpy.ops.wm.open_mainfile(filepath=W+'high.blend')
hi=bpy.data.objects['high'];sc=bpy.context.scene
lo=hi.copy();lo.data=hi.data.copy();lo.name='low';sc.collection.objects.link(lo)
for x in sc.objects:x.select_set(False)
lo.select_set(True);bpy.context.view_layer.objects.active=lo
def reg(c):
    if c.z>1.44 and c.y<-.005: return 'face'
    if abs(c.x)>.44: return 'hand'
    if c.z>1.44: return 'hair'
    if c.z<.32: return 'boot'
    return 'body'
want={'face':15000,'hand':9000,'hair':7000,'boot':8000,'body':25000}
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_mode(type='FACE')
for k,n in want.items():
    bm=bmesh.from_edit_mesh(lo.data);c=0
    for f in bm.faces:
        s=reg(f.calc_center_median())==k;f.select_set(s);c+=s
    bmesh.update_edit_mesh(lo.data)
    bpy.ops.mesh.decimate(ratio=n/c)
    print(k,c,'->',n)
bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.quads_convert_to_tris();bpy.ops.mesh.delete_loose()
bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.0,area_weight=.4)
bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.average_islands_scale()
# more texels for the face, a bit more for hands
bm=bmesh.from_edit_mesh(lo.data);uv=bm.loops.layers.uv.active
for f in bm.faces:
    k=reg(f.calc_center_median());s=1
    c=f.calc_center_median()
    # scale by island: decide per island below
bm.faces.ensure_lookup_table();seen=set()
def key(l):return (l.vert.index,round(l[uv].uv.x,5),round(l[uv].uv.y,5))
from collections import defaultdict
by=defaultdict(list)
for f in bm.faces:
    for l in f.loops:by[key(l)].append(f.index)
isl=0
for f in bm.faces:
    if f.index in seen:continue
    st=[f];seen.add(f.index);g=[]
    while st:
        a=st.pop();g.append(a)
        for l in a.loops:
            for i in by[key(l)]:
                if i not in seen:seen.add(i);st.append(bm.faces[i])
    isl+=1
    ks=[reg(x.calc_center_median()) for x in g];m=max(set(ks),key=ks.count);s={'face':2.0,'hand':1.25,'hair':1.1,'body':1,'boot':1}[m]
    if s!=1:
        for x in g:
            for l in x.loops:l[uv].uv=l[uv].uv*s
print('islands',isl)
bmesh.update_edit_mesh(lo.data)
bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.pack_islands(rotate=True,margin=.0022,shape_method='CONCAVE')
bm=bmesh.from_edit_mesh(lo.data);uv=bm.loops.layers.uv.active
for f in bm.faces:
    f.smooth=True
    for l in f.loops:l[uv].uv.y*=.95
bmesh.update_edit_mesh(lo.data)
bpy.ops.object.mode_set(mode='OBJECT')
print('low tris',len(lo.data.polygons),'verts',len(lo.data.vertices))
# bake
sc.render.engine='CYCLES';sc.cycles.samples=1;sc.render.bake.use_selected_to_active=True;sc.render.bake.cage_extrusion=.012;sc.render.bake.max_ray_distance=.035;sc.render.bake.margin=10
try:
    p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices()
    for d in p.devices:d.use=True
    sc.cycles.device='GPU'
except Exception as e:print(e)
hm=hi.data.materials[0].copy();hi.data.materials.clear();hi.data.materials.append(hm)
nt=hm.node_tree;bs=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0];out=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]
src={k:bs.inputs[k].links[0].from_socket for k in ('Base Color','Roughness','Metallic')}
em=nt.nodes.new('ShaderNodeEmission')
mat=bpy.data.materials.new('explorer');mat.use_nodes=True;lo.data.materials.clear();lo.data.materials.append(mat);n2=mat.node_tree
tn=n2.nodes.new('ShaderNodeTexImage');n2.nodes.active=tn
for x in sc.objects:x.select_set(False)
hi.select_set(True);lo.select_set(True);bpy.context.view_layer.objects.active=lo
def bake(name,typ,size,color):
    t=time.time();im=bpy.data.images.new(name,size,size,alpha=False,float_buffer=False);im.colorspace_settings.name='sRGB' if color else 'Non-Color';tn.image=im;tn.select=True;n2.nodes.active=tn
    bpy.ops.object.bake(type=typ);im.filepath_raw=W+f'{name}.png';im.file_format='PNG';im.save();print(name,round(time.time()-t,1),'s')
sc.render.bake.normal_space='TANGENT';bake('normal','NORMAL',4096,False)
sc.cycles.samples=48;bake('ao','AO',2048,False);sc.cycles.samples=4
nt.links.new(em.outputs[0],out.inputs[0])
nt.links.new(src['Base Color'],em.inputs[0]);bake('albedo','EMIT',4096,True)
nt.links.new(src['Roughness'],em.inputs[0]);bake('rough','EMIT',2048,False)
nt.links.new(src['Metallic'],em.inputs[0]);bake('metal','EMIT',2048,False)
bpy.data.objects.remove(hi);bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=W+'low.blend')

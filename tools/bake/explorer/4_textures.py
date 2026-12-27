# blender -b --factory-startup -P 4_textures.py -- <work folder>
import sys,os;W=os.path.join(sys.argv[-1],'')
import bpy,time,sys
bpy.ops.wm.open_mainfile(filepath=W+'low3.blend')
with bpy.data.libraries.load(W+'high.blend') as (a,b): b.objects=['high']
sc=bpy.context.scene;hi=bpy.data.objects['high'];sc.collection.objects.link(hi);lo=bpy.data.objects['low']
sc.render.engine='CYCLES';sc.cycles.samples=1;B=sc.render.bake;B.use_selected_to_active=True;B.cage_extrusion=.004;B.max_ray_distance=.02;B.margin=64;B.margin_type='EXTEND'
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='METAL';p.get_devices()
for d in p.devices:d.use=True
sc.cycles.device='GPU'
nt=hi.data.materials[0].node_tree;bs=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0];out=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]
src={k:bs.inputs[k].links[0].from_socket for k in ('Base Color','Roughness','Metallic')};em=nt.nodes.new('ShaderNodeEmission')
mat=lo.data.materials[0];n2=mat.node_tree
for n in [n for n in n2.nodes if n.type=='TEX_IMAGE']:n2.nodes.remove(n)
tn=n2.nodes.new('ShaderNodeTexImage')
for x in sc.objects:x.select_set(False)
hi.select_set(True);lo.select_set(True);bpy.context.view_layer.objects.active=lo
def bake(name,typ,size,color):
    t=time.time();im=bpy.data.images.new(name,size,size,alpha=False);im.colorspace_settings.name='sRGB' if color else 'Non-Color';tn.image=im;tn.select=True;n2.nodes.active=tn
    bpy.ops.object.bake(type=typ);im.filepath_raw=W+f'{name}.png';im.file_format='PNG';im.save();print(name,round(time.time()-t,1),'s')
B.normal_space='TANGENT';bake('normal','NORMAL',4096,False)
nt.links.new(em.outputs[0],out.inputs[0])
nt.links.new(src['Base Color'],em.inputs[0]);bake('albedo','EMIT',4096,True)
nt.links.new(src['Roughness'],em.inputs[0]);bake('rough','EMIT',2048,False)
nt.links.new(src['Metallic'],em.inputs[0]);bake('metal','EMIT',2048,False)
B.use_selected_to_active=False;hi.hide_render=True;hi.select_set(False);sc.cycles.samples=64;bake('ao','AO',2048,False)

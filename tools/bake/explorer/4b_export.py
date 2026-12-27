# blender -b --factory-startup -P 4b_export.py -- <work folder> : writes view.glb, which goes to design/explorer/
import sys,os;W=os.path.join(sys.argv[-1],'')
import bpy
bpy.ops.wm.open_mainfile(filepath=W+'low3.blend')
o=bpy.data.objects['low'];m=o.data.materials[0];nt=m.node_tree;b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
for n in [n for n in nt.nodes if n.type=='TEX_IMAGE']:nt.nodes.remove(n)
def tex(p,c):
    t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(p);t.image.colorspace_settings.name='sRGB' if c else 'Non-Color';return t
a=tex(W+'albedo1k.jpg',True);nt.links.new(a.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.8
bpy.ops.object.select_all(action='SELECT')

a.image=bpy.data.images.load(W+'albedo2k.jpg')
n=tex(W+'normal2k.png',False);nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(n.outputs[0],nm.inputs['Color']);nt.links.new(nm.outputs[0],b.inputs['Normal'])
r=tex(W+'orm.png',False);s=nt.nodes.new('ShaderNodeSeparateColor');nt.links.new(r.outputs[0],s.inputs[0]);nt.links.new(s.outputs[1],b.inputs['Roughness']);nt.links.new(s.outputs[2],b.inputs['Metallic'])
bpy.ops.export_scene.gltf(filepath=W+'view.glb',export_format='GLB',export_yup=True)

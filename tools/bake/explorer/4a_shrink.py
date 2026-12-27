# python3 4a_shrink.py <work folder> : smaller copies of the baked maps for the viewer model
import sys,os;W=os.path.join(sys.argv[-1],'')
from PIL import Image
a=Image.open(W+'albedo.png').convert('RGB');a.resize((2048,2048),Image.LANCZOS).save(W+'albedo2k.jpg',quality=94);a.resize((1024,1024),Image.LANCZOS).save(W+'albedo1k.jpg',quality=88)
Image.open(W+'normal.png').convert('RGB').resize((2048,2048),Image.LANCZOS).save(W+'normal2k.png')
Image.merge('RGB',[Image.open(W+f+'.png').convert('L').resize((1024,1024),Image.LANCZOS) for f in('ao','rough','metal')]).save(W+'orm.png')

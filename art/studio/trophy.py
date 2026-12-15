"""Render the empty leaderboard cup with Blender in background mode."""
from pathlib import Path
from math import pi, sin, cos
from mathutils import Vector
import bpy as b
import sys

assert b.app.background
b.ops.wm.read_factory_settings(use_empty=True)
here = Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
from geometry import circle, material, box, scene

gold = material('Sun', (1,.45,.04), .67, .21)
light = material('Honey', (1,.72,.17), .51, .2)
navy = material('Midnight', (.035,.015,.095), .32)
purple = material('Arc', (.45,.15,1), .15,.22,2)
for z,r,h,m in [(.09,.52,.16,navy),(.19,.48,.04,purple),(.25,.45,.1,navy),
                (.32,.36,.05,light),(.38,.26,.09,gold),(.52,.12,.27,gold),
                (.61,.175,.06,light),(.7,.21,.14,gold)]:
    circle(m,(0,0,z),r,h)
profile=[(.01,.7),(.23,.71),(.38,.79),(.53,.97),(.62,1.18),(.67,1.59),(.61,1.59),(.56,1.18),(.47,.99),(.29,.83),(.01,.8)]
verts=[(r*cos(i*pi/48),r*sin(i*pi/48),z) for r,z in profile for i in range(96)]
faces=[(96*j+i,96*j+(i+1)%96,96*(j+1)+(i+1)%96,96*(j+1)+i) for j in range(len(profile)-1) for i in range(96)]
mesh=b.data.meshes.new('Chalice')
mesh.from_pydata(verts,[],faces)
cup=b.data.objects.new('Cup',mesh)
scene.collection.objects.link(cup)
mesh.materials.append(gold)
for f in mesh.polygons: f.use_smooth=True
circle(light,(0,0,1.59),.648,.056,True)
for s in [-1,1]:
    loop=circle(light,(s*.67,0,1.22),.3,.066,True)
    loop.rotation_euler.x=pi/2
circle(navy,(0,-.607,1.21),.254,.052).rotation_euler.x=pi/2
circle(light,(0,-.642,1.21),.244,.021,True).rotation_euler.x=pi/2
for x,z in [(.065,0),(.065,.129),(-.065,0),(-.065,.129)]:
    box('Spark',light,(x*.81,-.664,1.16+z*.81),(.089,.034,.089),.021,angle=0)
scene.render.engine='CYCLES'
scene.cycles.samples=10
scene.cycles.use_denoising=True
scene.render.film_transparent=True
scene.render.resolution_x=scene.render.resolution_y=360
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=93
scene.view_settings.view_transform='Standard'
scene.world=b.data.worlds.new('Fill')
scene.world.color=(.46,.35,.54)
def aim(o):
    o.rotation_euler=(Vector((0,0,.86))-o.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(2,-9,3.46))
cam=scene.camera=b.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=2.2
aim(cam)
for pos,power,col in [((-3,-4,5),430,(1,.91,.72)),((4,-2,2),280,(1,.8,.61)),((1,3,4),800,(.91,.78,1))]:
    b.ops.object.light_add(type='AREA', location=pos)
    lamp=b.context.object
    lamp.data.energy,lamp.data.color,lamp.data.size=power,col,3
    aim(lamp)
scene.render.filepath=str(here.parents[1]/'apps/web/public/characters/trophy.webp')
b.ops.render.render(write_still=True)

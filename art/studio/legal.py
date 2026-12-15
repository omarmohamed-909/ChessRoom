"""Render the privacy shield and fair play clipboard with Blender in background mode."""
from math import pi
from pathlib import Path
import sys
import bpy
from mathutils import Vector

assert bpy.app.background
bpy.ops.wm.read_factory_settings(use_empty=True)
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from geometry import box as cube, circle, material, scene, link

violet = material('Violet enamel', (.26,.09,.76), .42,.22)
silver = material('Lilac chrome', (.64,.5,1), .66,.19)
ink = material('Midnight', (.033,.018,.105), .3,.27)
lime = material('Key lime', (.52,1,.084), .19,.24,.21)
gold = material('Honey', (1,.49,.06), .59,.21)
paper = material('Porcelain', (.8,.77,1), .12,.27)


def box(name, mat, pos, size, radius, parent):
    obj = cube(name,mat,pos,size,0,parent=parent)
    bevel = obj.modifiers.new('Soft corners','BEVEL')
    bevel.width, bevel.segments = min(radius,min(size)*.49), 6
    obj.modifiers.new('Normals','WEIGHTED_NORMAL')
    return obj


def disc(parent, mat, x, y, z, r, depth, ring=False):
    obj = circle(mat,(x,y,z),r,depth,ring,parent)
    obj.rotation_euler.x = pi/2


def shield(root):
    half = [(0,1),(.38,.83),(.91,.71),(.87,.03),(.8,-.28),(.64,-.55),(.36,-.82),(0,-1.04)]
    path = half + [(-x,z) for x,z in half[-2:0:-1]]
    n = len(path)
    for mat, scale, y, depth in [(violet,1,0,.36),(silver,.96,-.18,.14),(ink,.87,-.235,.14)]:
        mesh = bpy.data.meshes.new('Shield')
        verts = [(scale*x,y+d,scale*z) for d in (-depth/2,depth/2) for x,z in path]
        faces = [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        mesh.from_pydata(verts,[],faces+[list(reversed(range(n))),list(range(n,2*n))])
        mesh.materials.append(mat)
        obj = link('Shield',mesh,parent=root)
        bevel = obj.modifiers.new('Rounded edges','BEVEL')
        bevel.width, bevel.segments = .056, 6
        obj.modifiers.new('Normals','WEIGHTED_NORMAL')
    disc(root,silver,0,-.38,.19,.26,.071,True)
    box('Lock',lime,(0,-.42,-.14),(.89,.26,.65),.11,parent=root)
    disc(root,ink,0,-.55,-.1,.096,.04)
    box('Keyhole',ink,(0,-.55,-.21),(.09,.035,.19),.015,parent=root)


def clipboard(root):
    box('Board',violet,(0,0,0),(1.58,.26,1.94),.12,parent=root)
    box('Sheet',paper,(0,-.14,0),(1.36,.1,1.72),.05,parent=root)
    box('Clip',gold,(0,-.19,.86),(.78,.2,.28),.08,parent=root)
    disc(root,gold,0,-.18,1,.14,.052,True)
    for z,w in [(.47,.75),(.2,.75),(-.07,.51),(-.34,.27)]:
        box('Mark',violet,(-.5,-.2,z),(.13,.065,.13),.03,parent=root)
        box('Line',ink,(-.3+w/2,-.2,z),(w,.06,.08),.026,parent=root)
    disc(root,gold,.48,-.27,-.56,.46,.18)
    disc(root,ink,.48,-.36,-.56,.382,.1)
    for x,z,w,angle in [(.355,-.623,.245,.74),(.57,-.565,.41,-.78)]:
        box('Tick',lime,(x,-.43,z),(w,.08,.1),.038,parent=root).rotation_euler.y = angle


scene.render.engine = 'CYCLES'
scene.cycles.samples = 20
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 94
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.35,.32,.53)


def aim(obj):
    obj.rotation_euler = (-obj.location).to_track_quat('-Z','Y').to_euler()


bpy.ops.object.camera_add(location=(3.6,-9,2))
cam = scene.camera = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.6
aim(cam)
for pos,power,col in [((-3,-4,5),380,(1,.91,.86)),((4,-2,2),190,(.6,.62,1)),((1,3,4),780,(.91,.78,1))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp = bpy.context.object
    lamp.data.energy,lamp.data.color,lamp.data.size = power,col,3
    aim(lamp)
for name,build in [('privacy',shield),('terms',clipboard)]:
    root = link(name)
    root.rotation_euler.y = -.15
    build(root)
    scene.render.filepath = str(here.parents[1]/'apps/web/public'/f'{name}.webp')
    bpy.ops.render.render(write_still=True)
    for obj in root.children:
        obj.hide_render = True

"""Blender 5.3: blender -b --factory-startup --python-exit-code 1 -P art/skyfall/build.py"""
import bpy as b
import bmesh
from pathlib import Path
from math import pi, sin, cos
from mathutils import Vector, Matrix
from functools import lru_cache

assert b.app.background
here = Path(__file__).resolve().parent
models = here.parents[1] / 'apps/web/public/models'
b.ops.wm.read_factory_settings(use_empty=True)
b.context.preferences.filepaths.save_version = 0
scene = b.context.scene
scene.name = 'Skyfall | Reactor 07'
import sys
sys.path.insert(0, str(here.parent))
from geometry import material, link, box, circle, brass, dark, steel, rim, ice, blue, mint, purple, amber, void

# One reusable cartridge. Instanced by Three.js, linked copies in the .blend.
tile = link('Cartridge')
box('Undertray',dark,(0,0,-.275),(.91,.91,.36),.078,parent=tile)
box('Light seal',mint,(0,0,-.17),(.933,.933,.036),.015,parent=tile)
box('Rim',steel,(0,0,-.091),(.977,.977,.15),.044,parent=tile)
cap = box('Face',ice,(0,0,-.044),(.932,.932,.088),.035,parent=tile)
for s in [-1,1]:
    box('Index',rim,(s*.352,s*.388,.002),(.122,.027,.008),.002,parent=tile)
    box('Index',rim,(s*.398,s*.342,.002),(.027,.115,.008),.002,parent=tile)

# Deep open shaft with a field of concentric induction coils.
box('Abyss',void,(0,0,-8),(64,64,.2))
for i in range(6):
    r = 2.3+i*1.19
    circle(steel,(0,0,-7+i*.53),r,.26,True)
    circle(purple if i%2 else mint,(0,0,-6.77+i*.53),r,.045,True)
    for j in range(24):
        a = j*pi/12+i*.11
        box('Coil',dark,(r*cos(a),r*sin(a),-6.8+i*.53),(.62,.21,.2),.03,a)
for r in [9.4,10.6,12.8]:
    circle(steel,(0,0,-4),r,.41,True)
    circle(purple,(0,0,-3.59),r,.035,True)
for i in range(52):
    a=i*pi/26
    box('Radial brace',steel,(11*cos(a),11*sin(a),-4.65),(5,.52,.64),.08,a)
    box('Runway',mint if i%4 else amber,(11*cos(a),11*sin(a),-4.31),(.78,.055,.04),.01,a)

for s in [-1,1]:
    for axis in [0,1]:
        rail=link('Gantry')
        rail.rotation_euler.z=axis*pi/2
        l,d = (12.4,4) if axis==0 else (8.4,6)
        def beam(mat,offset,z,w,h):
            box('Rail',mat,(0,s*(d+offset),z),(l,w,h),min(.07,h*.32),parent=rail)
        beam(dark,.34,-.51,.68,1.03)
        beam(steel,.34,-.065,.63,.18)
        beam(mint,.07,.009,.055,.075)
        beam(brass,.605,-.025,.078,.142)
        beam(purple,.689,-.51,.036,.115)
        for j in range(-int(l/2)+1,int(l/2)):
            if not axis and abs(j)<2:
                continue
            box('Clamp',dark,(j,s*(d+.34),.038),(.91,.34,.055),.022,parent=rail)
            for k in range(-2,3):
                box('Grille',brass if j%3==0 else steel,(j+k*.155,s*(d+.34),.074),(.078,.247,.04),.009,.39,parent=rail)
    for t in [-1,1]:
        pod=link('Turbine',None,(s*6.45,t*4.41,0))
        for r,z,h,m in [(.84,-.52,1.27,dark),(.86,-.3,.13,purple),(.82,.06,.26,brass),(.74,.2,.13,steel),(.65,.266,.033,void),(.22,.32,.18,brass)]:
            circle(m,(0,0,z),r,h,parent=pod)
        circle(mint,(0,0,.287),.63,.034,True,pod)
        circle(amber,(0,0,.419),.136,.025,True,pod)
        for j in range(12):
            a=j*pi/6
            box('Blade',steel,(.4*cos(a),.4*sin(a),.315),(.35,.113,.046),.016,a+.47,pod)
            box('Bolt',dark,(.78*cos(a),.78*sin(a),.198),(.053,.063,.035),.009,a,pod)
    for j in range(-1,2):
        x=s*7.13
        box('Fin',steel,(x,j*2.23,-.51),(.9,2.04,.84),.15)
        box('Panel',dark,(x,j*2.23,-.087),(.65,1.79,.099))
        for k in range(7):
            box('Strip',purple if k in [0,6] else steel,(x,j*2.23+(k-3)*.224,-.02),(.49,.105,.063),.02,.24*s)
    box('Marquee',dark,(0,s*4.42,.04),(3.62,.72,.22),.08)
    for sign in [-1,1]:
        box('Signal',amber,(sign*1.56,s*4.42,.159),(.18,.37,.038),.009)
    font = b.data.curves.new('Marquee','FONT')
    font.body = 'S K Y F A L L' if s<0 else 'R E A C T O R   0 7'
    font.size=.308
    font.align_x=font.align_y='CENTER'
    font.extrude=.007
    font.materials.append(mint)
    label=link('Title',font,(0,s*4.42,.155))
    b.context.view_layer.objects.active=label
    label.select_set(True)
    b.ops.object.convert(target='MESH')
    label.select_set(False)

b.ops.export_scene.gltf(filepath=str(models/'skyfall.glb'),export_animations=False)

# Art-directed mid-round still, with linked plates and a short collapse preview.
warning = material('Fuse',(1,.18,.013),.12,.4,.55)
danger = material('Critical',(1,.026,.016),.12,.4,.83)
parts = list(tile.children)
for i in range(96):
    x,y = i%12,i//12
    ob = tile if i==0 else link('Cartridge %02d'%i)
    ob.location=(x-5.5,y-3.5,0)
    for source in parts:
        child=source if i==0 else link(source.name,source.data,source.location,ob)
        if source==cap:
            child.material_slots[0].link='OBJECT'
            child.material_slots[0].material= (danger if i in [37,50,51] else warning if i in [52,62,74,8,82] else blue if (x+y)%2 else ice)
    if i in [0,1,2,12,24,25,36,38,39,60,71,84,85,94,95,83,11,23,34,35,10,70,81,92,93,48,49,47,59,72,7,6,18,19,20]:
        frame=2+i%14
        ob.keyframe_insert('location',frame=frame)
        ob.keyframe_insert('rotation_euler',frame=frame)
        ob.location.z=-11
        ob.rotation_euler.x=1.6
        ob.keyframe_insert('location',frame=frame+15)
        ob.keyframe_insert('rotation_euler',frame=frame+15)
b.ops.import_scene.gltf(filepath=str(models/'bolt.glb'))
bolt=scene.objects['Bolt']
bolt.location=(.5,.5,.02)
bolt.rotation_euler.z=.35
scene.frame_end=42
scene.frame_set(20)
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.use_denoising=True
scene.render.resolution_x,scene.render.resolution_y=1440,900
scene.render.resolution_percentage=100
scene.world=b.data.worlds.new('Midnight')
scene.world.color=(.045,.065,.18)
for pos,color,power,size in [((-5,-5,10),(.58,.82,1),1450,7),((7,3,6),(.52,.22,1),1700,5),((-6,6,4),(.05,.88,1),1100,4),((2,-6,3),(1,.33,.05),530,3)]:
    b.ops.object.light_add(type='AREA',location=pos)
    lamp=b.context.object
    lamp.data.color,lamp.data.energy,lamp.data.size=color,power,size
    lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(3.5,-16,16))
cam=scene.camera=b.context.object
cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type,cam.data.ortho_scale='ORTHO',17.8
tree=scene.compositing_node_group=b.data.node_groups.new('Soft lights','CompositorNodeTree')
tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
src=tree.nodes.new('CompositorNodeRLayers')
glow=tree.nodes.new('CompositorNodeGlare')
glow.inputs['Type'].default_value='Fog Glow'
glow.inputs['Strength'].default_value=.52
out=tree.nodes.new('NodeGroupOutput')
tree.links.new(src.outputs['Image'],glow.inputs['Image'])
tree.links.new(glow.outputs['Image'],out.inputs[0])
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.region_3d.view_perspective='CAMERA'
        view.overlay.show_overlays=False
        view.shading.color_type='MATERIAL'
scene.render.filepath='//skyfall.png'
b.ops.wm.save_as_mainfile(filepath=str(here/'Skyfall.blend'))
b.ops.render.render(write_still=True)

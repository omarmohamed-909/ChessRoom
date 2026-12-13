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

import sys
sys.dont_write_bytecode=True
sys.path.insert(0, str(here.parent))
from geometry import material, link, box, circle, brass, dark, steel, rim, ice, blue, mint, purple, amber, void
from random import Random
rng=Random(71)
kind=sys.argv[-1]
assert kind in ('batteries','doors','zone')
scene.name={'batteries':'Volt Foundry','doors':'Solar Vault','zone':'Moon Garden'}[kind]
jade=material('Jade',(.15,1,.18),.1,.24,2)
gold=material('Solar', (1,.66,.04),.22,.23,2)
copper=material('Copper',(.75,.21,.049),.56)
teal=material('Patina',(.035,.18,.17))
sand=material('Limestone',(.77,.424,.18),.08,.56)
rose=material('Red granite',(.46,.112,.058),.14,.46)
lapis=material('Lapis',(.016,.063,.25))
petal=material('Sakura',(1,.21,.51),0,.52)
blush=material('Blush',(1,.55,.73),0,.5)
wood=material('Cedar',(.24,.054,.04),.1,.5)
moon=material('Moonlight',(.64,.83,1),.09,.26,2)
water=material('Lagoon',(.019,.12,.25),.38,.2)
orchid=material('Orchid',(1,.078,.39),.05,.24,2)


@lru_cache(None)
def pebble(mat):
    bm=bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1)
    mesh=b.data.meshes.new('Gem')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return mesh


def gem(mat,pos,scale):
    ob=link('Crystal',pebble(mat),pos)
    ob.scale=scale
    return ob


def pipe(mat,a,end,r):
    v=Vector(end)-Vector(a)
    obj=circle(mat,Vector(a)+v/2,r,v.length)
    obj.rotation_euler=v.to_track_quat('Z','Y').to_euler()


def border(x,y,w,h,z,mat,t=.055):
    for s in (-1,1):
        box('Edge',mat,(x,y+s*h/2,z),(w+t,t,t),.01)
        box('Edge',mat,(x+s*w/2,y,z),(t,h,t),.01)


def floor_panels(mat1,mat2,w,h):
    for i in range(int(12/w)):
        for j in range(int(8/h)):
            box('Paver',mat1 if (i+j)%2 else mat2,((i+.5)*w-6,(j+.5)*h-4,-.071),(w-.016,h-.016,.142),.017)


box('Foundation',dark,(0,0,-.47),(12.5,8.5,.78),.15)
if kind=='batteries':
    lights=[((-6,2,5),(.04,1,.63),1250,4),((6,-2,5),(1,.33,.06),1100,5),((0,1,9),(.44,.85,1),1050,7)]
    floor_panels(teal,material('Enamel',(.028,.137,.157)),2,1)
    box('Depth',void,(0,0,-3),(40,40,.16))
    for s in (-1,1):
        for j in range(8):
            pipe(copper if j%2 else steel,(-14,s*(5+j*.6),-1.65),(14,s*(5+j*.6),-1.65),.23)
        for j in range(3):
            pipe(brass if j==0 else copper,(s*(6.42+j*.34),-8,-.44),(s*(6.42+j*.34),8,-.44),.153)
        for x in range(-6,7):
            box('Fender',steel,(x,s*4.21,-.17),(.97,.39,.48),.052)
            for j in range(4):
                box('Warning',brass if x%3 else jade,(x-.34+j*.222,s*4.21,.078),(.11,.264,.025),.006,.39)
        for j in [-3.6,0,3.6]:
            x=s*6.82
            for z,r,h,m in [(-.54,.78,.61,dark),(-.15,.69,.24,copper),(.44,.53,1.12,jade),(1.01,.62,.18,brass),(1.14,.54,.12,steel),(1.23,.34,.11,dark)]:
                circle(m,(x,j,z),r,h)
            for k in range(8):
                a=pi*k/4
                box('Rib',dark,(x+.547*cos(a),j+.547*sin(a),.42),(.064,.094,1.1),.016,a)
            circle(jade,(x,j,1.29),.244,.034,True)
            for k in range(4):
                circle(copper,(x,j,.13+k*.214),.552,.039,True)
        for x in (-4,0,4):
            box('Bus',brass,(x,s*2,.004),(.028,3.72,.008),0)
            for j in range(4):
                box('Flux line',mint,(x,s*(.25+j),.012),(.045,.18,.009),0)
    border(0,0,12,8,.013,jade)
    for x,y in [(-3,-.5),(3,-.5),(0,1.5)]:
        circle(dark,(x,y,.003),.535,.018)
        circle(copper,(x,y,.017),.47,.044,True)
        for i in range(8):
            a=i*pi/4
            box('Contact',brass,(x+.37*cos(a),y+.37*sin(a),.026),(.129,.059,.023),.005,a)
    cell=link('PowerCell')
    box('Charge',jade,(0,0,.32),(.335,.282,.48),.059,parent=cell)
    for z in [.095,.55]:
        box('Terminal',dark,(0,0,z),(.388,.308,.11),.038,parent=cell)
    box('Pole',rim,(0,0,.64),(.155,.15,.076),.017,parent=cell)
    for s in [-1,1]:
        ob=box('Flash',dark,(s*.026,-.146,.328+s*.066),(.055,.025,.18),.008,parent=cell)
        ob.rotation_euler.y=.54
    box('Flash',dark,(0,-.146,.328),(.147,.025,.04),.007,parent=cell)

if kind=='doors':
    lights=[((-5,-4,7),(1,.52,.19),1550,5),((4,5,6),(.19,.37,1),1750,4),((0,0,10),(1,.8,.58),800,6)]
    floor_panels(sand,material('Travertine',(.67,.32,.12),.09,.5),1,1)
    box('Desert',rose,(0,0,-1.26),(50,50,.5))
    for i in range(68):
        s=(-1)**i
        gem(sand if i%3 else rose,(rng.uniform(-11,11),s*rng.uniform(6.3,11),-1),(rng.uniform(.4,2.4),1.3,rng.uniform(.4,1.65)))
    for s in (-1,1):
        for j in range(-4,5):
            for k in range(2):
                box('Masonry',sand if (j+k)%2 else rose,(s*(6.43+k*.79),j,-.14-k*.25),(.77,.973,.72),.054)
        for j in [-3.5,-.7,2.3,4.3]:
            x=s*6.69
            for z,r,h,m in [(.22,.53,.32,rose),(.52,.48,.38,sand),(.72,.52,.09,brass),(.9,.42,.25,lapis),(1.06,.55,.14,brass),(1.17,.43,.09,dark)]:
                circle(m,(x,j,z),r,h)
            for k in range(5):
                gem(amber if k else gold,(x+rng.uniform(-.16,.16),j+rng.uniform(-.15,.15),1.38),(.126,.125,rng.uniform(.22,.49)))
        for j in range(-10,11):
            box('Frieze',lapis,(j*.59,s*4.2,-.09),(.57,.43,.36))
            box('Inlay',brass,(j*.59,s*4.2,.1),(.19,.19,.025),.005,pi/4)
    border(0,0,11.82,7.82,.008,brass,.044)
    for x,tint in [(-3,mint),(0,gold),(3,orchid)]:
        box('Threshold',lapis,(x,3.16,.018),(1.47,1.51,.055))
        box('Seal',tint,(x,2.4,.042),(1.4,.075,.06))
        box('Gate',dark,(x,3.58,1.03),(1.48,.38,2.14),.1)
        for s in [-1,1]:
            u=x+s*.825
            box('Pylon',rose,(u,3.52,1),(.31,.72,2.11),.045)
            box('Pillar',sand,(u,3.15,1),(.244,.12,1.71))
            box('Glyph',tint,(x+s*.696,3.33,.984),(.061,.13,1.86))
            for h in [.18,.36,1.73,1.89]:
                box('Band',brass,(u,3.5,h),(.37,.9,.088))
            for h in [.65,1,1.35]:
                box('Gem',lapis,(u,3.068,h),(.123,.056,.123)).rotation_euler.y=.785
        box('Lintel',lapis,(x,3.52,2.1),(2.11,.87,.32),.04)
        box('Cornice',brass,(x,3.52,2.29),(2.23,.93,.104))
        box('Glow',tint,(x,3.285,1.87),(1.42,.143,.079))
        gem(tint,(x,3.052,2.13),(.129,.091,.129))
        for j in range(4):
            for s in [-1,1]:
                box('Path',brass,(x+.62*s,1.72-j*.92,.007),(.04,.69,.014),0)
    for r in (1.43,1.52,1.84):
        circle(brass,(0,-1.56,.01),r,.024,True)
    for j in range(24):
        a=j*pi/12
        box('Dial',lapis,(1.68*cos(a),-1.56+1.68*sin(a),.012),(.19,.085,.016),0,a)

if kind=='zone':
    lights=[((-5,4,7),(.25,.57,1),1820,5),((6,0,5),(1,.19,.54),1410,5),((-2,-5,7),(.59,.89,1),960,5)]
    box('Lake',water,(0,0,-.91),(48,48,.22))
    floor_panels(material('Indigo',(.105,.094,.212)),material('Mulberry',(.149,.137,.273)),1.5,.5)
    border(0,0,12.1,8.1,-.018,moon,.075)
    for s in (-1,1):
        for j in range(17):
            x=(j-8)*.8
            box('Deck',wood,(x,s*4.37,-.23),(.774,.55,.36))
            if j%4==0:
                for z,w,h,m in [(.1,.38,.46,dark),(.42,.29,.29,orchid),(.61,.46,.103,wood),(.71,.26,.11,brass)]:
                    box('Lantern',m,(x,s*4.37,z),(w,w,h))
        for y in [-3.5,.3,3.61]:
            x=s*7.1
            gem(steel,(x,y,-.56),(1.21,1.25,.72))
            pipe(wood,(x,y,0),(x+s*.38,y,1.7),.155)
            for a in range(5):
                dx=.66*cos(a*2*pi/5)
                dy=.68*sin(a*2*pi/5)
                pipe(wood,(x+s*.19,y,.77),(x+dx,y+dy,1.51),.078)
                for k in range(3):
                    gem(blush if k==2 else petal,(x+dx+rng.uniform(-.25,.25),y+dy+rng.uniform(-.22,.22),1.52+.21*k),(.61,.55,.427))
            for r in [1.27,1.53]:
                circle(ice,(x,y,-.79),r,.014,True)
        for j in range(30):
            x,y=rng.uniform(-11,11),s*rng.uniform(4.89,9)
            circle(teal,(x,y,-.77),.243,.023)
            if j%3==0:
                for k in range(6):
                    a=k*pi/3
                    gem(orchid,(x+.087*cos(a),y+.087*sin(a),-.71),(.076,.076,.081))
    for r in (1.32,1.38,2.75):
        circle(rim,(0,0,.002),r,.012,True)
    for i in range(12):
        a=pi*i/6
        ob=gem(blue,(.71*cos(a),.71*sin(a),.001),(.55,.117,.012))
        ob.rotation_euler.z=a
    for i in range(46):
        gem(blush,(rng.uniform(-5.85,5.85),rng.uniform(-3.86,3.86),.013),(.063,.029,.012)).rotation_euler.z=rng.random()*pi

b.ops.export_scene.gltf(filepath=str(models/(kind+'.glb')),export_animations=False)
# Preview frame only. Live positions and symbols come from the room.
if kind=='batteries':
    parts=list(cell.children)
    for i,(x,y) in enumerate([(-4.8,2),(3.8,2.7),(-2,2.8),(1.45,2),(-4,-1.7),(.8,-1.45),(4.6,-1.6),(-1.8,.1),(2.2,.43),(4,.65)]):
        item=cell if not i else link('Pickup')
        item.location=(x,y,.085)
        item.rotation_euler.x=-.36
        if i:
            for ob in parts:
                c=link('Part',ob.data,ob.location,item)
                c.rotation_euler=ob.rotation_euler
                if i in [3,7,8] and ob.name=='Charge':
                    c.material_slots[0].link='OBJECT'
                    c.material_slots[0].material=gold
    border(-3,-3.25,3,1.46,.05,jade)
elif kind=='doors':
    for x,m,n in [(-3,mint,3),(0,gold,4),(3,orchid,16)]:
        for j in range(n):
            a=j*2*pi/n
            pipe(m,(x+.41*sin(a),3.25,1+.41*cos(a)),(x+.41*sin(a+2*pi/n),3.25,1+.41*cos(a+2*pi/n)),.052)
else:
    border(.6,0,6.6,4,.05,mint,.078)
b.ops.import_scene.gltf(filepath=str(models/'bolt.glb'))
scene.objects['Bolt'].location=(-.45,-.65,.036)
scene.objects['Bolt'].scale=(.9,)*3
scene.objects['Bolt'].rotation_euler.z=.26
scene.frame_set(4)
scene.frame_end=16
scene.render.engine='CYCLES'
scene.cycles.samples=9
scene.cycles.use_denoising=True
scene.render.resolution_x,scene.render.resolution_y=1440,900
scene.render.resolution_percentage=100
scene.world=b.data.worlds.new('Midnight')
scene.world.color=(.045,.065,.18)
for pos,color,power,size in lights:
    b.ops.object.light_add(type='AREA',location=pos)
    lamp=b.context.object
    lamp.data.color,lamp.data.energy,lamp.data.size=color,power,size
    lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(2.2,-16,18))
cam=scene.camera=b.context.object
cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type,cam.data.ortho_scale='ORTHO',18.1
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
scene.render.filepath='//'+kind+'.png'
b.ops.wm.save_as_mainfile(filepath=str(here/(kind+'.blend')))
b.ops.render.render(write_still=True)

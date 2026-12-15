"""blender -b --factory-startup --python-exit-code 1 -P art/studio/build.py -- home"""
from pathlib import Path
import sys
from math import pi, sin, cos
from mathutils import Vector
import bpy as b
import bmesh
from random import Random
from functools import lru_cache

assert b.app.background
here=Path(__file__).resolve().parent
models=here.parents[1]/'apps/web/public/models'
sys.dont_write_bytecode=True
sys.path.insert(0,str(here.parent))
b.ops.wm.read_factory_settings(use_empty=True)
b.context.preferences.filepaths.save_version=0
from geometry import box, circle, material, link, steel, dark, brass, mint, purple, amber, void, rim
scene=b.context.scene
kind=sys.argv[-1]
assert kind in ['home','lobby','wardrobe','podium','looks']
scene.name=kind.title()
scene.frame_start,scene.frame_end=0,120
scene.render.fps=30
rng=Random(76)
lime=material('Lime',(.48,1,.044),.1,.32,1.2)
pink=material('Berry',(1,.052,.26),.13,.3,.4)
leaf=material('Leaf',(.07,.52,.02),.15)
indigo=material('Indigo',(.106,.04,.31))
salmon=material('Apricot',(1,.215,.047))
pearl=material('Pearl',(.9,.87,1),.12)
gold=material('Gold',(1,.59,.045),.69,.21)
lavender=material('Lilac',(.47,.23,1),.26)
teal=material('Teal',(.016,.44,.51))
night=material('Velvet',(.019,.009,.064),.06)
white=material('Starlight',(.76,.9,1),.1,.36,2)
@lru_cache(None)
def ball(mat):
    bm=bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1)
    mesh=b.data.meshes.new('Orb')
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons: poly.use_smooth=True
    mesh.materials.append(mat)
    return mesh

def orb(mat,pos,scale,parent=None):
    ob=link('Orb',ball(mat),pos,parent)
    ob.scale=scale
    return ob

def spike(mat,pos,r,h,parent):
    bm=bmesh.new()
    bmesh.ops.create_cone(bm,cap_ends=True,segments=8,radius1=r,radius2=.012,depth=h)
    mesh=b.data.meshes.new('Spire')
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return link('Spire',mesh,pos,parent)

# Free characters have their own floor-relative rig. Only rewards attach to Bolt's helmet.
if kind=='looks':
    paint=material('Player tint',(.48,.9,.095),.08,.29)
    def dot(parent,x,y,z,r=.058):
        orb(void,(x,y,z),(r,r*.58,r*1.34),parent).name='Pupil'
        orb(white,(x-.012,y-r*.52,z+.032),(.016,)*3,parent).name='Glint'
    def foot(parent,s,x,y,z,w=.155):
        ob=orb(paint,(s*x,y,z),(w,.21,z),parent)
        ob.name='StepL' if s<0 else 'StepR'

    # A ribbed cactus in a glazed clay pot, with asymmetric branches.
    root=link('sprout')
    circle(salmon,(0,0,.26),.334,.38,parent=root)
    circle(brass,(0,0,.092),.348,.09,parent=root)
    circle(teal,(0,0,.439),.402,.129,parent=root)
    circle(gold,(0,0,.46),.408,.027,parent=root)
    for j in range(8):
        a=j*pi/4
        orb(paint,(.14*cos(a),.14*sin(a),.88),(.225,.215,.547),root)
    for s in [-1,1]:
        z=.85+s*.089
        orb(paint,(s*.384,0,z-.128),(.233,.125,.117),root)
        orb(paint,(s*.542,0,z),(.107,.11,.238),root)
        dot(root,s*.133,-.332,1.02)
        orb(pink,(s*.207,-.291,.928),(.053,.021,.029),root)
        for i in range(3):
            spike(pearl,(s*.322,0,.85+i*.156),.034,.121,root).rotation_euler.y=s*1.1
    orb(void,(0,-.373,.929),(.046,.022,.049),root)
    flower=link('Bloom',None,(-.095,0,1.411),root)
    for i in range(6):
        a=i*pi/3
        orb(pink,(.104*cos(a),0,.104*sin(a)),(.082,.075,.082),flower)
    orb(amber,(0,-.068,0),(.077,)*3,flower)

    # King cub, with four paws, round ears and a swinging tufted tail.
    root=link('crown')
    orb(paint,(0,.149,.47),(.431,.505,.368),root)
    tail=link('Tail',None,(.263,.407,.375),root)
    orb(gold,(.204,0,.176),(.066,.065,.293),tail).rotation_euler.y=.77
    orb(salmon,(.404,0,.392),(.12,.105,.159),tail)
    for j in range(12):
        a=j*pi/6
        orb(brass if j%2 else salmon,(.436*cos(a),-.08,.928+.409*sin(a)),(.185,.226,.183),root)
    orb(paint,(0,-.217,.94),(.484,.39,.444),root)
    for s in [-1,1]:
        foot(root,s,.244,-.25,.149)
        foot(root,-s,.281,.348,.143)
        orb(paint,(s*.345,-.194,1.262),(.157,.123,.153),root)
        orb(pink,(s*.345,-.294,1.262),(.086,.044,.087),root)
        dot(root,s*.19,-.579,.991,.067)
        orb(pearl,(s*.094,-.574,.836),(.133,.086,.109),root)
    orb(night,(0,-.663,.896),(.082,.037,.051),root)
    for j in range(3):
        spike(gold,((j-1)*.114,-.229,1.431),.083,.181 if j!=1 else .27,root)
    circle(gold,(0,-.229,1.367),.19,.092,parent=root)

    # A drifting one-eyed deep sea DJ.
    root=link('headphones')
    orb(paint,(0,0,1.003),(.573,.464,.458),root)
    circle(indigo,(0,0,.852),.515,.153,parent=root)
    circle(mint,(0,0,.816),.511,.026,True,root)
    for j in range(8):
        a=j*pi/4
        cord=link('Tendril',None,(.351*cos(a),.291*sin(a),.807),root)
        h=.22+.065*(j%2)
        orb(paint,(0,0,-h),(.074,.074,h+.02),cord)
        orb(lavender,(0,0,-2*h),(.1,.1,.119),cord)
        orb(mint,(0,0,-2*h-.075),(.057,)*3,cord)
    orb(pearl,(0,-.414,1.087),(.228,.091,.229),root)
    orb(teal,(0,-.49,1.087),(.152,.045,.154),root)
    dot(root,0,-.526,1.093,.091)
    for s in [-1,1]:
        for x,m,r in [(.55,night,.207),(.624,lavender,.169),(.681,mint,.109)]:
            circle(m,(s*x,0,1.026),r,.083,parent=root).rotation_euler.y=pi/2
        for i in range(3):
            orb(pearl,(s*(.253+.062*i),-.318,1.27-.044*i),(.029,)*3,root)

    # Tiny vampire with hinged, scalloped wings.
    root=link('ninja')
    orb(night,(0,0,.737),(.329,.288,.445),root)
    orb(paint,(0,-.225,.662),(.217,.115,.255),root)
    orb(paint,(0,0,1.029),(.437,.359,.353),root)
    for s in [-1,1]:
        wing=link('WingL' if s<0 else 'WingR',None,(s*.264,.057,.917),root)
        for i in range(3):
            spike(indigo,(s*(.126+.143*i),0,-.055+.065*i),.171,.519-.055*i,wing).rotation_euler.y=pi+s*.39
        orb(paint,(s*.292,0,.12),(.376,.09,.073),wing).rotation_euler.y=-s*.39
        spike(night,(s*.305,0,1.363),.187,.451,root).rotation_euler.y=s*.34
        spike(pink,(s*.305,-.089,1.373),.099,.274,root).rotation_euler.y=s*.34
        dot(root,s*.165,-.336,1.056,.073)
        spike(pearl,(s*.079,-.34,.908),.038,.129,root).rotation_euler.y=pi
        orb(night,(s*.126,0,.336),(.107,.14,.122),root)
    orb(pink,(0,-.361,.969),(.048,.035,.032),root)

    # Pear-shaped sprint bunny, floppy ears and oversized slippers.
    root=link('bunny')
    orb(paint,(0,0,.589),(.444,.365,.465),root)
    orb(pearl,(0,-.291,.525),(.269,.104,.308),root)
    orb(paint,(0,-.032,.979),(.395,.328,.359),root)
    orb(pearl,(0,.355,.393),(.188,)*3,root)
    for s in [-1,1]:
        ear=link('FlopL' if s<0 else 'FlopR',None,(s*.172,0,1.192),root)
        orb(paint,(0,0,.246),(.116,.092,.315),ear)
        orb(pink,(0,-.079,.259),(.063,.029,.218),ear)
        foot(root,s,.248,-.133,.138,.19)
        orb(pearl,(s*.405,-.134,.629),(.103,.101,.202),root).rotation_euler.y=-s*.42
        dot(root,s*.145,-.339,1.015)
        orb(pearl,(s*.066,-.349,.903),(.093,.051,.068),root)
    orb(pink,(0,-.399,.946),(.047,.028,.034),root)
    circle(pink,(0,0,.783),.407,.079,parent=root)
    looks=['sprout','crown','headphones','ninja','bunny','champion','eclipse']
    for name in ['champion','eclipse']:
        root=link(name)
        if name in ['crown','champion']:
            for z,r,h,m in [(.41,.299,.148,gold),(.36,.32,.055,brass),(.456,.314,.03,amber)]:
                circle(m,(0,0,z),r,h,parent=root)
            for j in range(8):
                a=j*pi/4
                pos=(.244*cos(a),.244*sin(a),.525)
                spike(gold,pos,.112,.278,root)
                orb(pink if name=='crown' else mint,(*pos[:2],.67),(.035,)*3,root)
            if name=='champion':
                for s in [-1,1]:
                    for j in range(3):
                        orb(gold,(s*(.47+.069*j),-.12,.14+.09*j),(.064,.059,.169),root).rotation_euler.y=s*.74
        if name=='eclipse':
            circle(purple,(0,0,.61),.382,.044,True,root).rotation_euler.x=.32
            orb(night,(0,0,.586),(.174,)*3,root)
            for s in [-1,1]:
                spike(pink,(s*.36,.02,.4),.109,.32,root).rotation_euler.y=s*.46
    b.ops.export_scene.gltf(filepath=str(models/'looks.glb'),export_animations=False)
    for i,name in enumerate(looks):
        scene.objects[name].location.x=(i-(len(looks)-1)/2)*1.72
    b.ops.wm.save_as_mainfile(filepath=str(here/'looks.blend'))
    sys.exit(0)

def spin(ob,amount):
    ob.rotation_euler.z=0
    ob.keyframe_insert('rotation_euler',frame=0)
    ob.rotation_euler.z=amount
    ob.keyframe_insert('rotation_euler',frame=120)
    for curve in ob.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for k in curve.keyframe_points:k.interpolation='LINEAR'

def pad(root,r,accent):
    for z,k,h,mat in [(-.238,.91,.17,dark),(-.175,1,.055,accent),(-.095,1,.125,steel),(-.046,.895,.078,indigo if kind=='home' else dark)]:
        circle(mat,(0,0,z),r*k,h,parent=root)
    circle(accent,(0,0,-.004),r*.82,.017,True,root)
    for i in range(16):
        a=i*pi/8
        box('Tooth',brass if i%4==0 else rim,(r*.946*cos(a),r*.946*sin(a),-.022),(.047,.077,.02),.006,a,root)

def halo(parent,x,y,z,r,mat,width=.035):
    ob=circle(mat,(x,y,z),r,width,True,parent)
    ob.rotation_euler.x=pi/2
    return ob

if kind=='home':
    for i,(x,y,z,r) in enumerate([(0,-.38,.08,1.22),(-1.61,.46,.29,.748),(1.61,.46,.29,.748)]):
        island=link('Deck'+str(i),None,(x,y,z))
        pad(island,r,[lime,purple,amber][i])
    for j in range(2):
        halo(None,0,1.85,1.04,1.84+j*.14,[purple,lavender][j],.018+j*.009)
    planet=link('Orbit',None,(-1.61,1.38,1.93))
    orb(salmon,(0,0,0),(.329,)*3,planet)
    for r in [.463,.55]:
        circle(gold,(0,0,0),r,.027,True,planet).rotation_euler.y=-.42
    spin(planet,2*pi)
    for i in range(19):
        a=2*pi*i/19
        size=[.137,.088,.22][i%3]
        ob=box('Shard',[lavender,teal,brass][i%3],(2.56*cos(a),1.1,1.22+1.59*sin(a)),(size,)*3,.026,a)
        ob.rotation_euler.x=a
    width,target=5.55,1.04
elif kind=='wardrobe':
    pad(link('Turntable'),1.05,mint)
    halo(None,0,.94,.91,1.17,purple)
    halo(None,0,.94,.91,1.255,steel,.069)
    carousel=link('Caliper')
    for i in range(48):
        a=i*pi/24
        box('Register',mint if i%4==0 else steel,(1.17*cos(a),1.17*sin(a),-.102),(.127,.031,.033),.008,a,carousel)
    spin(carousel,pi/2)
    for s in [-1,1]:
        for i in range(7):
            box('Vent',steel,(s*1.71,.9,.24+.187*i),(.33,.2,.103),.021)
            box('Light',purple if i%2 else mint,(s*1.71,.79,.24+.187*i),(.21,.03,.039),.009)
    width,target=4.35,.98
elif kind=='lobby':
    box('Runway',dark,(0,.35,-.24),(11.12,3.8,.34),.16)
    for s in [-1,1]:
        box('Seam',mint,(0,s*1.79+.35,-.08),(10.97,.06,.06))
        for k in range(3):
            box('Strut',steel,(s*(5.4+.19*k),1.48,1.13),(.14,.39,4.28),.045).rotation_euler.y=.25*s
        box('Beacon',mint,(s*5.36,1.26,1.14),(.045,.05,4.17),.016).rotation_euler.y=.25*s
    for j in range(36):
        x=j*.3-5.25
        h=rng.uniform(.2,1.88)
        box('Tower',indigo if j%3 else steel,(x,3.6,h/2-.1),(.288,.49,h))
        for k in range(3):
            box('Window',mint if k%2 else purple,(x,3.34,h-.24-k*.15),(.135,.037,.048),.008)
    for i in range(6):
        pad(link('Seat'+str(i),None,((i-2.5)*1.67,0,.13)),.757,mint)
    width,target=11.35,1.05
else:
    box('Plinth',night,(0,.1,-.32),(11.5,4,.53),.15)
    for i in range(2):
        halo(None,0,1.3,1.09,2.04+.18*i,[amber,gold][i],.023)
    for s in [-1,1]:
        for i in range(13):
            x=s*(2.56+.268*i)
            h=1.02+.128*i+.24*cos(i)
            box('Organ',night,(x,1.94,h/2),(.213,.45,h),.04)
            box('Flute',brass,(x,1.7,h/2),(.042,.052,h-.12))
            box('Light',amber,(x,1.7,h-.07),(.122,.094,.084))
    pillar=link('Podium')
    box('Column',indigo,(0,0,.5),(1.56,1.45,1),.09,parent=pillar)
    for h in [.135,.868,.99]:
        box('Gold band',gold if h!=.868 else amber,(0,0,h),(1.58,1.465,.052),.018,parent=pillar)
    width,target=11.5,1.84

for i in range(96):
    size=rng.choice([.012,.019,.032])
    orb([mint,white,amber,purple][i%4],(rng.uniform(-width*.56,width*.56),rng.uniform(2.5,3.2),rng.uniform(-1,4)),(size,)*3)
scene.frame_set(1)
b.ops.export_scene.gltf(filepath=str(models/(kind+'.glb')),export_animation_mode='SCENE',export_frame_range=True)
# Preview cast. The browser receives the player list from the room.
cast={'home':[(0,-.38,.08,1.21),(-1.61,.46,.29,.82),(1.61,.46,.29,.82)],'lobby':[((i-2.5)*1.67,0,.13,1) for i in range(6)],'wardrobe':[(0,0,0,1)],'podium':[(0,0,1.48,1.08),(-1.7,0,1,.97),(1.7,0,.71,.97)]}[kind]
colors=[(.48,1,.04),(.43,.29,1),(1,.19,.042),(.1,.7,1),(1,.55,.04),(1,.21,.5)]
for index,(x,y,z,scale) in enumerate(cast):
    if kind=='podium':
        post=link('Stand')
        for src in list(pillar.children):
            obj=src if not index else link('Detail',src.data,src.location)
            obj.parent=post
        if index==0: pillar=post
        post.location.x=x
        post.scale.z=z
    before=set(scene.objects)
    b.ops.import_scene.gltf(filepath=str(models/'bolt.glb'))
    objects=set(scene.objects)-before
    robot=next(o for o in objects if o.name.startswith('Bolt') and o.parent is None)
    robot.scale=(scale,)*3
    robot.location=(x,y,z+.018)
    robot.rotation_euler.z=-x*.077
    for ob in objects:
        if ob.type=='MESH' and ob.active_material.name.startswith(('Mandarin','Mango')):
            ob.active_material=material('Suit',colors[index])
    for f,hop in [(1,0),(36,.28),(49,0),(120,0)]:
        robot.location.z=z+.018+hop
        robot.keyframe_insert('location',frame=f)
    costume=['sprout','headphones','crown','ninja','champion','eclipse'][index]
    if kind=='wardrobe': costume='headphones'
    helmet=next(o for o in objects if o.name.startswith('Helmet') and o.type=='EMPTY')
    for ob in objects:
        if ob.name.startswith(('Fin','Tip')): ob.hide_render=ob.hide_viewport=True
    before=set(scene.objects)
    b.ops.import_scene.gltf(filepath=str(models/'looks.glb'))
    parts=set(scene.objects)-before
    accessory=next(o for o in parts if o.name.split('.')[0]==costume)
    keep=set(accessory.children_recursive)|{accessory}
    for ob in parts-keep:
        b.data.objects.remove(ob,do_unlink=True)
    if costume in ['champion','eclipse']:
        accessory.parent=helmet
    else:
        for ob in objects:
            if ob.type=='MESH': ob.hide_render=ob.hide_viewport=True
        for ob in accessory.children_recursive:
            if ob.type=='MESH' and ob.active_material.name.startswith('Player tint'):
                ob.active_material=material('Body',colors[index])
        accessory.parent=robot
scene.frame_set(2)
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.use_denoising=True
scene.render.resolution_x=1120
scene.render.resolution_y={'home':812,'lobby':388,'wardrobe':768,'podium':505}[kind]
scene.render.resolution_percentage=100
scene.world=b.data.worlds.new('Twilight')
scene.world.color=(.027,.012,.072)
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.027,.012,.072,1)
for pos,color,power,size in [((-3,-4,6),(.94,.92,1),680,5),((3,2,4),(.29,.45,1),1080,4),((3,-4,3),(1,.53,.17),415,4)]:
    b.ops.object.light_add(type='AREA',location=pos)
    lamp=b.context.object
    lamp.data.color,lamp.data.energy,lamp.data.size=color,power,size
    lamp.rotation_euler=(Vector((0,0,target))-lamp.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(0,-12,target+3.8))
cam=scene.camera=b.context.object
cam.rotation_euler=(Vector((0,0,target))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type,cam.data.ortho_scale='ORTHO',width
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

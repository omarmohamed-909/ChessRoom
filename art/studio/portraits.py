"""Render the wardrobe thumbnails after exporting bolt.glb and looks.glb."""
from pathlib import Path
from mathutils import Vector
import bpy as b

assert b.app.background
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
public = Path(__file__).resolve().parents[2] / 'apps/web/public'
output = public / 'characters'
output.mkdir(exist_ok=True)
for file in ['bolt', 'looks']:
    b.ops.import_scene.gltf(filepath=str(public / 'models' / (file+'.glb')))
roots = [o for o in scene.objects if not o.parent]
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 240
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 90
scene.view_settings.view_transform = 'Standard'
scene.world = b.data.worlds.new('Fill')
scene.world.color = (.4,.36,.55)
def aim(o):
    o.rotation_euler = (Vector((0,0,.85))-o.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(1.2,-8,2.6))
cam = scene.camera = b.context.object
cam.data.type = 'ORTHO'
aim(cam)
for pos, power, color in [((-3,-4,6),500,(1,.95,.87)), ((3,-3,2),190,(.78,.82,1)), ((1,3,4),620,(.72,.65,1))]:
    b.ops.object.light_add(type='AREA', location=pos)
    lamp=b.context.object
    lamp.data.energy, lamp.data.color, lamp.data.size = power,color,4
    aim(lamp)
for skin, tint in [('classic',(.18,.71,1)),('sprout',(.54,1,.13)),('crown',(1,.53,.07)),
                   ('headphones',(.41,.24,1)),('ninja',(1,.30,.17)),('bunny',(1,.28,.62))]:
    root=next(o for o in roots if o.name == ('Bolt' if skin=='classic' else skin))
    for obj in roots:
        for part in obj.children_recursive:
            part.hide_render = obj != root
            if obj != root or part.type!='MESH': continue
            mat=part.active_material
            if mat.name.startswith(('Player tint','Mandarin enamel','Mango trim')):
                mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*tint,1)
            if part.parent.name.startswith('Flop'):
                part.parent.rotation_euler.y = .32 if 'R' in part.parent.name else -.32
    cam.data.ortho_scale=2.04 if skin in ('ninja','bunny') else 1.84
    scene.render.filepath=str(output/(skin+'.webp'))
    b.ops.render.render(write_still=True)

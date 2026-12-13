"""blender -b --factory-startup --python-exit-code 1 -P art/bolt/build.py"""
import bpy as b
from math import sin, pi
from mathutils import Matrix, Vector
from pathlib import Path

assert b.app.background, 'Run in a fresh background session'
here = Path(__file__).resolve().parent
models = here.parents[1] / 'apps/web/public/models'
models.mkdir(parents=True, exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.name = 'Sprint'
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 17
b.context.preferences.filepaths.save_version = 0


def paint(name, color, rough=.32, metal=.08, glow=0):
    m = b.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF').inputs
    m.diffuse_color = (*color, 1)
    p['Base Color'].default_value = m.diffuse_color
    p['Roughness'].default_value = rough
    p['Metallic'].default_value = metal
    if glow:
        p['Emission Color'].default_value = m.diffuse_color
        p['Emission Strength'].default_value = glow
    return m


shell = paint('Mandarin enamel', (1, .175, .014))
gold = paint('Mango trim', (1, .55, .016))
white = paint('Porcelain', (.95, .93, .81))
navy = paint('Soft rubber', (.022, .017, .06), .48)
glass = paint('Midnight glass', (.003, .009, .03), .21, .32)
light = paint('Ice diode', (.045, .91, 1), glow=2)
pink = paint('Coral diode', (1, .08, .12), glow=.7)


def joint(name, parent=None, xyz=(0, 0, 0)):
    ob = b.data.objects.new(name, None)
    scene.collection.objects.link(ob)
    ob.empty_display_size = .06
    ob.parent, ob.location = parent, xyz
    return ob


def panel(parent, name, mat, loc, dims, radius=.035, tilt=0):
    b.ops.mesh.primitive_cube_add(size=1)
    ob = b.context.object
    ob.name = name
    ob.data.transform(Matrix.Diagonal((*dims, 1)))
    ob.parent, ob.location = parent, loc
    ob.rotation_euler.y = tilt
    ob.data.materials.append(mat)
    bevel = ob.modifiers.new('Soft edge', 'BEVEL')
    bevel.width, bevel.segments = min(radius, min(dims)*.49), 6 if radius > .1 else 3
    bevel.harden_normals = True
    for face in ob.data.polygons:
        face.use_smooth = True
    ob.modifiers.new('Surface normals', 'WEIGHTED_NORMAL')
    return ob


root = joint('Bolt')
chest = joint('Suit', root)
panel(chest, 'Core', navy, (0, 0, .455), (.52, .39, .44), .15)
panel(chest, 'Jacket', white, (0, 0, .535), (.59, .465, .345), .13)
panel(chest, 'Chest plate', navy, (0, -.23, .53), (.255, .058, .135))
for x in [-.068, 0, .068]:
    panel(chest, 'Charge', light, (x, -.263, .53), (.038, .015, .068), tilt=.23)
panel(chest, 'Power pack', shell, (0, .235, .501), (.43, .24, .37), .08)
panel(chest, 'Pack stripe', gold, (0, .353, .52), (.3, .04, .08))
head = joint('Helmet', chest, (0, 0, 1.017))
head.rotation_euler.x = -.18
panel(head, 'Helmet shell', shell, (0, 0, 0), (1, .77, .724), .263)
panel(head, 'Visor surround', gold, (0, -.182, -.006), (.957, .51, .62), .227)
panel(head, 'Visor', glass, (0, -.226, -.008), (.916, .48, .57), .214)
panel(head, 'Crown stripe', white, (0, .015, .35), (.15, .34, .035))
for i in range(3):
    panel(head, 'Rear vent', navy, (0, .382, .065-i*.064), (.32, .026, .032))
for side, label in [(-1, 'L'), (1, 'R')]:
    def piece(parent, name, mat, x, y, z, w, d, h, r=.04, tilt=0):
        return panel(parent, name+'.'+label, mat, (side*x, y, z), (w,d,h), r, side*tilt)
    piece(head, 'Eye', light, .155, -.468, .008, .092, .051, .186, .045)
    piece(head, 'Cheek', pink, .256, -.449, -.092, .079, .034, .036)
    piece(head, 'Smile', light, .025, -.468, -.086, .063, .022, .02, tilt=-.35)
    piece(head, 'Ear cushion', navy, .49, .01, -.034, .136, .34, .34, .066)
    piece(head, 'Receiver', white, .543, .01, -.034, .101, .258, .254)
    piece(head, 'Signal', light, .595, .01, -.034, .02, .14, .066)
    ear = joint('Antenna'+label, head, (side*.266, .045, .29))
    ear.rotation_euler.y = side*.32
    piece(ear, 'Fin', shell, 0, 0, .167, .145, .16, .386, .07)
    piece(ear, 'Fin inset', gold, 0, -.077, .167, .073, .024, .19)
    piece(ear, 'Tip', white, 0, 0, .339, .149, .162, .126, .06)
    arm = joint('Shoulder'+label, chest, (side*.369, 0, .585))
    piece(arm, 'Sleeve', shell, .016, 0, -.069, .194, .231, .24, .085)
    piece(arm, 'Cuff', white, .035, 0, -.16, .196, .24, .071)
    piece(arm, 'Glove', navy, .046, -.031, -.254, .219, .241, .198, .09)
    piece(arm, 'Thumb', navy, .002, -.133, -.234, .106, .104, .12)
    leg = joint('Hip'+label, chest, (side*.158, 0, .294))
    piece(leg, 'Joint', navy, 0, 0, -.085, .159, .16, .235)
    piece(leg, 'Boot', shell, 0, -.041, -.169, .259, .347, .194, .087)
    piece(leg, 'Sole', white, 0, -.044, -.258, .27, .36, .072)
    for frame in range(1, 18, 2):
        phase = (frame-1)*pi/8
        swing = side*sin(phase)
        leg.rotation_euler.x = swing*.79
        arm.rotation_euler.x = -swing*.92
        ear.rotation_euler.x = .12*sin(2*phase-.4)
        chest.location.z = .068*abs(sin(phase))
        for ob in [leg, arm, ear]:
            ob.keyframe_insert('rotation_euler', frame=frame)
        chest.keyframe_insert('location', frame=frame)

scene.frame_set(1)
b.ops.export_scene.gltf(filepath=str(models/'bolt.glb'), export_apply=True,
                        export_animation_mode='SCENE', export_frame_range=True)

# Studio stays in the editable project only.
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.world = b.data.worlds.new('Indigo')
scene.world.color = (.24,.25,.44)
b.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.003))
b.context.object.data.materials.append(paint('Stage', (.088,.052,.24), .65))
target = Vector((0,0,.87))
for pos, power, color in [((-3,-4,5),480,(1,.86,.72)), ((2,2,3),540,(.41,.7,1)), ((3,-2,2),125,(1,.58,.36))]:
    b.ops.object.light_add(type='AREA', location=pos)
    ob = b.context.object
    ob.data.energy, ob.data.color, ob.data.size = power, color, 3
    ob.rotation_euler = (target-ob.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(2.1,-5.6,2.24))
cam = scene.camera = b.context.object
cam.rotation_euler = (target-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type, cam.data.ortho_scale = 'ORTHO', 2.28
for area in b.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_perspective = 'CAMERA'
        view.overlay.show_overlays = False
        view.shading.color_type = 'MATERIAL'
b.ops.object.select_all(action='DESELECT')
scene.render.filepath = '//bolt.png'
b.ops.wm.save_as_mainfile(filepath=str(here/'Bolt.blend'))
b.ops.render.render(write_still=True)

import bpy as b
import bmesh
from pathlib import Path
from math import pi, sin, cos
from mathutils import Vector, Matrix
from functools import lru_cache
scene = b.context.scene

def material(name, rgb, metal=.35, gloss=.32, glow=0):
    m = b.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    p = m.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value = m.diffuse_color
    p['Metallic'].default_value = metal
    p['Roughness'].default_value = gloss
    if glow:
        p['Emission Color'].default_value = m.diffuse_color
        p['Emission Strength'].default_value = glow
    return m


steel = material('Titanium', (.085,.125,.23), .68)
dark = material('Carbon', (.012,.019,.052), .48)
void = material('Well', (.004,.006,.025), .1)
brass = material('Brass', (.96,.38,.045), .62, .26)
mint = material('Ion', (.015,.82,1), .1,.24, 3)
purple = material('Flux', (.34,.055,1), .1,.25, 3)
amber = material('Pilot', (1,.32,.015), .12,.32, 3)
ice = material('Ceramic', (.236,.47,.63), .29,.32)
blue = material('Blue', (.153,.32,.53), .34,.35)
rim = material('Alloy', (.49,.69,.81), .62)


def link(name, mesh=None, loc=(0,0,0), parent=None):
    ob = b.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    ob.location, ob.parent = loc, parent
    return ob


@lru_cache(None)
def geo(shape, size, bevel, mat):
    bm = bmesh.new()
    if shape == 'Box':
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size,1)))
    elif shape == 'Drum':
        r,h = size
        bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=r, radius2=r, depth=h)
    else:
        r,t = size
        n = 96 if r>2 else 48
        for i in range(n):
            a = 2*pi*i/n
            ring = [bm.verts.new(((r+t*cos(j*pi/4))*cos(a),(r+t*cos(j*pi/4))*sin(a),t*sin(j*pi/4))) for j in range(8)]
            if i == 0:
                first = ring
            else:
                for j in range(8):
                    bm.faces.new((prev[j-1],ring[j-1],ring[j],prev[j]))
            prev = ring
        for j in range(8):
            bm.faces.new((prev[j-1],first[j-1],first[j],prev[j]))
        for face in bm.faces:
            face.smooth = True
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges)+list(bm.verts), offset=bevel, segments=2, affect='EDGES',clamp_overlap=True)
    mesh = b.data.meshes.new(mat.name+' '+shape)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return mesh


def box(name, mat, xyz, size, bevel=.025, angle=0, parent=None):
    ob = link(name,geo('Box',size,bevel,mat),xyz,parent)
    ob.rotation_euler.z = angle
    return ob


def circle(mat, xyz, r, h, ring=False, parent=None):
    kind = 'Halo' if ring else 'Drum'
    return link(kind,geo(kind,(r,h),0 if ring else .018,mat),xyz,parent)

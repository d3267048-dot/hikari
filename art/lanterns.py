"""Blender 5.x: build or re-export the festival lanterns. See art/README.md."""
import json
import math
import sys
from pathlib import Path
import bpy
import struct

ROOT = Path(__file__).resolve().parents[1]
PALETTE = json.loads((ROOT/'models/props.json').read_text())['pal']
SOURCE = ROOT/'art/StationLights.blend'
TARGET = ROOT/'models/stationLights.bin'


def material(index, glow=False):
    name = 'Paper' if glow else 'Frame'
    key = f'{name} {index:02d}'
    if key not in bpy.data.materials:
        m = bpy.data.materials.new(key)
        rgb = bytes.fromhex(PALETTE[index][0][1:])
        m.diffuse_color = [pow(v / 255, 2.2) for v in rgb] + [1.]
        m['palette'] = index
        m['paper'] = glow
    return bpy.data.materials[key]


def make(name, vertices, faces, colors):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    slots = list(dict.fromkeys(colors))
    for key in slots:
        mesh.materials.append(material(*key))
    for face, key in zip(mesh.polygons, colors):
        face.material_index = slots.index(key)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def garland():
    # Each segment is 12 m wide. Origin is the suspension point, Z up.
    def height(x):
        return .016 * (x*x - 36)
    wires, quads = [], []
    for i in range(25):
        x = -6 + i * .5
        for y,z in [(-.018,0),(0,-.018),(.018,0),(0,.018)]:
            wires.append((x,y,height(x)+z))
        if i:
            for j in range(4):
                a,b=(i-1)*4+j,(i-1)*4+(j+1)%4
                quads.append((a,b,b+4,a+4))
    make('Braided cord',wires,quads,[(36,)]*len(quads))
    for i in range(9):
        x = (i - 4) * 1.32
        cream = i % 2
        paint = (48 if cream else 41, True)
        stripe = (25,) if cream else (26,)
        rim,cap = (6,), (36,)
        rings = [
            (0,.014,cap),(.11,.014,cap),(.11,.14,rim),(.14,.14,cap),
            (.18,.14,cap),(.21,.205,stripe),(.25,.241,paint),(.29,.258,stripe),
            (.304,.262,paint),(.38,.274,paint),(.56,.274,paint),
            (.636,.262,stripe),(.65,.258,paint),(.69,.241,stripe),
            (.73,.205,paint),(.76,.14,cap),(.81,.14,rim),(.825,.14,cap),(.825,0,cap)]
        verts, faces, cols = [], [], []
        for k,(z,r,col) in enumerate(rings):
            for j in range(12):
                a=(j+.5)*math.pi/6
                verts.append((r*math.cos(a),r*math.sin(a),-z))
            if k:
                for j in range(12):
                    a,b=(k-1)*12+j,(k-1)*12+(j+1)%12
                    faces.append((a,a+12,b+12,b) if r else (a,a+12,b))
                    cols.append(rings[k-1][2])
        # Five-petal plum blossom on both faces of the lantern.
        for side in (-1,1):
            for j in range(5):
                a=math.tau*j/5
                start=len(verts)
                for u,v in [(0,.018),(.046,.072),(.034,.111),(0,.13),(-.034,.111),(-.046,.072)]:
                    verts.append((side*(u*math.cos(a)+v*math.sin(a)),-side*.272,
                                  -.47+v*math.cos(a)-u*math.sin(a)))
                faces.append(tuple(range(start,start+6)))
                cols.append((26,) if cream else (48,True))
        obj=make(f'Ume lantern {i+1:02}',verts,faces,cols)
        obj.location=(x,0,height(x))
    bpy.context.view_layer.update()


def export():
    # Same attribute streams as js/props.js, with a two-integer header.
    ids, vertices, indices = {}, [], []
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH' or obj.hide_render:
            continue
        mesh = obj.data
        transform = obj.matrix_world
        normals = transform.to_3x3().inverted().transposed()
        mesh.calc_loop_triangles()
        for face in mesh.loop_triangles:
            mat = mesh.materials[face.material_index]
            n = (normals @ face.normal).normalized()
            normal = tuple(round(f*127) for f in (n.x,n.z,-n.y))
            for j in face.vertices:
                pt = transform @ mesh.vertices[j].co
                key = (tuple(round(x,5) for x in (pt.x,pt.z,-pt.y)),normal,
                       mat['palette'],4 if mat['paper'] else 0)
                if key not in ids:
                    ids[key] = len(vertices)
                    vertices.append(key)
                indices.append(ids[key])
    count = len(vertices)
    assert count and indices
    data = bytearray(struct.pack('<II',count,len(indices)))
    for pos,_,_,_ in vertices:
        data.extend(struct.pack('<3f',*pos))
    for _,_,index,_ in vertices:
        data.extend(struct.pack('<2f',(index+.5)/64,.82))
    for _,normal,_,_ in vertices:
        data.extend(struct.pack('<3b',*normal))
    data.extend(kind for _,_,_,kind in vertices)
    data.extend(bytes(count*2 + (-26*count % 4) + count*8))
    data.extend(struct.pack(f'<{len(indices)}I',*indices))
    TARGET.write_bytes(data)
    print('Exported',count,'vertices and',len(indices)//3,'triangles')


if __name__ == '__main__':
    if '--build' in sys.argv:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        garland()
        bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE))
    export()

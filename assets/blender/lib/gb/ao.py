"""Deterministic vertex ambient occlusion, multiplied into 'Col'."""
import math
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from .mesh import COL


def _fibonacci_hemisphere(n):
    dirs = []
    g = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n):
        z = (i + 0.5) / n  # 0..1 -> upper hemisphere, cosine-ish
        r = math.sqrt(1.0 - z * z)
        t = g * i
        dirs.append(Vector((math.cos(t) * r, math.sin(t) * r, z)))
    return dirs


def bake(objs, rays=32, dist=1.2, strength=0.6, ground=True):
    """Ray-cast AO per face corner against all `objs` (+ a ground plane at
    z=0) and multiply the result into each object's 'Col'."""
    objs = [o for o in objs if o.type == 'MESH']
    verts, polys = [], []
    for o in objs:
        base = len(verts)
        mw = o.matrix_world
        verts.extend(mw @ v.co for v in o.data.vertices)
        polys.extend(tuple(base + i for i in p.vertices) for p in o.data.polygons)
    if ground:
        b = len(verts)
        s = 200.0
        verts.extend(Vector(c) for c in ((-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)))
        polys.append((b, b + 1, b + 2, b + 3))
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=False)
    hemi = _fibonacci_hemisphere(rays)
    up = Vector((0, 0, 1))
    for o in objs:
        me = o.data
        attr = me.color_attributes.get(COL)
        if attr is None:
            continue
        mw = o.matrix_world
        nmat = mw.to_3x3().inverted_safe().transposed()
        normals = me.corner_normals
        cache = {}
        for p in me.polygons:
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                n = (nmat @ normals[li].vector).normalized()
                key = (vi, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                occ = cache.get(key)
                if occ is None:
                    origin = (mw @ me.vertices[vi].co) + n * 0.01
                    rot = up.rotation_difference(n)
                    hit = 0.0
                    for d in hemi:
                        wd = rot @ d
                        loc, _n, _i, t = tree.ray_cast(origin, wd, dist)
                        if loc is not None:
                            hit += 1.0 - (t / dist)
                    occ = hit / rays
                    cache[key] = occ
                k = 1.0 - strength * occ
                c = attr.data[li].color
                attr.data[li].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)

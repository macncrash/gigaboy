"""Toy-figure primitives for characters: soft rounded boxes, capsules,
ellipsoids and domes. Each returns a FINALIZED object (normals done), ready
for AO and rig.skin_rigid. Shapes are rounded with real multi-segment bevels,
so creases shade smoothly instead of looking chamfered."""
import math
import bmesh
from mathutils import Vector, Matrix, Euler
from gb import mesh

V = Vector


def _rotm(rot):
    return Euler([math.radians(a) for a in rot], 'XYZ').to_matrix().to_4x4()


def rbox(name, size, loc, r, mat='M_Base', color='white', segs=2, rot=(0, 0, 0)):
    """Box of `size` centred at `loc` with every edge rounded by `r`."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=V(size), verts=bm.verts)
    r = min(r, min(size) * 0.49)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, offset_type='OFFSET', segments=segs,
                    profile=0.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.transform(bm, matrix=_rotm(rot), verts=bm.verts)
    o = mesh._new_object(name, bm, mat, color, loc)
    return mesh.finalize(o, bevel=0, sharp_deg=60)


def capsule(name, p0, p1, r0, r1=None, mat='M_Base', color='white', segs=8, cap_rings=2,
            scale_x=1.0):
    """Tapered capsule from p0 (radius r0) to p1 (radius r1) with hemispherical
    ends — the rounded end at a joint is the action-figure joint cap."""
    r1 = r0 if r1 is None else r1
    p0, p1 = V(p0), V(p1)
    L = (p1 - p0).length
    bm = bmesh.new()
    rings = []
    # bottom hemisphere (around p0), then top hemisphere (around p1)
    for k in range(cap_rings, 0, -1):
        a = (math.pi / 2) * k / (cap_rings + 0.0)
        rings.append((r0 * math.cos(a), -r0 * math.sin(a)))
    rings.append((r0, 0.0))
    rings.append((r1, L))
    for k in range(1, cap_rings + 1):
        a = (math.pi / 2) * k / (cap_rings + 0.0)
        rings.append((r1 * math.cos(a), L + r1 * math.sin(a)))
    loops = []
    poles = []
    for rr, z in rings:
        if rr < 1e-5:
            poles.append(bm.verts.new((0, 0, z)))
            loops.append(None)
            continue
        loops.append([bm.verts.new((scale_x * rr * math.cos(2 * math.pi * j / segs), rr * math.sin(2 * math.pi * j / segs), z))
                      for j in range(segs)])
    for i in range(len(loops) - 1):
        A, B = loops[i], loops[i + 1]
        if A is None and B is not None:
            p = poles[0]
            for j in range(segs):
                bm.faces.new((p, B[(j + 1) % segs], B[j]))
        elif B is None and A is not None:
            p = poles[-1]
            for j in range(segs):
                bm.faces.new((A[j], A[(j + 1) % segs], p))
        elif A is not None and B is not None:
            for j in range(segs):
                jj = (j + 1) % segs
                bm.faces.new((A[j], A[jj], B[jj], B[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    d = (p1 - p0).normalized()
    q = V((0, 0, 1)).rotation_difference(d)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(p0) @ q.to_matrix().to_4x4(), verts=bm.verts)
    o = mesh._new_object(name, bm, mat, color)
    return mesh.finalize(o, bevel=0, sharp_deg=70)


def ellipsoid(name, radii, loc, mat='M_Base', color='white', segs=12, rings=8, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=V(radii), verts=bm.verts)
    bmesh.ops.transform(bm, matrix=_rotm(rot), verts=bm.verts)
    o = mesh._new_object(name, bm, mat, color, loc)
    return mesh.finalize(o, bevel=0, sharp_deg=70)


def dome(name, radii, loc, cut=0.0, mat='M_Base', color='white', segs=16, rings=10, rot=(0, 0, 0),
         rim=0.0):
    """Upper part of an ellipsoid (z > cut * rz), bottom closed flat; `rim`
    adds a slight outward lip (helmet shell)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=V(radii), verts=bm.verts)
    zc = cut * radii[2]
    res = bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), dist=1e-5,
                                 plane_co=(0, 0, zc), plane_no=(0, 0, 1), clear_inner=True)
    edges = [e for e in bm.edges if e.is_boundary]
    if edges:
        bmesh.ops.edgeloop_fill(bm, edges=edges)
    if rim:
        for v in bm.verts:
            if abs(v.co.z - zc) < 1e-4:
                v.co.x *= 1 + rim
                v.co.y *= 1 + rim
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.transform(bm, matrix=_rotm(rot), verts=bm.verts)
    o = mesh._new_object(name, bm, mat, color, loc)
    return mesh.finalize(o, bevel=0.006, sharp_deg=50)

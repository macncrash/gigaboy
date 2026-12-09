"""_a6_kit — private geometry helpers for package A6 (street furniture, plants).

Everything is built in world space with bmesh and finished through
gb.mesh._new_object + gb.mesh.finalize, like gb.kit_house:

    lathe(name, prof, n, mc)          surface of revolution about Z, profile [(r, z), ...]
    loft(name, rings, mc)             skin a list of closed 3D rings (same vertex count)
    tube(name, pts, r, mc)            round pipe swept along a polyline
    blob(ctx, name, ...)              jittered foliage icosphere (trees, bushes)
    lump(ctx, name, ...)              cheaper UV-sphere foliage lump (far clumps, blooms)
    puff(ctx, name, ...)              rounded-box foliage lump (superellipsoid)
    stable_normals(objs)              deterministic corner normals; call before ao.bake/join
    uv_sphere(bm, segs, rings)        deterministic replacement for bmesh create_uvsphere

Tree scripts import this file too (they add ../prop to sys.path).
"""
import math
import bmesh
from mathutils import Vector, Matrix
import gb
from gb import mesh

I4 = Matrix.Identity(4)


def _finish(name, bm, mc, bevel=0.0, sharp=40.0, paints=()):
    """`paints` = [(palette key, pred(centre, normal)), ...] applied before finalize."""
    o = mesh._new_object(name, bm, mc[0], mc[1])
    for key, pred in paints:
        paint_where(o, key, pred)
    return mesh.finalize(o, bevel=bevel, sharp_deg=sharp)


def ring_pts(r, z, n, star=0.0, phase=0.0, sx=1.0, sy=1.0, cx=0.0, cy=0.0):
    """n points of a horizontal ring; `star` > 0 pulls every other point in
    (flutes, needle tips)."""
    out = []
    for i in range(n):
        a = phase + math.tau * i / n
        rr = r * (1.0 - star if (i % 2) else 1.0)
        out.append(Vector((cx + math.cos(a) * rr * sx, cy + math.sin(a) * rr * sy, z)))
    return out


def loft(name, rings, mc, cap_start=False, cap_end=True, bevel=0.0, sharp=40.0, M=I4, paints=()):
    """Skin closed rings (lists of Vector, equal length, CCW seen from the
    end the rings advance toward). Rings with all points equal collapse to a
    pole (cone tip)."""
    bm = bmesh.new()
    vr = []
    for ring in rings:
        c = sum(ring, Vector()) / len(ring)
        if all((p - c).length < 1e-6 for p in ring):
            vr.append([bm.verts.new(M @ c)])
        else:
            vr.append([bm.verts.new(M @ p) for p in ring])
    n = max(len(r) for r in vr)
    for a, b in zip(vr, vr[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1:
                bm.faces.new([a[0], b[i], b[j]])
            elif len(b) == 1:
                bm.faces.new([a[i], a[j], b[0]])
            else:
                bm.faces.new([a[i], a[j], b[j], b[i]])
    if cap_start and len(vr[0]) > 2:
        bm.faces.new(list(reversed(vr[0])))
    if cap_end and len(vr[-1]) > 2:
        bm.faces.new(vr[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _finish(name, bm, mc, bevel, sharp, paints)


def lathe(name, prof, n, mc, at=(0, 0, 0), star=0.0, phase=None, cap_top=True, cap_bottom=False,
          sharp=40.0, sx=1.0, sy=1.0, paints=()):
    """Revolve profile [(r, z), ...] (bottom to top) about the Z axis at `at`.
    r == 0 makes a pole. Put chamfer points in the profile instead of a bevel."""
    if phase is None:
        phase = math.pi / n
    rings = []
    for r, z in prof:
        if r <= 1e-6:
            rings.append([Vector((at[0], at[1], at[2] + z))] * n)
        else:
            rings.append(ring_pts(r, at[2] + z, n, star, phase, sx, sy, at[0], at[1]))
    return loft(name, rings, mc, cap_start=cap_bottom, cap_end=cap_top, sharp=sharp, paints=paints)


def _frames(pts):
    """Parallel-transport frames (tangent, normal, binormal) along a polyline."""
    pts = [Vector(p) for p in pts]
    tans = []
    for i in range(len(pts)):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, len(pts) - 1)]
        tans.append((b - a).normalized())
    t0 = tans[0]
    up = Vector((0, 0, 1)) if abs(t0.z) < 0.9 else Vector((1, 0, 0))
    nrm = t0.cross(up).normalized()
    out = []
    for t in tans:
        nrm = (nrm - t * nrm.dot(t)).normalized()
        out.append((t, nrm, t.cross(nrm).normalized()))
    return pts, out


def tube(name, pts, r, mc, n=6, r_end=None, caps=(True, True), sharp=50.0, paints=()):
    """Pipe of radius r (tapering to r_end) along the polyline pts."""
    pts, fr = _frames(pts)
    r_end = r if r_end is None else r_end
    rings = []
    m = len(pts) - 1
    for k, (p, (t, nv, bv)) in enumerate(zip(pts, fr)):
        rr = r + (r_end - r) * (k / m)
        rings.append([p + (nv * math.cos(math.tau * i / n) + bv * math.sin(math.tau * i / n)) * rr for i in range(n)])
    return loft(name, rings, mc, cap_start=caps[0], cap_end=caps[1], sharp=sharp, paints=paints)


def arc(c, r, a0, a1, n, plane='YZ'):
    """Points on a circular arc (degrees) in the given plane through c."""
    out = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        u, v = math.cos(a) * r, math.sin(a) * r
        if plane == 'YZ':
            out.append(Vector((c[0], c[1] + u, c[2] + v)))
        else:
            out.append(Vector((c[0] + u, c[1], c[2] + v)))
    return out


# --------------------------------------------------------------------------
# foliage
# --------------------------------------------------------------------------
def _settle(bm, r, sag):
    for v in bm.verts:
        if v.co.z < -sag * r:
            v.co.z = -sag * r + (v.co.z + sag * r) * 0.5


def blob(ctx, name, at, r, scale=(1, 1, 1), color='foliage.oak', subdiv=1, jitter=0.13, sag=0.45,
         top=None, mat='M_Base', floor=None):
    """Jittered icosphere canopy lump (same recipe as tree_oak_a). subdiv 0 ->
    20 tris, 1 -> 80, 2 -> 320. `top` = palette key painted on the up-facing faces
    (sun-bleached leaf tips)."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv + 1, radius=r)
    for v in bm.verts:
        k = 1.0 + (ctx.rng.random() * 2 - 1) * jitter
        v.co = Vector((v.co.x * scale[0] * k, v.co.y * scale[1] * k, v.co.z * scale[2] * k))
    _settle(bm, r * scale[2], sag)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ctx.rng.random() * math.tau, 3, 'Z'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(at))
    if floor is not None:
        for v in bm.verts:
            v.co.z = max(v.co.z, floor)
    return _foliage(name, bm, mat, color, top)


def uv_sphere(bm, segs, rings, radius=1.0):
    """UV sphere built vertex by vertex. bmesh.ops.create_uvsphere (Blender
    5.3) returns faces with a run-dependent vertex order, which breaks
    byte-identical rebuilds; this one is deterministic."""
    top = bm.verts.new((0, 0, radius))
    rows = []
    for j in range(1, rings):
        t = math.pi * j / rings
        rows.append([bm.verts.new((math.sin(t) * math.cos(math.tau * i / segs) * radius,
                                   math.sin(t) * math.sin(math.tau * i / segs) * radius,
                                   math.cos(t) * radius)) for i in range(segs)])
    bot = bm.verts.new((0, 0, -radius))
    for i in range(segs):
        k = (i + 1) % segs
        bm.faces.new((top, rows[0][i], rows[0][k]))
        for a, b in zip(rows, rows[1:]):
            bm.faces.new((a[i], b[i], b[k], a[k]))
        bm.faces.new((rows[-1][i], bot, rows[-1][k]))
    return bm


def lump(ctx, name, at, r, scale=(1, 1, 1), color='foliage.oak', segs=7, rings=4, jitter=0.12, sag=0.4,
         top=None, mat='M_Base', floor=None):
    """Cheap UV-sphere lump: segs*2 + segs*(rings-2)*2 tris."""
    bm = uv_sphere(bmesh.new(), segs, rings, r)
    for v in bm.verts:
        k = 1.0 + (ctx.rng.random() * 2 - 1) * jitter
        v.co = Vector((v.co.x * scale[0] * k, v.co.y * scale[1] * k, v.co.z * scale[2] * k))
    _settle(bm, r * scale[2], sag)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ctx.rng.random() * math.tau, 3, 'Z'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(at))
    if floor is not None:
        for v in bm.verts:
            v.co.z = max(v.co.z, floor)
    return _foliage(name, bm, mat, color, top)


def puff(ctx, name, at, half, color='foliage.hedge', e=3.5, segs=8, rings=5, jitter=0.06, top=None, mat='M_Base',
         floor=None):
    """Rounded-box foliage lump (superellipsoid, exponent e) with half extents
    `half`, centred at `at`; vertices below `floor` are clamped onto it.
    Clipped hedges, topiary, box shrubs. Tris = segs*2 + segs*(rings-2)*2."""
    bm = uv_sphere(bmesh.new(), segs, rings, 1.0)
    for v in bm.verts:
        d = v.co.normalized()
        m = (abs(d.x) ** e + abs(d.y) ** e + abs(d.z) ** e) ** (1.0 / e)
        j = 1.0 + (ctx.rng.random() * 2 - 1) * jitter
        v.co = Vector((d.x / m * half[0] * j, d.y / m * half[1] * j, d.z / m * half[2] * j)) + Vector(at)
        if floor is not None and v.co.z < floor:
            v.co.z = floor
    return _foliage(name, bm, mat, color, top)


def _fan_triangulate(bm):
    polys = [list(f.verts) for f in bm.faces]
    for f in list(bm.faces):
        bm.faces.remove(f)
    for p in polys:
        for i in range(1, len(p) - 1):
            bm.faces.new((p[0], p[i], p[i + 1]))


def _foliage(name, bm, mat, color, top):
    # Jittered quads are non-planar; Blender's own split of such a quad was
    # seen to flip between runs (and bmesh.ops.triangulate emits faces in a
    # run-dependent order), so fan-triangulate here in face-index order.
    _fan_triangulate(bm)
    o = mesh._new_object(name, bm, mat, color)
    if top:
        ups = [p.index for p in o.data.polygons if p.normal.z > 0.55]
        if ups:
            mesh.paint(o, top, faces=ups)
    return mesh.finalize(o, bevel=0, sharp_deg=180, weighted=False)


def stable_normals(objs):
    """Recompute every corner normal in plain Python, in a fixed order, and
    store them as free custom normals (float 'custom_normal' on corners).

    Blender's own smooth/weighted normals are summed in parallel, so their
    low bits change from run to run; after the optimiser quantises them the
    GLB bytes differ between identical builds. Here each corner gets the
    area-weighted normal of its smooth fan (faces around the vertex joined by
    non-sharp edges), which looks like the weighted-normal result. Call on
    the parts of one node right before mesh.join."""
    for o in objs:
        if o.type != 'MESH':
            continue
        me = o.data
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.normal_update()
        bm.faces.ensure_lookup_table()
        out = [None] * len(me.loops)
        area = {f.index: f.calc_area() for f in bm.faces}
        for v in bm.verts:
            faces = sorted(v.link_faces, key=lambda f: f.index)
            group = {}
            for f in faces:
                if f.index in group:
                    continue
                gid = f.index
                stack = [f]
                group[f.index] = gid
                while stack:
                    g = stack.pop()
                    for e in g.edges:
                        if v not in e.verts or not e.smooth or len(e.link_faces) != 2:
                            continue
                        for h in e.link_faces:
                            if h.index not in group and v in h.verts:
                                group[h.index] = gid
                                stack.append(h)
            sums = {}
            for f in faces:
                gid = group[f.index]
                n = sums.get(gid, Vector((0.0, 0.0, 0.0)))
                sums[gid] = n + f.normal * max(area[f.index], 1e-9)
            for lp in v.link_loops:
                if not lp.face.smooth:
                    out[lp.index] = lp.face.normal.copy()
                    continue
                n = sums[group[lp.face.index]]
                out[lp.index] = n.normalized() if n.length > 1e-12 else lp.face.normal.copy()
        bm.free()
        if me.attributes.get('custom_normal') is not None:
            me.attributes.remove(me.attributes['custom_normal'])
        a = me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'CORNER')
        a.data.foreach_set('vector', [c for n in out for c in (round(n.x, 5), round(n.y, 5), round(n.z, 5))])
    return objs


def paint_where(o, key, pred):
    """Repaint the faces whose (centre, normal) satisfy pred."""
    faces = [p.index for p in o.data.polygons if pred(p.center, p.normal)]
    if faces:
        mesh.paint(o, key, faces=faces)
    return o

"""_a7_kit — small-object helpers for package A7 (pickups, projectiles,
packages). Private to A7; the proj_* and prop_package_* scripts import it from
this folder.

Everything is built in world space (Blender: +Z up, front = -Y), finalised
(bevel + sharp edges + weighted normals) and returned as a mesh object.
`mc` is a (material, palette key) pair as in gb.kit_house.

Budgets here are tiny (100-300 triangles), so every helper can drop hidden
faces and keeps segment counts explicit.
"""
import math
import bmesh
from mathutils import Matrix, Vector
import gb
from gb import mesh
from gb import kit_house as K
from gb import kit_vehicle as kv

I4 = Matrix.Identity(4)


def rot(rx=0.0, ry=0.0, rz=0.0, at=(0, 0, 0)):
    """Matrix: rotate (degrees, XYZ) then move to `at`."""
    from mathutils import Euler
    return Matrix.Translation(Vector(at)) @ Euler([math.radians(a) for a in (rx, ry, rz)], 'XYZ').to_matrix().to_4x4()


def _finish(o, M, bevel, sharp):
    o.data.transform(M @ o.matrix_basis)
    o.matrix_basis = I4.copy()
    mesh.finalize(o, bevel=bevel, sharp_deg=sharp)
    return o


def finalize_edges(obj, bevel, pick, sharp=35.0):
    """Like gb.mesh.finalize, but bevels only the edges for which
    pick(edge) is true (bmesh edge, object space) - saves triangles on
    tiny budgets."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    lim = math.radians(sharp)
    for f in bm.faces:
        f.smooth = True
    chosen = set()
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > lim)
        if pick(e):
            chosen.add(e.index)
    bm.to_mesh(me)
    bm.free()
    attr = me.attributes.get('bevel_weight_edge') or me.attributes.new('bevel_weight_edge', 'FLOAT', 'EDGE')
    for i in range(len(me.edges)):
        attr.data[i].value = 1.0 if i in chosen else 0.0
    m = obj.modifiers.new('bevel', 'BEVEL')
    m.width = bevel
    m.segments = 1
    m.limit_method = 'WEIGHT'
    m.harden_normals = True
    m.miter_outer = 'MITER_SHARP'
    w = obj.modifiers.new('wn', 'WEIGHTED_NORMAL')
    w.keep_sharp = True
    w.weight = 50
    mesh.apply_modifiers(obj)
    a = obj.data.attributes.get('bevel_weight_edge')
    if a is not None:
        obj.data.attributes.remove(a)
    return obj


def box(name, size, loc, mc, bevel=0.0, M=I4, open=(), sharp=35.0, rx=0.0, ry=0.0, rz=0.0):
    o = mesh.box(name, size, loc, mat=mc[0], color=mc[1], rot=(rx, ry, rz))
    K._drop(o, open)
    return _finish(o, M, bevel, sharp)


def _slice_x(o, step):
    """Cut the mesh with planes x = k*step so it can bend smoothly."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    xs = [v.co.x for v in bm.verts]
    k0, k1 = math.floor(min(xs) / step) + 1, math.ceil(max(xs) / step)
    for k in range(k0, k1):
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(k * step, 0, 0), plane_no=(1, 0, 0), dist=1e-5)
    bm.to_mesh(o.data)
    bm.free()


def _tri_caps_z(o):
    _tri_caps(o, axis=2)


def _tri_caps(o, axis=1):
    """Ear-clip the +-Y caps of a prism (concave profiles survive bevel and
    bending)."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    caps = [f for f in bm.faces if abs(f.normal[axis]) > 0.95 and len(f.verts) > 3]
    if caps:
        bmesh.ops.triangulate(bm, faces=caps, quad_method='BEAUTY', ngon_method='EAR_CLIP')
    bm.to_mesh(o.data)
    bm.free()


def slab(name, profile, depth, mc, y=0.0, bevel=0.0, M=I4, back=True, sharp=35.0, front_color=None,
         wrap=None, proud=0.006, wrap_step=0.06):
    """Extrude a 2D profile [(x, z), ...] along Y, front face at y - depth/2.
    back=False drops the +Y cap (decals sitting on a surface). wrap=R bends
    the slab around a vertical cylinder of radius R (front `proud` of it)."""
    o = mesh.prism(name, profile, depth, (0, y, 0), mat=mc[0], color=mc[1], axis='Y')
    if wrap:
        _slice_x(o, step=wrap_step)
    _tri_caps(o)
    if wrap:
        o.location = (0, 0, 0)
        for v in o.data.vertices:
            v.co.y = -math.sqrt(max(wrap * wrap - v.co.x * v.co.x, 0.0)) - proud + (v.co.y + depth / 2)
    if not back:
        K._drop(o, ('+y',))
    if front_color:
        me = o.data
        mesh.paint(o, front_color, faces=[p.index for p in me.polygons if p.normal.y < -0.95])
    return _finish(o, M, bevel, sharp)


def lathe(name, prof, segs, mc, M=I4, sharp=40.0, bevel=0.0, cap0=True, cap1=True,
          bands=None, mats=None, jitter=0.0, rng=None, phase=0.5, jitter_rows=None, cycle=None):
    """Revolve prof [(r, z), ...] (bottom to top) about +Z. A flat side faces
    -Y when segs is a multiple of 4 (phase 0.5). bands={i: palette key}
    recolours the faces swept by profile edge i ('cap0'/'cap1' for the caps);
    mats={i: (mat, key)} gives them another library material. jitter > 0
    displaces ring vertices radially (seeded) for crinkled foil (only the
    profile rows in jitter_rows, if given). cycle={i: [keys]} paints the
    faces of band i round-robin (filling chunks)."""
    bm = bmesh.new()
    rings = []
    for k in range(segs):
        a = 2 * math.pi * (k + phase) / segs - math.pi / 2
        ring = []
        for i, (r, z) in enumerate(prof):
            rr = r
            zz = z
            if jitter and r > 1e-6 and (i in jitter_rows if jitter_rows is not None else 0 < i < len(prof) - 1):
                rr = r * (1.0 + rng.uniform(-jitter, jitter))
                zz = z + rng.uniform(-jitter, jitter) * 0.1
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), zz)))
        rings.append(ring)
    groups = {}
    n = len(prof)
    for k in range(segs):
        A, B = rings[k], rings[(k + 1) % segs]
        for i in range(n - 1):
            if prof[i][0] < 1e-6 and prof[i + 1][0] < 1e-6:
                continue
            if prof[i][0] < 1e-6:
                f = bm.faces.new((A[i], B[i + 1], A[i + 1]))
            elif prof[i + 1][0] < 1e-6:
                f = bm.faces.new((A[i], B[i], A[i + 1]))
            else:
                f = bm.faces.new((A[i], B[i], B[i + 1], A[i + 1]))
            groups.setdefault(i, []).append(f)
    if cap0 and prof[0][0] > 1e-6:
        groups['cap0'] = [bm.faces.new([r[0] for r in reversed(rings)])]
    if cap1 and prof[-1][0] > 1e-6:
        groups['cap1'] = [bm.faces.new([r[-1] for r in rings])]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.index_update()
    idx = {g: [f.index for f in fs] for g, fs in groups.items()}
    o = mesh._new_object(name, bm, mc[0], mc[1])
    for g, (m, key) in (mats or {}).items():
        kv.add_material(o, m, key, idx.get(g, []))
    for g, key in (bands or {}).items():
        mesh.paint(o, key, faces=idx.get(g, []))
    for g, keys in (cycle or {}).items():
        for j, fi in enumerate(idx.get(g, [])):
            mesh.paint(o, keys[j % len(keys)], faces=[fi])
    return _finish(o, M, bevel, sharp)


def decal(name, profile, mc, M=I4, proud=0.002):
    """A single flat face (profile [(x, z), ...] in the XZ plane) facing -Y,
    `proud` in front of y=0, placed with M. For printed labels and icons."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, -proud, z)) for x, z in profile]
    f = bm.faces.new(vs)
    bm.normal_update()
    if f.normal.y > 0:
        f.normal_flip()
    if len(vs) > 3:
        bmesh.ops.triangulate(bm, faces=[f], quad_method='BEAUTY', ngon_method='EAR_CLIP')
    o = mesh._new_object(name, bm, mc[0], mc[1])
    return _finish(o, M, 0.0, 35.0)


def rect(w, h, cx=0.0, cz=0.0):
    return [(cx - w / 2, cz - h / 2), (cx + w / 2, cz - h / 2), (cx + w / 2, cz + h / 2), (cx - w / 2, cz + h / 2)]


def arrow(w, h, cx=0.0, cz=0.0, head=0.45, shaft=0.4):
    """Upward arrow outline (7 points), w wide and h tall, centred."""
    hw, sw, hz = w / 2, w * shaft / 2, h * (1 - head)
    pts = [(-sw, 0), (sw, 0), (sw, hz), (hw, hz), (0, h), (-hw, hz), (-sw, hz)]
    return [(cx + x, cz - h / 2 + z) for x, z in pts]


FRONT = Matrix.Identity(4)


def on_face(face, d, at=(0.0, 0.0, 0.0)):
    """Matrix taking the decal frame (XZ plane, facing -Y) onto a box face
    `d` from the centre `at`. face: front/back/left/right/top/bottom; on
    'top' the decal's up (+Z) points to +Y (away from the street)."""
    T = Matrix.Translation
    R = {'front': rot(), 'back': rot(rz=180), 'left': rot(rz=-90), 'right': rot(rz=90),
         'top': rot(rx=-90), 'bottom': rot(rx=90)}[face]
    return T(Vector(at)) @ R @ T((0, -d, 0))


def ribbon(name, pts, width, depth, mc, M=I4, walls=True, bevel=0.0, sharp=35.0):
    """A flat stroke along the polyline pts [(x, z), ...] in the XZ plane,
    `width` wide, standing `depth` proud toward -Y from y=0 (letters, bolts,
    icons laid on a face). Mitred joints; no back face."""
    bm = bmesh.new()
    P = [Vector(p) for p in pts]
    L, R = [], []
    for i, p in enumerate(P):
        d0 = (p - P[i - 1]).normalized() if i > 0 else None
        d1 = (P[i + 1] - p).normalized() if i < len(P) - 1 else None
        d = (d0 + d1).normalized() if (d0 is not None and d1 is not None) else (d0 if d0 is not None else d1)
        nrm = Vector((-d.y, d.x))
        scale = 1.0
        if d0 is not None and d1 is not None:
            scale = 1.0 / max(0.4, nrm.dot(Vector((-d0.y, d0.x))))
        off = nrm * (width / 2 * scale)
        L.append(p + off)
        R.append(p - off)
    def v(p, y):
        return bm.verts.new((p.x, y, p.y))
    Lf = [v(p, -depth) for p in L]
    Rf = [v(p, -depth) for p in R]
    for i in range(len(P) - 1):
        bm.faces.new((Rf[i], Rf[i + 1], Lf[i + 1], Lf[i]))
    if walls:
        Lb = [v(p, 0.0) for p in L]
        Rb = [v(p, 0.0) for p in R]
        for i in range(len(P) - 1):
            bm.faces.new((Lf[i], Lf[i + 1], Lb[i + 1], Lb[i]))
            bm.faces.new((Rb[i], Rb[i + 1], Rf[i + 1], Rf[i]))
        bm.faces.new((Lf[0], Lb[0], Rb[0], Rf[0]))
        bm.faces.new((Rf[-1], Rb[-1], Lb[-1], Lf[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # recalc may flip an open shell inward: make the front cap face -Y
    front = [f for f in bm.faces if all(abs(vv.co.y + depth) < 1e-7 for vv in f.verts)]
    if front and front[0].normal.y > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    o = mesh._new_object(name, bm, mc[0], mc[1])
    return _finish(o, M, bevel, sharp)


def circle(n, r, cx=0.0, cz=0.0, a0=90.0, sx=1.0):
    return [(cx + sx * r * math.cos(math.radians(a0 + 360.0 * i / n)), cz + r * math.sin(math.radians(a0 + 360.0 * i / n)))
            for i in range(n)]


def arc(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)))
            for i in range(n + 1)]


def ao(parts, ground=False, dist=0.25, strength=0.5, rays=48):
    K.tag_materials()
    gb.ao.bake(parts, rays=rays, dist=dist, strength=strength, ground=ground)


def tris(parts):
    return sum(mesh.tri_count(o) for o in parts)


def recentre(obj):
    """Move the geometry so its bounding-box centre is the origin (pickups
    and projectiles pivot about their centre)."""
    vs = [v.co for v in obj.data.vertices]
    c = Vector([(min(v[i] for v in vs) + max(v[i] for v in vs)) / 2 for i in range(3)])
    obj.data.transform(Matrix.Translation(-c))
    return c


def report(name, parts):
    import os
    if os.environ.get('GB_TRIS'):
        for o in sorted(parts, key=lambda o: -mesh.tri_count(o)):
            print(f'GB_TRIS {name:14s} {o.name:22s} {mesh.tri_count(o)}')


# --------------------------------------------------------------------------
# cardboard parcel (prop_package_s / prop_package_m)
# --------------------------------------------------------------------------
CARD = ('M_Base', 'wood.natural')
TAPE = ('M_Base', 'paint.gig_orange')
PAPER = ('M_Base', 'trim.white')
INK = ('M_Base', 'ink')


def parcel(w, d, h, cross=False, side_label=False):
    """Cardboard box w (X) x d (Y) x h (Z) sitting on the ground at the
    origin: orange GIG tape over the top seam and down the front and back,
    a shipping label on the lid and "this way up" arrows on the front and
    back. cross=True adds a second tape strip across. Returns the parts."""
    P = [box('box', (w, d, h), (0, 0, h / 2), CARD, bevel=0.014)]
    tw, tt = min(0.075, w * 0.2), 0.004
    # tape: lid strip front-to-back, then down the front and back faces
    P.append(box('tape_top', (tw, d + 2 * tt, tt), (0, 0, h + tt / 2), TAPE, open=('-z',)))
    for s, nm in ((-1, 'tape_f'), (1, 'tape_b')):
        P.append(box(nm, (tw, tt, h * 0.32), (0, s * (d / 2 + tt / 2), h - h * 0.16), TAPE,
                     open=('+y' if s < 0 else '-y', '+z', '-z')))
    if cross:
        P.append(box('tape_x', (w + 2 * tt, tw, tt * 0.9), (0, 0, h + tt * 0.45), TAPE, open=('-z',)))
        for s, nm in ((-1, 'tape_l'), (1, 'tape_r')):
            P.append(box(nm, (tt, tw, h * 0.32), (s * (w / 2 + tt / 2), 0, h - h * 0.16), TAPE,
                         open=('+x' if s < 0 else '-x', '+z', '-z')))
    # shipping label on the lid, beside the tape (toward +X, the model's left)
    lw, lh = w * 0.3, d * 0.36
    lx = tw / 2 + 0.02 + lw / 2
    ly = -d * 0.14 if cross else 0.0
    if cross:
        lx, ly = (w / 4 + tw / 4), -(d / 4 + tw / 4)
        lw, lh = min(lw, w / 2 - tw / 2 - 0.04), min(lh, d / 2 - tw / 2 - 0.04)
    top = on_face('top', h, (0, 0, 0))
    lbl = Matrix.Translation((lx, ly, 0)) @ top
    P.append(decal('label', rect(lw, lh), PAPER, M=lbl, proud=0.003))
    P.append(decal('label_bar', rect(lw * 0.7, lh * 0.16, 0, lh * 0.22), INK, M=lbl, proud=0.0045))
    P.append(decal('label_line', rect(lw * 0.5, lh * 0.08, -lw * 0.1, -lh * 0.12), INK, M=lbl, proud=0.0045))
    # "this way up" arrows, front and back, beside the tape
    aw, ah = min(0.06, w * 0.14), min(0.1, h * 0.3)
    ax = tw / 2 + 0.02 + aw / 2 + 0.01
    for face in ('front', 'back'):
        M = on_face(face, d / 2, (0, 0, 0))
        for i, x in enumerate((ax, ax + aw * 1.15)):
            P.append(decal(f'arrow_{face}{i}', arrow(aw, ah, x, h * 0.5), INK, M=M))
        P.append(decal(f'arrow_bar_{face}', rect(aw * 2.2, ah * 0.1, ax + aw * 0.575, h * 0.5 - ah * 0.62), INK, M=M))
    return P

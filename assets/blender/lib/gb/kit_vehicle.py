"""gb.kit_vehicle — reusable vehicle parts (cars, bikes, scooters, vans).

    from gb import kit_vehicle as kv

Every builder returns a FINALIZED mesh object (bevel + normals done), so the
usual order becomes: build parts -> `gb.ao.bake(static_parts)` -> `mesh.join`.
Moving parts (wheels, steering, cranks) are separate objects whose origin is
the pivot; bake their AO on their own (`ground=False`) so no frame shadow
rotates with them — `wheel()` already does that for you.

Axes as everywhere: +X = vehicle's left, -Y = front, +Z = up, metres.

Core geometry
  lathe(name, profile, segs, ...)      surface of revolution about local X
  tube(name, points, radius, ...)      swept round/oval tube along a polyline
  rounded_prism(name, profile, width)  side profile (Y,Z) extruded across X,
                                       outline edges rounded, optional taper
  panel(name, poly, thickness, ...)    slab on a planar polygon (windows,
                                       plates, grilles) with inset + proud
Assembly
  set_pivot(obj, loc, rot)             move an object's origin without moving it
  attach(child, parent)                parent, keeping the world transform
  anchor(name, loc, parent)            gb.anchor that also works under rotated parents
Vehicle parts
  wheel(name, radius, width, loc, ...) tyre + rim/hubcap, pivot at the axle
  car_body(...)                        lower body + tapered greenhouse + glass
  light(name, size, loc, ...)          emissive head/tail lamp with a bezel
  bumper(name, ...)                    wrap-around bumper bar
  mirror(name, side, loc, ...)         wing mirror (stalk + housing + glass)
  plate(name, loc, facing)             licence plate with a frame
  handle(name, loc, side)              door handle
  seam(name, y, z0, z1, x)             thin dark door seam on a car side

A complete car in ~100 lines: assets/blender/assets/veh/veh_sedan.py.
"""
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import gb
from . import mesh, materials

V = Vector


# ---------------------------------------------------------------- helpers
def _finish(name, bm, mat, color, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, recalc=True):
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh._new_object(name, bm, mat, color, loc, rot, parent)


def add_material(obj, mat, color, faces):
    """Give `faces` (polygon indices) of `obj` a second library material and
    palette colour (paint-slot materials keep white vertex colour)."""
    me = obj.data
    slot = materials.paint_slot(mat)
    m = materials.mat(mat, preview=color if slot else None)
    if m.name not in [x.name for x in me.materials]:
        me.materials.append(m)
    idx = [x.name for x in me.materials].index(m.name)
    faces = list(faces)
    for i in faces:
        me.polygons[i].material_index = idx
    mesh.paint(obj, 'white' if slot else color, faces=faces)
    return obj


def set_pivot(obj, loc, rot=(0, 0, 0)):
    """Put the object's origin at world `loc` with rotation `rot` (degrees,
    XYZ) WITHOUT moving its geometry. Use for hinges/axles of joined parts."""
    bpy.context.view_layer.update()
    target = Matrix.Translation(V(loc)) @ Euler([math.radians(a) for a in rot], 'XYZ').to_matrix().to_4x4()
    obj.data.transform(target.inverted() @ obj.matrix_world)
    obj.matrix_world = target
    bpy.context.view_layer.update()
    return obj


def attach(child, parent):
    """Parent `child` to `parent` keeping the child's world transform, with no
    hidden parent-inverse matrix (clean glTF local transforms)."""
    bpy.context.view_layer.update()
    mw = child.matrix_world.copy()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.matrix_basis = parent.matrix_world.inverted() @ mw
    bpy.context.view_layer.update()
    return child


def join(parts, name, pivot=(0, 0, 0), rot=(0, 0, 0), parent=None):
    """mesh.join + reset the transform: origin at world `pivot` with rotation
    `rot` (mesh.join keeps the first part's transform, which may be rotated).
    Prints a per-part triangle report when GB_TRIS=1."""
    import os
    if os.environ.get('GB_TRIS'):
        for o in sorted(parts, key=lambda o: -mesh.tri_count(o)):
            print(f'GB_TRIS {name:14s} {o.name:22s} {mesh.tri_count(o)}')
    obj = mesh.join(parts, name)
    set_pivot(obj, pivot, rot)
    if parent is not None:
        attach(obj, parent)
    return obj


def pivot_node(name, loc, rot=(0, 0, 0), parent=None):
    """Empty transform node (e.g. `steer_pivot`, `crank`) at world `loc`.
    Put meshes UNDER it rather than making the pivot itself a mesh: the
    optimizer splits meshes off nodes that have children into unnamed nodes."""
    import bpy as _b
    e = _b.data.objects.new(name, None)
    e.empty_display_type = 'ARROWS'
    e.empty_display_size = 0.1
    _b.context.scene.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = Euler([math.radians(a) for a in rot], 'XYZ')
    gb.ctx().add(e)
    if parent is not None:
        attach(e, parent)
    _b.context.view_layer.update()
    return e


def anchor(name, loc, parent=None):
    """`gb.anchor` at WORLD position `loc`, then parented with `attach` (works
    under rotated parents, unlike gb.anchor(parent=...))."""
    a = gb.anchor(name, tuple(loc))
    if parent is not None:
        attach(a, parent)
    return a


# ---------------------------------------------------------------- core geometry
def lathe(name, profile, segs=24, loc=(0, 0, 0), mat='M_Base', color='rubber', closed=False,
          arc=None, caps=True, rot=(0, 0, 0), parent=None, part_mats=None):
    """Revolve `profile` [(x, r), ...] about the local X axis.

    closed=True joins the last profile point back to the first (tyres).
    arc=(a0, a1) degrees revolves only part of the way (mudguards); angle 0
    points to +Y (rear), 90 to +Z (up), 180 to -Y (front).
    part_mats={profile_edge_index: (mat, color)} re-materials the faces swept
    by that profile edge (edge i joins point i and i+1)."""
    bm = bmesh.new()
    full = arc is None
    if full:
        angles = [2 * math.pi * k / segs for k in range(segs)]
    else:
        a0, a1 = math.radians(arc[0]), math.radians(arc[1])
        angles = [a0 + (a1 - a0) * k / segs for k in range(segs + 1)]
    rings = [[bm.verts.new((x, r * math.cos(a), r * math.sin(a))) for x, r in profile] for a in angles]
    n = len(profile)
    nr = len(rings)
    edge_faces = {}
    for k in range(nr if full else nr - 1):
        A, B = rings[k], rings[(k + 1) % nr]
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            f = bm.faces.new((A[i], A[j], B[j], B[i]))
            edge_faces.setdefault(i, []).append(f)
    if caps:
        if full and not closed:
            if profile[0][1] > 1e-6:
                bm.faces.new([r[0] for r in rings])
            if profile[-1][1] > 1e-6:
                bm.faces.new([r[-1] for r in reversed(rings)])
        elif not full and closed:
            bm.faces.new(rings[0])
            bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.index_update()
    groups = {i: [f.index for f in fs] for i, fs in edge_faces.items()}
    obj = _finish(name, bm, mat, color, loc, rot, parent, recalc=False)
    for i, (m, c) in (part_mats or {}).items():
        add_material(obj, m, c, groups.get(i, []))
    return obj


def _fillet(points, fillet, steps):
    if not fillet or len(points) < 3:
        return [V(p) for p in points]
    pts = [V(p) for p in points]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        f = min(fillet, (a - b).length * 0.45, (c - b).length * 0.45)
        p0 = b + (a - b).normalized() * f
        p2 = b + (c - b).normalized() * f
        for s in range(steps + 1):
            t = s / steps
            out.append((1 - t) ** 2 * p0 + 2 * (1 - t) * t * b + t * t * p2)
    out.append(pts[-1])
    return out


def tube(name, points, radius, mat='M_Base', color='metal.steel', segs=8, radius2=None,
         side=(1, 0, 0), fillet=0.0, fillet_steps=3, caps=True, loc=(0, 0, 0), parent=None,
         bevel=0.006, taper=None):
    """Tube swept along a polyline of world points. Cross-section is an ellipse
    with `radius` along the `side` direction and `radius2` (default = radius)
    perpendicular to it — e.g. a bike down tube that is deep but narrow:
    tube(..., radius=0.03, radius2=0.05, side=(1,0,0)). `fillet` rounds the
    corners (metres). `taper=(r_start_scale, r_end_scale)` tapers linearly."""
    pts = _fillet(points, fillet, fillet_steps)
    radius2 = radius if radius2 is None else radius2
    side = V(side).normalized()
    bm = bmesh.new()
    rings = []
    total = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)) or 1.0
    run = 0.0
    for i, p in enumerate(pts):
        if i > 0:
            run += (pts[i] - pts[i - 1]).length
        d_in = (p - pts[i - 1]).normalized() if i > 0 else None
        d_out = (pts[i + 1] - p).normalized() if i < len(pts) - 1 else None
        if d_in is None:
            t = d_out
        elif d_out is None:
            t = d_in
        else:
            t = (d_in + d_out).normalized()
        s = side - t * side.dot(t)
        if s.length < 1e-4:
            alt = V((0, 0, 1)) if abs(t.z) < 0.9 else V((0, 1, 0))
            s = alt - t * alt.dot(t)
        s.normalize()
        nrm = t.cross(s).normalized()
        miter, k = None, 1.0
        if d_in is not None and d_out is not None:
            c = max(0.2, t.dot(d_in))
            k = 1.0 / c
            m = d_out - d_in
            miter = m.normalized() if m.length > 1e-6 else None
        sc = 1.0
        if taper:
            u = run / total
            sc = taper[0] + (taper[1] - taper[0]) * u
        ring = []
        for j in range(segs):
            a = 2 * math.pi * j / segs
            off = s * (math.cos(a) * radius * sc) + nrm * (math.sin(a) * radius2 * sc)
            if miter is not None:
                off = off + miter * off.dot(miter) * (k - 1.0)
            ring.append(bm.verts.new(p + off))
        rings.append(ring)
    for i in range(len(rings) - 1):
        A, B = rings[i], rings[i + 1]
        for j in range(segs):
            jj = (j + 1) % segs
            bm.faces.new((A[j], A[jj], B[jj], B[j]))
    if caps:
        bm.faces.new(rings[0])
        bm.faces.new(list(reversed(rings[-1])))
    obj = _finish(name, bm, mat, color, loc, (0, 0, 0), parent)
    return mesh.finalize(obj, bevel=bevel, sharp_deg=50)


def rounded_prism(name, profile, width, round_r=0.06, round_segs=3, taper=None,
                  mat='M_CarPaint', color='paint.sedan', loc=(0, 0, 0), bevel=0.012,
                  parent=None, finalize=True, cuts=(), round_only=None):
    """Side profile [(y, z), ...] (counter-clockwise seen from +X) extruded
    across X to `width`, with the outline edges (where the sides meet the
    top/front/back) rounded by `round_r` in `round_segs` segments — a soft,
    toy-like slab. taper=(z0, z1, k) narrows the width linearly above z0 so
    that it is k x width at z1 (tumblehome / greenhouse); the sides stay
    planar because the taper is linear in z. `cuts` = heights of extra
    horizontal edge loops across the flat sides: big concave side faces
    otherwise triangulate into long slivers that smear the vertex AO.
    `round_only` = iterable of profile edge indices to round (edge i joins
    point i and i+1); default all. Leave concave notches such as wheel
    arches out — rounding tight concave corners makes spikes."""
    bm = bmesh.new()
    h = width / 2.0

    def hw(z):
        if not taper:
            return h
        z0, z1, k = taper
        u = (z - z0) / (z1 - z0) if z1 != z0 else 0.0  # linear (no clamp) keeps sides planar
        return h * (1.0 + (k - 1.0) * u)

    L = [bm.verts.new((hw(z), y, z)) for y, z in profile]
    R = [bm.verts.new((-hw(z), y, z)) for y, z in profile]
    n = len(profile)
    bm.faces.new(L)
    bm.faces.new(list(reversed(R)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((L[j], L[i], R[i], R[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if round_r > 0:
        idx = range(n) if round_only is None else round_only
        outline = []
        for i in idx:
            j = (i + 1) % n
            for side in (L, R):
                e = bm.edges.get((side[i], side[j]))
                if e is not None:
                    outline.append(e)
        bmesh.ops.bevel(bm, geom=outline, offset=round_r, offset_type='OFFSET', segments=round_segs,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
    for z in cuts:
        bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), dist=1e-5,
                               plane_co=(0, 0, z), plane_no=(0, 0, 1))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4 and not _convex(f)])
    obj = _finish(name, bm, mat, color, loc, (0, 0, 0), parent, recalc=True)
    if finalize:
        mesh.finalize(obj, bevel=bevel, sharp_deg=40)
    return obj


def _convex(f):
    n = f.normal
    vs = [v.co for v in f.verts]
    m = len(vs)
    for i in range(m):
        a, b, c = vs[i - 1], vs[i], vs[(i + 1) % m]
        if (b - a).cross(c - b).dot(n) < -1e-9:
            return False
    return True


def _newell(poly):
    n = V((0, 0, 0))
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        n.x += (a.y - b.y) * (a.z + b.z)
        n.y += (a.z - b.z) * (a.x + b.x)
        n.z += (a.x - b.x) * (a.y + b.y)
    return n.normalized()


def inset_poly(poly, d):
    """Shrink a planar convex polygon (3D points, CCW seen from its front) by
    `d` metres perpendicular to every edge."""
    poly = [V(p) for p in poly]
    n = _newell(poly)
    m = len(poly)
    lines = []
    for i in range(m):
        a, b = poly[i], poly[(i + 1) % m]
        e = (b - a).normalized()
        inward = n.cross(e)
        lines.append((a + inward * d, e))
    out = []
    for i in range(m):
        p1, e1 = lines[i - 1]
        p2, e2 = lines[i]
        # intersect p1 + s e1 and p2 + t e2 within the plane
        w = p2 - p1
        c = e1.cross(e2)
        if c.length < 1e-8:
            out.append(p2)
            continue
        s = w.cross(e2).dot(c) / c.length_squared
        out.append(p1 + e1 * s)
    return out


def panel(name, poly, thickness=0.02, inset=0.0, proud=0.01, mat='M_Glass', color='glass.day',
          bevel=0.004, parent=None):
    """Slab on a planar convex polygon `poly` (world points, CCW seen from the
    outside). The face is shrunk by `inset` and sits `proud` metres in front of
    the polygon's plane; the slab is `thickness` deep (so it sinks into the
    surface behind it — nothing is paper-thin)."""
    poly = [V(p) for p in poly]
    n = _newell(poly)
    if inset:
        poly = inset_poly(poly, inset)
    bm = bmesh.new()
    F = [bm.verts.new(p + n * proud) for p in poly]
    B = [bm.verts.new(p + n * (proud - thickness)) for p in poly]
    bm.faces.new(F)
    bm.faces.new(list(reversed(B)))
    m = len(poly)
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((F[i], B[i], B[j], F[j]))
    obj = _finish(name, bm, mat, color, (0, 0, 0), (0, 0, 0), parent)
    return mesh.finalize(obj, bevel=bevel, sharp_deg=40)


# ---------------------------------------------------------------- wheels
def wheel(name, radius, width, loc, *, segs=24, style='hubcap', rim_ratio=0.62, spokes=5,
          outer=1, tyre_color='rubber', rim_mat='M_Metal', rim_color='metal.aluminium',
          hub_color='metal.steel', spoke_mat=None, spoke_color=None, hub_scale=1.0, parent=None, ao=True):
    """Tyre + rim as one object with its ORIGIN AT THE AXLE (spins about local
    X; +angle about +X = rolling forward toward -Y).

    style: 'hubcap' (car: dished cap + 5 lug nuts on the `outer` side, +1 = +X)
           'spokes' (bike: rim + `spokes` chunky mag spokes + hub, both sides)
           'disc'   (flat disc with `spokes` dark recesses so the spin reads)
    `segs` sets the silhouette smoothness of the tyre (24-32 is plenty)."""
    w = width / 2.0
    R = radius
    Rb = R * rim_ratio
    hgt = R - Rb
    o = 1 if outer >= 0 else -1
    parts = []
    # tyre: chunky rounded section; the closing edge at r=Rb is the rim band
    if style == 'hubcap':   # the hubcap covers the rim: cheaper 6-point section
        prof = [(-0.86 * w, Rb), (-1.0 * w, Rb + 0.5 * hgt), (-0.62 * w, R),
                (0.62 * w, R), (1.0 * w, Rb + 0.5 * hgt), (0.86 * w, Rb)]
        rim_edges = {5: 1}
    else:  # (edges 0 and 6 are the metal rim lips, 7 the rim band)
        prof = [(-0.80 * w, Rb), (-0.95 * w, Rb + 0.14 * hgt), (-1.0 * w, Rb + 0.55 * hgt), (-0.62 * w, R),
                (0.62 * w, R), (1.0 * w, Rb + 0.55 * hgt), (0.95 * w, Rb + 0.14 * hgt), (0.80 * w, Rb)]
        rim_edges = {0: 1, 6: 1, 7: 1}
    tyre = lathe(f'{name}_tyre', prof, segs=segs, closed=True, mat='M_Base', color=tyre_color,
                 part_mats={i: (rim_mat, rim_color) for i in rim_edges})
    mesh.finalize(tyre, bevel=0, sharp_deg=75)
    parts.append(tyre)
    if style == 'hubcap':
        # dished cap: rim lip -> dish -> raised centre boss (closed section)
        cap = [(o * 0.74 * w, Rb * 1.02), (o * 0.86 * w, Rb * 0.55), (o * 1.0 * w, Rb * 0.24),
               (o * 1.0 * w, 0.004)]
        hub = lathe(f'{name}_hub', cap + [(-o * 0.4 * w, 0.004)],
                    segs=max(10, segs * 2 // 3), mat=rim_mat, color=rim_color, closed=True)
        mesh.finalize(hub, bevel=0, sharp_deg=50)
        parts.append(hub)
        for k in range(spokes):
            a = 2 * math.pi * (k + 0.5) / spokes
            r = Rb * 0.56
            nut = mesh.cyl(f'{name}_nut{k}', Rb * 0.075, 0.03, (o * 0.86 * w, r * math.cos(a), r * math.sin(a)),
                           mat='M_Base', color=hub_color, segs=5, rot=(0, 90, 0))
            mesh.finalize(nut, bevel=0)
            parts.append(nut)
    elif style in ('spokes', 'disc'):
        hub = mesh.cyl(f'{name}_hub', Rb * 0.22 * hub_scale, width * 0.78, (0, 0, 0), mat='M_Base',
                       color=hub_color, segs=10, rot=(0, 90, 0))
        mesh.finalize(hub, bevel=0)
        parts.append(hub)
        sm = spoke_mat or rim_mat
        sc = spoke_color or rim_color
        if style == 'spokes':
            for k in range(spokes):
                a = 2 * math.pi * k / spokes
                r0, r1 = Rb * 0.18, Rb + 0.01
                mid = (r0 + r1) / 2
                sp = mesh.box(f'{name}_spoke{k}', (width * 0.34, Rb * 0.20, r1 - r0),
                              (0, mid * math.cos(a), mid * math.sin(a)), mat=sm, color=sc,
                              rot=(math.degrees(a) - 90, 0, 0))
                mesh.finalize(sp, bevel=0)
                parts.append(sp)
        else:
            disc = mesh.cyl(f'{name}_disc', Rb * 1.01, width * 0.5, (0, 0, 0), mat=sm, color=sc,
                            segs=segs, rot=(0, 90, 0))
            mesh.finalize(disc, bevel=0.008)
            parts.append(disc)
            for k in range(spokes):
                a = 2 * math.pi * k / spokes
                r = Rb * 0.6
                for sx in (-1, 1):
                    hole = mesh.cyl(f'{name}_hole{k}{sx}', Rb * 0.16, 0.01,
                                    (sx * width * 0.25, r * math.cos(a), r * math.sin(a)),
                                    mat='M_Base', color=hub_color, segs=8, rot=(0, 90, 0))
                    mesh.finalize(hole, bevel=0)
                    parts.append(hole)
    if ao:
        gb.ao.bake(parts, ground=False, dist=max(0.2, R * 0.8), strength=0.5)
    obj = join(parts, name)
    obj.location = loc
    if parent is not None:
        attach(obj, parent)
    return obj


# ---------------------------------------------------------------- car body
class CarShell:
    """Result of car_body(): .body, .cabin, .glass (list), and the cabin
    corner points used to place pillars/glass: .cabin_pts[(side, 'fb'|'ft'|'rt'|'rb')]."""


def car_body(name, profile, width, *, cabin, cabin_width, cabin_top_width, round_r=0.09,
             cabin_round=0.07, round_segs=2, body_cuts=(), body_round_only=None, mat='M_CarPaint', color='paint.sedan', glass_color='glass.dark',
             pillar=0.07, b_pillar=None, b_pillar_w=0.07):
    """Body from a side profile + a tapered greenhouse.

    profile: lower body outline [(y, z), ...], CCW seen from +X (front at -Y),
             including wheel-arch notches and the belt line on top.
    cabin:   (y_ws_bottom, y_ws_top, y_rw_top, y_rw_bottom, z_belt, z_roof) —
             windscreen base/top and rear-window top/base along Y.
    cabin_width / cabin_top_width: greenhouse width at the belt and at the roof
             (top narrower = tumblehome).
    pillar:  pillar width left around the windows; b_pillar: Y of the B pillar
             (splits the side glass into front/rear door windows).
    Returns a CarShell with finalized objects (body, cabin, glass list)."""
    out = CarShell()
    out.body = rounded_prism(f'{name}_body', profile, width, round_r=round_r, round_segs=round_segs, mat=mat,
                             color=color, cuts=body_cuts, round_only=body_round_only)
    yf, ywt, yrt, yrb, zb, zr = cabin
    k = cabin_top_width / cabin_width
    sink = 0.04  # cabin sinks into the body so the rounded body edge never shows a gap
    cprof = [(yf, zb - sink), (yf, zb), (ywt, zr), (yrt, zr), (yrb, zb), (yrb, zb - sink)][::-1]
    out.cabin = rounded_prism(f'{name}_cabin', cprof, cabin_width, round_r=cabin_round, round_segs=2,
                              taper=(zb, zr, k), mat=mat, color=color)
    hw0, hw1 = cabin_width / 2, cabin_top_width / 2
    out.glass = []
    # side windows: the cabin side polygon, shrunk by the pillar width
    for sx, sd in ((1, 'L'), (-1, 'R')):
        P = lambda y, z: V((sx * (hw0 + (hw1 - hw0) * (z - zb) / (zr - zb)), y, z))
        zt = zr - cabin_round * 0.6
        zbot = zb + 0.03
        yft = ywt + (yf - ywt) * (zt - zr) / (zb - zr)  # windscreen line at zt
        yrt2 = yrt + (yrb - yrt) * (zt - zr) / (zb - zr)
        yfb = ywt + (yf - ywt) * (zbot - zr) / (zb - zr)
        yrb2 = yrt + (yrb - yrt) * (zbot - zr) / (zb - zr)
        quads = []
        if b_pillar is None:
            quads.append([P(yfb, zbot), P(yrb2, zbot), P(yrt2, zt), P(yft, zt)])
        else:
            bp0, bp1 = b_pillar - b_pillar_w / 2, b_pillar + b_pillar_w / 2
            quads.append([P(yfb, zbot), P(bp0, zbot), P(bp0, zt), P(yft, zt)])
            quads.append([P(bp1, zbot), P(yrb2, zbot), P(yrt2, zt), P(bp1, zt)])
        for qi, q in enumerate(quads):
            # orient CCW seen from outside (+x normal for L)
            nrm = _newell([V(p) for p in q])
            if nrm.x * sx < 0:
                q = list(reversed(q))
            out.glass.append(panel(f'{name}_glass_{sd}{qi}', q, thickness=0.03, inset=pillar * 0.5,
                                   proud=0.008, mat='M_Glass', color=glass_color, bevel=0))
    # windscreen + rear window
    for tag, (ya, yb) in (('front', (yf, ywt)), ('rear', (yrb, yrt))):
        z0, z1 = zb + 0.02, zr - 0.02
        ty = lambda z: ya + (yb - ya) * (z - zb) / (zr - zb)
        hwz = lambda z: hw0 + (hw1 - hw0) * (z - zb) / (zr - zb)
        q = [V((hwz(z0), ty(z0), z0)), V((-hwz(z0), ty(z0), z0)), V((-hwz(z1), ty(z1), z1)), V((hwz(z1), ty(z1), z1))]
        nrm = _newell(q)
        want = -1 if tag == 'front' else 1
        if nrm.y * want < 0:
            q = list(reversed(q))
        out.glass.append(panel(f'{name}_glass_{tag}', q, thickness=0.03, inset=pillar,
                               proud=0.008, mat='M_Glass', color=glass_color, bevel=0))
    return out


# ---------------------------------------------------------------- small parts
def light(name, size, loc, facing=-1, shape='rect', color='emit.headlight', bezel='metal.chrome',
          bezel_mat='M_Base', depth=0.05, parent=None):
    """Lamp: emissive lens (M_Emit) in a slightly larger bezel, facing -Y
    (facing=-1, headlights) or +Y (facing=+1, tail lights). `size` = (w, h).
    shape 'rect' (rounded box) or 'round'. Returns (lens, bezel) finalized."""
    w, hgt = size
    x, y, z = loc
    if shape == 'round':
        lens = mesh.cyl(f'{name}_lens', w / 2, depth, (x, y + facing * 0.012, z), mat='M_Emit', color=color,
                        segs=12, rot=(90, 0, 0))
        bz = mesh.cyl(f'{name}_bezel', w / 2 + 0.012, depth, (x, y, z), mat=bezel_mat, color=bezel,
                      segs=12, rot=(90, 0, 0))
    else:
        lens = mesh.box(f'{name}_lens', (w, depth, hgt), (x, y + facing * 0.012, z), mat='M_Emit', color=color)
        bz = mesh.box(f'{name}_bezel', (w + 0.024, depth, hgt + 0.024), (x, y, z), mat=bezel_mat, color=bezel)
    mesh.finalize(lens, bevel=min(0.012, hgt * 0.25))
    mesh.finalize(bz, bevel=0)
    if parent is not None:
        attach(lens, parent)
        attach(bz, parent)
    return lens, bz


def bumper(name, width, y, z, height=0.14, depth=0.12, wrap=0.22, corner=0.12, facing=-1,
           mat='M_Base', color='metal.aluminium'):
    """Wrap-around bumper bar across the car end at `y` (facing=-1 front,
    +1 rear), returning `wrap` metres down each side. Oval section
    depth x height, filleted corners."""
    hw = width / 2
    back = -facing * wrap
    pts = [(hw, y + back, z), (hw, y, z), (-hw, y, z), (-hw, y + back, z)]
    return tube(name, pts, depth / 2, mat=mat, color=color, segs=8, radius2=height / 2,
                side=(0, 1, 0), fillet=corner, fillet_steps=2, bevel=0.0)


def mirror(name, side, loc, mat='M_CarPaint', color='paint.sedan'):
    """Wing mirror at the base of the A pillar: stalk + rounded housing +
    glass face pointing back. side=+1 left (+X), -1 right."""
    x, y, z = loc
    stalk = mesh.box(f'{name}_stalk', (0.10, 0.04, 0.03), (x + side * 0.05, y, z), mat=mat, color=color)
    house = mesh.box(f'{name}_house', (0.13, 0.07, 0.09), (x + side * 0.12, y, z + 0.02), mat=mat, color=color)
    glass = mesh.box(f'{name}_glass', (0.10, 0.02, 0.065), (x + side * 0.12, y + 0.03, z + 0.02),
                     mat='M_Glass', color='glass.day')
    mesh.finalize(stalk, bevel=0)
    mesh.finalize(house, bevel=0.025)
    mesh.finalize(glass, bevel=0)
    return [stalk, house, glass]


def plate(name, loc, facing=-1, size=(0.32, 0.11), color='trim.white', frame='metal.steel'):
    """Licence plate with a dark frame and two 'character' stripes, on a car
    end facing -Y (front) or +Y (rear)."""
    x, y, z = loc
    w, hgt = size
    fr = mesh.box(f'{name}_frame', (w + 0.03, 0.03, hgt + 0.03), (x, y, z), mat='M_Base', color=frame)
    pl = mesh.box(f'{name}_plate', (w, 0.03, hgt), (x, y + facing * 0.008, z), mat='M_Base', color=color)
    tx = mesh.box(f'{name}_text', (w * 0.7, 0.03, hgt * 0.35), (x, y + facing * 0.012, z), mat='M_Base',
                  color='trim.navy')
    for o in (fr, pl, tx):
        mesh.finalize(o, bevel=0)
    return [fr, pl, tx]


def handle(name, loc, side, color='metal.aluminium', mat='M_Base'):
    """Door handle on a car side (side=+1 left, -1 right)."""
    x, y, z = loc
    h = mesh.box(name, (0.04, 0.16, 0.035), (x + side * 0.012, y, z), mat=mat, color=color)
    return mesh.finalize(h, bevel=0)


def seam(name, x, y, z0, z1, color='ink', thick=0.03, width=0.008):
    """Thin dark seam strip (door gap) standing 4 mm proud of a car side at
    |x|, running vertically at `y` from z0 to z1."""
    s = mesh.box(name, (thick, width, z1 - z0), (x, y, (z0 + z1) / 2), mat='M_Base', color=color)
    return mesh.finalize(s, bevel=0)

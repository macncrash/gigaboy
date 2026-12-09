"""kit_house — parametric house pieces shared by every house asset.

    from gb import kit_house as K

Conventions (see docs/overhaul/STYLE.md):
- World: 1 unit = 1 m, +Z up, the house faces -Y, origin on the front lot line.
- Every function builds its geometry directly in world space, finalises each
  piece (bevel + normals) and returns a flat ``list`` of objects. Collect the
  lists, call ``K.bake_ao(parts)`` once, then ``mesh.join(parts, 'lod0')``.
- Wall-mounted pieces (window, door, bay_window, chimney, lamp...) take
  ``at`` = a point ON THE WALL LINE (x, y, z) and ``face`` = which way the wall
  faces: 'front' (-Y), 'back' (+Y), 'left' (-X), 'right' (+X) or an angle in
  degrees. Internally they are modelled in a "front" frame: local x runs to
  the viewer's right, local -y points out of the wall, z is up.
- ``lod=1`` on any piece returns a much cheaper version with the same
  silhouette and colour blocking (no small trim, no mullions, no bevels).
- Paint slots: walls -> ``SIDING`` (M_Siding, paint A); trims, columns,
  frames -> ``TRIM`` (M_Trim, paint B). Override per call with ``mat=``/``color=``.

Pieces: siding_bands, foundation, trim_ring, corner_boards, gable_roof,
hip_roof, gable_siding, window, bay_window, door, lamp, plaque, chimney,
porch, stoop, dormer.  Low-level helpers: box, cyl, poly, frame.
"""
import math
import bmesh
from mathutils import Matrix, Vector
import gb
from gb import mesh

FACES = {'front': 0.0, 'right': 90.0, 'back': 180.0, 'left': -90.0}
LIP = 0.025          # lap-siding kick-out; wall-mounted parts sit proud of this
SIDING = ('M_Siding', 'siding.sage')
TRIM = ('M_Trim', 'trim.white')
ROOF = ('M_Roof', 'roof.brown')
BRICK = ('M_Brick', 'masonry.brick')
GLASS = ('M_Glass', 'glass.day')
CONCRETE = ('M_Base', 'concrete.foundation')
DECK = ('M_Base', 'wood.deck')
I4 = Matrix.Identity(4)


# --------------------------------------------------------------------------
# low level
# --------------------------------------------------------------------------
def frame(at=(0, 0, 0), face=0.0):
    """Matrix from the local "front" frame to world (rotation about Z)."""
    if isinstance(face, str):
        face = FACES[face]
    return Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(face), 4, 'Z')


def _drop(obj, open_dirs):
    """Delete faces whose (object-local) normal points along any of
    open_dirs ('+x', '-y', ...). Hidden faces cost triangles for nothing."""
    if not open_dirs:
        return
    vec = {'+x': (1, 0, 0), '-x': (-1, 0, 0), '+y': (0, 1, 0), '-y': (0, -1, 0), '+z': (0, 0, 1), '-z': (0, 0, -1)}
    dirs = [Vector(vec[d]) for d in open_dirs]
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    kill = [f for f in bm.faces if any(f.normal.dot(d) > 0.95 for d in dirs)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(obj.data)
    bm.free()


def _place(obj, M, bevel, sharp=35.0):
    obj.data.transform(M @ obj.matrix_basis)
    obj.matrix_basis = I4.copy()
    mesh.finalize(obj, bevel=bevel, sharp_deg=sharp)
    return obj


def box(name, size, loc, M=I4, mc=TRIM, bevel=0.0, rot=(0, 0, 0), open=()):
    """Box of `size` centred at `loc` in the frame M. `open` drops faces in
    box-local directions, e.g. ('+y',) for the hidden back of wall trim."""
    o = mesh.box(name, size, loc, mat=mc[0], color=mc[1], rot=rot)
    _drop(o, open)
    return _place(o, M, bevel)


def cyl(name, r, depth, loc, M=I4, mc=TRIM, bevel=0.0, segs=8, rot=(0, 0, 0), r_top=None, open=()):
    o = mesh.cyl(name, r, depth, loc, mat=mc[0], color=mc[1], segs=segs, rot=rot, radius_top=r_top)
    _drop(o, open)
    return _place(o, M, bevel)


def prism(name, profile, depth, loc, M=I4, mc=TRIM, bevel=0.0, axis='Y', rot=(0, 0, 0)):
    o = mesh.prism(name, profile, depth, loc, mat=mc[0], color=mc[1], axis=axis, rot=rot)
    return _place(o, M, bevel)


def poly(name, verts, faces, M=I4, mc=TRIM, bevel=0.0, sharp=35.0, fix_normals=False):
    """Arbitrary mesh from verts/faces (outward winding), placed with M."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    if fix_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh._new_object(name, bm, mc[0], mc[1])
    return _place(o, M, bevel, sharp)


def tris(parts):
    return sum(mesh.tri_count(o) for o in parts if o.type == 'MESH')


def tag_materials():
    """Work-around: the optimiser's dedup() merges library materials with
    identical settings (M_Brick/M_Roof/M_Wood all export the same), which
    renames them in the GLB. A name tag in the material extras keeps them
    distinct."""
    for m in gb.materials._cache.values():
        m['gb_name'] = m.name


def bake_ao(parts, siding=(), strength=0.55, dist=1.4, crease=0.45):
    """AO for one LOD's parts. `siding` objects get a second short-range
    pass so the lap boards read as lines (dark under each lip). Also calls
    tag_materials()."""
    tag_materials()
    gb.ao.bake(parts, rays=48, dist=dist, strength=strength)
    if siding and crease:
        gb.ao.bake(list(siding), rays=24, dist=0.14, strength=crease, ground=False)


# --------------------------------------------------------------------------
# walls
# --------------------------------------------------------------------------
def siding_bands(name, x0, x1, y0, y1, z0, z1, board=0.2, lip=LIP, mc=SIDING, lod=0):
    """Closed lap-sided wall ring around the rectangle [x0,x1]x[y0,y1] from
    z0 to z1 (open top/bottom). The wall line is the rectangle; each board
    kicks out by `lip` at its bottom edge. lod=1: one plain ring."""
    rect = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]   # CCW from above

    def ring(z, off):
        return [(x + (off if x == x1 else -off), y + (off if y == y1 else -off), z) for x, y in rect]

    verts, faces = [], []

    def add(pts):
        verts.extend(pts)
        return list(range(len(verts) - 4, len(verts)))

    def band(lo, hi):          # lo/hi = 4 vert indices each, CCW
        for i in range(4):
            j = (i + 1) % 4
            faces.append((lo[i], lo[j], hi[j], hi[i]))

    if lod:
        band(add(ring(z0, 0)), add(ring(z1, 0)))
        return [poly(name, verts, faces, mc=mc)]
    n = max(1, round((z1 - z0) / board))
    b = (z1 - z0) / n
    inner = add(ring(z0, 0))
    for k in range(n):
        z = z0 + k * b
        outer = add(ring(z, lip))
        band(inner, outer)                       # lip, faces down
        inner = add(ring(z + b, 0))
        band(outer, inner)                       # sloped board face
    return [poly(name, verts, faces, mc=mc, sharp=30)]


def gable_siding(name, M, hw, zb, height, board=0.26, lip=LIP, mc=SIDING, lod=0):
    """Shingle/lap bands filling a gable triangle (base half-width hw at z=zb,
    apex at zb+height) on the plane of frame M (front frame, faces -y)."""
    if lod:
        prof = [(-hw, zb), (hw, zb), (0, zb + height)]
        return [prism(name, prof, 0.04, (0, 0.02, 0), M, mc, axis='Y')]
    n = max(1, int(height * 0.92 / board))
    verts, faces = [], []

    def hwz(z):
        return max(0.02, hw * (1 - (z - zb) / height))

    def pair(z, y):
        w = hwz(z)
        verts.extend([(-w, y, z), (w, y, z)])
        return len(verts) - 2, len(verts) - 1

    il, ir = pair(zb, 0)
    for k in range(n):
        z = zb + k * board
        ol, orr = pair(z, -lip)
        faces.append((il, ir, orr, ol))
        z2 = zb + (k + 1) * board if k < n - 1 else zb + height * 0.97
        il, ir = pair(z2, 0)
        faces.append((ol, orr, ir, il))
    return [poly(name, verts, faces, M, mc, sharp=30)]


def foundation(name, x0, x1, y0, y1, height=0.42, out=0.05, mc=CONCRETE, lod=0):
    """Plinth around the footprint, `out` proud of the wall line."""
    return trim_ring(name, x0, x1, y0, y1, 0.0, height, out, mc, bevel=0 if lod else 0.02, bottom=False)


def trim_ring(name, x0, x1, y0, y1, z0, z1, out=0.04, mc=TRIM, bevel=0.012, bottom=True):
    """Horizontal band (water table, frieze, belt course) wrapped around a
    rectangle, `out` proud of the wall line. Hidden inner faces omitted."""
    r = [(x0 - out, y0 - out), (x1 + out, y0 - out), (x1 + out, y1 + out), (x0 - out, y1 + out)]
    ri = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    v = [(x, y, z0) for x, y in r] + [(x, y, z1) for x, y in r] + [(x, y, z1) for x, y in ri] + [(x, y, z0) for x, y in ri]
    f = []
    for i in range(4):
        j = (i + 1) % 4
        f.append((i, j, 4 + j, 4 + i))            # outer side
        f.append((4 + i, 4 + j, 8 + j, 8 + i))    # top
        if bottom:
            f.append((12 + i, 12 + j, j, i))      # bottom
    return [poly(name, v, f, mc=mc, bevel=bevel)]


def corner_boards(name, x0, x1, y0, y1, z0, z1, w=0.15, out=0.045, mc=TRIM, lod=0):
    """Vertical corner boards at the four corners of a footprint."""
    parts = []
    s = w + out
    for i, (x, y, sx, sy) in enumerate(((x0, y0, -1, -1), (x1, y0, 1, -1), (x1, y1, 1, 1), (x0, y1, -1, 1))):
        c = (x + sx * (out - s / 2), y + sy * (out - s / 2), (z0 + z1) / 2)
        parts.append(box(f'{name}_{i}', (s, s, z1 - z0), c, mc=mc, bevel=0 if lod else 0.012,
                         open=('-z', '+z') if lod else ('-z',)))
    return parts


# --------------------------------------------------------------------------
# roofs
# --------------------------------------------------------------------------
def gable_roof(name, x0, x1, y0, y1, eave_z, ridge_z, axis='Y', eave=0.55, rake=0.4, thick=0.14,
               mc=ROOF, trim=TRIM, siding=SIDING, ends=('lo', 'hi'), fill=True, tails=0.7,
               brackets=True, vent=True, skip=(), base=None, lod=0):
    """Gable roof over the rectangle [x0,x1]x[y0,y1].

    axis      'Y': ridge runs along Y, gable ends at y0 ('lo') and y1 ('hi');
              'X': ridge along X, gable ends at x0 ('lo') and x1 ('hi').
    eave_z    height of the roof underside at the wall line (wall plate).
    ridge_z   height of the roof top at the ridge.
    eave/rake overhang past the eave walls / past the gable walls.
    ends      which gable ends get barge boards, gable siding, vent, brackets
              (omit an end that butts into another wall).
    fill      fill the gable triangles with shingle bands + frieze board.
    tails     exposed rafter-tail spacing under the eaves (0 = soffit only).
    skip      [(a, b) or (a, b, side), ...] ranges along the ridge axis with
              no rafter tails (chimneys); side = +1 / -1 limits it to the
              +X / -X eave (canonical frame).
    base      optional extra world matrix applied to everything (dormers).
    Returns the parts list."""
    if axis == 'Y':
        c = ((x0 + x1) / 2, 0.0)
        hw, a, b = (x1 - x0) / 2, y0, y1
        M = Matrix.Translation((c[0], 0, 0))
    else:
        hw, a, b = (y1 - y0) / 2, x0, x1
        M = Matrix.Translation((0, (y0 + y1) / 2, 0)) @ Matrix.Rotation(math.radians(-90), 4, 'Z')
    if base is not None:
        M = base @ M
    # canonical frame: ridge along local +Y from a to b, slopes face +-X
    tv = thick
    s = (ridge_z - tv - eave_z) / hw
    ang = math.atan(s)
    W = hw + eave
    ya, yb = a - rake, b + rake
    L = yb - ya
    ym = (ya + yb) / 2

    def ztop(x):
        return ridge_z - s * abs(x)

    parts = []
    for sd in (1, -1):
        prof = [(0, ridge_z), (0, ridge_z - tv), (sd * W, ztop(W) - tv), (sd * W, ztop(W))]
        if sd < 0:
            prof = prof[::-1]
        parts.append(prism(f'{name}_slab{"R" if sd > 0 else "L"}', prof, L, (0, ym, 0), M, mc,
                           bevel=0 if lod else 0.025))
    # ends: gable triangles (always, they close the house) + trim (lod0)
    for end in ('lo', 'hi'):
        yw = a if end == 'lo' else b
        F = M @ frame((0, yw, 0), 0 if end == 'lo' else 180)
        if end not in ends:
            continue
        parts += gable_siding(f'{name}_gable_{end}', F, hw, eave_z, (ridge_z - tv) - eave_z, mc=siding,
                              lod=lod or not fill)
        ye = ya if end == 'lo' else yb
        dy = -1 if end == 'lo' else 1
        # barge boards
        bh = 0.26
        for sd in (1, -1):
            Lb = math.hypot(W, s * W) + 0.02
            xm = sd * W / 2
            nrm = Vector((sd * math.sin(ang), 0, math.cos(ang)))
            ctr = Vector((xm, ye + dy * 0.035, ztop(xm))) + nrm * (0.03 - bh / 2)
            parts.append(box(f'{name}_barge_{end}{sd}', (Lb, 0.07, bh), tuple(ctr), M, trim,
                             bevel=0 if lod else 0.015, rot=(0, sd * math.degrees(ang), 0)))
        if lod:
            continue
        # frieze board at the plate line
        parts.append(box(f'{name}_frieze_{end}', (2 * hw + 0.1, 0.06, 0.2), (0, yw + dy * (LIP + 0.03), eave_z + 0.02),
                         M, trim, bevel=0.012, open=('+y',) if dy < 0 else ('-y',)))
        if vent:
            vz = eave_z + (ridge_z - eave_z) * 0.52
            F2 = M @ frame((0, yw, vz), 0 if end == 'lo' else 180)
            parts += _vent(f'{name}_vent_{end}', F2, 0.62, 0.42)
        if brackets:
            for k, xb in enumerate((-hw * 0.62, 0.0, hw * 0.62)):
                zt = ztop(xb) - tv
                # purlin end through the gable out to the barge board
                parts.append(box(f'{name}_purlin_{end}{k}', (0.11, rake + 0.05, 0.15),
                                 (xb, yw + dy * (rake + 0.05) / 2, zt - 0.075), M, trim,
                                 open=('+y',) if dy < 0 else ('-y',)))
                if xb:
                    # diagonal knee brace from the wall to the purlin
                    lb = (rake - 0.05) * 1.414
                    parts.append(box(f'{name}_brace_{end}{k}', (0.08, lb, 0.08),
                                     (xb, yw + dy * (rake - 0.05) / 2, zt - 0.15 - (rake - 0.05) / 2), M, trim,
                                     rot=(dy * 45, 0, 0)))
    if lod:
        return parts
    # ridge cap
    parts.append(box(f'{name}_ridge', (0.15, L + 0.04, 0.15), (0, ym, ridge_z - 0.045), M, mc,
                     bevel=0.02, rot=(0, 45, 0), open=()))
    # soffits + rafter tails under both eaves
    for sd in (1, -1):
        xw, xe = sd * hw, sd * (W - 0.02)
        zs = ztop(hw) - tv
        sl = math.hypot(eave, s * eave)
        ctr = Vector(((xw + xe) / 2, (a + b) / 2, (zs + ztop(W) - tv) / 2 - 0.012))
        parts.append(box(f'{name}_soffit{sd}', (sl, b - a + 2 * rake - 0.1, 0.02), tuple(ctr), M, trim,
                         rot=(0, sd * math.degrees(ang), 0), open=('+z',)))
        if tails:
            n = max(1, round((b - a - 0.2) / tails))
            step = (b - a - 0.2) / n
            ext = eave + 0.06
            tl = math.hypot(ext, s * ext)
            for i in range(n + 1):
                y = a + 0.1 + i * step
                if any(k[0] <= y <= k[1] and (len(k) < 3 or k[2] == sd) for k in skip):
                    continue
                xm = sd * (hw + ext / 2)
                tc = Vector((xm, y, ztop(xm) - tv - 0.085))
                parts.append(box(f'{name}_tail{sd}_{i}', (tl, 0.07, 0.13), tuple(tc), M, trim,
                                 rot=(0, sd * math.degrees(ang), 0), open=('+z', '-x' if sd > 0 else '+x')))
    return parts


def _vent(name, F, w, h):
    """Louvred attic vent (trim frame + three dark slats)."""
    p = [box(f'{name}_frame', (w + 0.14, 0.05, h + 0.14), (0, -LIP - 0.025, 0), F, TRIM, bevel=0.012, open=('+y',)),
         box(f'{name}_back', (w, 0.02, h), (0, -LIP - 0.045, 0), F, ('M_Base', 'glass.dark'), open=('+y',))]
    for i in range(3):
        z = -h / 2 + h * (i + 0.5) / 3
        p.append(box(f'{name}_slat{i}', (w, 0.03, 0.05), (0, -LIP - 0.06, z), F, TRIM, rot=(-35, 0, 0), open=('+y',)))
    return p


def hip_roof(name, x0, x1, y0, y1, eave_z, ridge_z, eave=0.45, thick=0.12, mc=ROOF, trim=TRIM, lod=0):
    """Hip roof over a rectangle; the ridge runs along the long side. The
    fascia (trim) wraps the eave edge."""
    hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    short = min(hx, hy)
    s = (ridge_z - thick - eave_z) / short
    zt = ridge_z - s * (short + eave)          # top surface at the eave edge
    rx, ry = (hx - short, 0) if hx >= hy else (0, hy - short)
    ex, ey = hx + eave, hy + eave
    v = [(cx - ex, cy - ey, zt), (cx + ex, cy - ey, zt), (cx + ex, cy + ey, zt), (cx - ex, cy + ey, zt),
         (cx - ex, cy - ey, zt - thick), (cx + ex, cy - ey, zt - thick), (cx + ex, cy + ey, zt - thick), (cx - ex, cy + ey, zt - thick),
         (cx - rx, cy - ry, ridge_z), (cx + rx, cy + ry, ridge_z)]
    if hx >= hy:   # ridge along X: 8 = -x end, 9 = +x end
        f = [(0, 1, 9, 8), (2, 3, 8, 9), (1, 2, 9), (3, 0, 8)]
    else:          # ridge along Y: 8 = -y end, 9 = +y end
        f = [(0, 1, 8), (1, 2, 9, 8), (2, 3, 9), (3, 0, 8, 9)]
    f += [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3), (7, 6, 5, 4)]
    parts = [poly(name, v, f, mc=mc, bevel=0 if lod else 0.02, fix_normals=True)]
    if not lod:
        parts += trim_ring(f'{name}_fascia', cx - ex + 0.01, cx + ex - 0.01, cy - ey + 0.01, cy + ey - 0.01,
                           zt - thick - 0.06, zt - 0.03, 0.02, trim, bevel=0.01)
    return parts


# --------------------------------------------------------------------------
# openings
# --------------------------------------------------------------------------
def window(name, at, face, w=0.9, h=1.5, upper=3, meeting=0.62, mc=TRIM, glass=GLASS, lod=0):
    """Double-hung craftsman window. `at` = wall-line point under the centre
    of the glass at sill height (top of the sill). `upper` vertical muntins
    in the top sash (3 -> the classic 4-over-1), `meeting` = rail height as a
    fraction of h (0 = picture window). Returns parts (glass included)."""
    F = frame(at, face)
    c = 0.1                      # casing width
    yo = -LIP                    # wall surface incl. siding lip
    if lod:
        return [box(f'{name}_case', (w + 2 * c, 0.04, h + 0.16), (0, yo - 0.02, h / 2 + 0.03), F, mc, open=('+y', '-z')),
                box(f'{name}_glass', (w, 0.04, h), (0, yo - 0.04, h / 2), F, glass, open=('+y', '-x', '+x', '-z', '+z'))]
    p = [box(f'{name}_glass', (w + 0.02, 0.02, h + 0.02), (0, yo - 0.01, h / 2), F, glass,
             open=('+y', '-x', '+x', '-z', '+z'))]
    for sd in (-1, 1):
        p.append(box(f'{name}_jamb{sd}', (c, 0.05, h), (sd * (w + c) / 2, yo - 0.025, h / 2), F, mc,
                     open=('+y', '-z', '+z')))
    p.append(box(f'{name}_head', (w + 2 * c + 0.06, 0.06, 0.16), (0, yo - 0.03, h + 0.08), F, mc, open=('+y', '+z')))
    p.append(box(f'{name}_cap', (w + 2 * c + 0.12, 0.09, 0.04), (0, yo - 0.045, h + 0.18), F, mc, open=('+y',)))
    p.append(box(f'{name}_sill', (w + 2 * c + 0.1, 0.1, 0.05), (0, yo - 0.05, -0.025), F, mc, open=('+y',)))
    p.append(box(f'{name}_apron', (w + 2 * c - 0.04, 0.035, 0.12), (0, yo - 0.0175, -0.11), F, mc, open=('+y', '+z')))
    if meeting:
        zm = h * meeting
        p.append(box(f'{name}_rail', (w, 0.04, 0.05), (0, yo - 0.03, zm), F, mc, open=('+y',)))
        for i in range(upper):
            x = -w / 2 + w * (i + 1) / (upper + 1)
            p.append(box(f'{name}_munt{i}', (0.035, 0.03, h - zm - 0.02), (x, yo - 0.025, (zm + h) / 2), F, mc,
                         open=('+y', '+z', '-z')))
    return p


def door(name, at, face, w=0.95, h=2.1, color='door.red', lites=3, mc=TRIM, glass=GLASS, lod=0):
    """Craftsman front door: slab with a row of glass lites over a dentil
    shelf and two raised panels, casing with a capped head, brass knob.
    `at` = wall-line point at the centre of the threshold."""
    F = frame(at, face)
    yo = -LIP
    dm = ('M_Base', color)
    c = 0.12
    if lod:
        return [box(f'{name}_case', (w + 2 * c, 0.04, h + 0.16), (0, yo - 0.02, (h + 0.16) / 2), F, mc, open=('+y', '-z')),
                box(f'{name}_slab', (w, 0.06, h), (0, yo - 0.022, h / 2), F, dm, open=('+y', '-x', '+x', '-z', '+z'))]
    p = [box(f'{name}_slab', (w, 0.05, h), (0, yo + 0.01, h / 2), F, dm, bevel=0.01, open=('+y',))]
    for sd in (-1, 1):
        p.append(box(f'{name}_jamb{sd}', (c, 0.07, h), (sd * (w + c) / 2, yo - 0.035, h / 2), F, mc, open=('+y', '-z', '+z')))
    p.append(box(f'{name}_head', (w + 2 * c + 0.08, 0.08, 0.2), (0, yo - 0.04, h + 0.1), F, mc, bevel=0.012, open=('+y',)))
    p.append(box(f'{name}_cap', (w + 2 * c + 0.16, 0.11, 0.045), (0, yo - 0.055, h + 0.222), F, mc, open=('+y',)))
    # glass lites in the top third
    lw = (w - 0.16 - (lites - 1) * 0.05) / lites
    for i in range(lites):
        x = -w / 2 + 0.08 + lw / 2 + i * (lw + 0.05)
        p.append(box(f'{name}_lite{i}', (lw, 0.02, 0.36), (x, yo - 0.02, h - 0.36), F, glass, open=('+y',)))
    p.append(box(f'{name}_shelf', (w - 0.08, 0.06, 0.05), (0, yo - 0.035, h - 0.6), F, dm, bevel=0.008, open=('+y',)))
    for sd in (-1, 1):
        p.append(box(f'{name}_panel{sd}', (w / 2 - 0.16, 0.03, 0.95), (sd * w / 4, yo - 0.025, 0.66), F, dm, open=('+y',)))
    p.append(cyl(f'{name}_knob', 0.035, 0.08, (w / 2 - 0.1, yo - 0.05, 1.0), F, ('M_Base', 'door.yellow'), segs=6,
                 rot=(90, 0, 0)))
    p.append(box(f'{name}_thresh', (w + 0.1, 0.1, 0.03), (0, yo - 0.04, 0.0), F, ('M_Base', 'wood.natural'), open=('+y', '-z')))
    return p


def lamp(name, at, face, mc=TRIM, lod=0):
    """Wall lantern: `at` = wall-line point at the centre of the lamp glass
    (use it for anchor_porchlight)."""
    F = frame(at, face)
    if lod:
        return []
    return [box(f'{name}_plate', (0.12, 0.03, 0.26), (0, -LIP - 0.015, 0), F, mc, bevel=0.008, open=('+y',)),
            box(f'{name}_glass', (0.16, 0.16, 0.2), (0, -LIP - 0.14, -0.01), F, ('M_Glass', 'glass.lit'), bevel=0.01),
            box(f'{name}_arm', (0.04, 0.08, 0.04), (0, -LIP - 0.05, 0.05), F, ('M_Base', 'metal.steel')),
            cyl(f'{name}_roof', 0.14, 0.08, (0, -LIP - 0.14, 0.13), F, ('M_Base', 'metal.steel'), segs=4,
                r_top=0.03, rot=(0, 0, 45), open=('-z',))]


def plaque(name, at, face, digits=3, mc=TRIM, lod=0):
    """House-number plaque centred at `at` (wall line)."""
    if lod:
        return []
    F = frame(at, face)
    w = 0.14 + digits * 0.1
    p = [box(f'{name}_board', (w, 0.04, 0.22), (0, -LIP - 0.02, 0), F, ('M_Base', 'ink'), bevel=0.01, open=('+y',))]
    for i in range(digits):
        x = -w / 2 + 0.12 + i * 0.1
        dw = 0.022 if i == 0 else 0.06
        p.append(box(f'{name}_d{i}', (dw, 0.02, 0.13), (x, -LIP - 0.045, 0), F, ('M_Base', 'door.yellow'), open=('+y',)))
        if i:
            p.append(box(f'{name}_e{i}', (0.03, 0.022, 0.03), (x + 0.008 * (1 if i % 2 else -1), -LIP - 0.05, 0.02 * (1 if i % 2 else -1)), F,
                         ('M_Base', 'ink'), open=('+y',)))
    return p


def bay_window(name, at, face, w=2.3, depth=0.55, sill=0.95, h=1.45, base=True, roof_mc=ROOF,
               mc=TRIM, siding=SIDING, glass=GLASS, lod=0):
    """Canted (45 deg) bay window. `at` = wall-line point at the centre of
    the bay at ground level. Glass bottom at z=sill, height h.

    Returns (parts, panes): `panes` is the glass, kept separate so the
    caller can make it the breakable `window_pane` node."""
    F = frame(at, face)
    yo = -LIP
    fw = w - 2 * depth                    # front panel width
    top = sill + h
    # plan outline (CCW from above, local frame), wall line at y=0
    out = [(-w / 2, 0), (-fw / 2, -depth), (fw / 2, -depth), (w / 2, 0)]

    def outline(off, z):
        # offset the 3 outer edges by `off` (positive = outward), keep wall pts on the wall
        k = math.tan(math.radians(22.5)) * off
        return [(-w / 2 - off * 1.414 - 0.0, 0, z), (-fw / 2 - k, -depth - off, z),
                (fw / 2 + k, -depth - off, z), (w / 2 + off * 1.414, 0, z)]

    def shell(nm, z0, z1, off, mcx, bevel=0.0, cap_top=True, cap_bot=False):
        lo, hi = outline(off, z0), outline(off, z1)
        v = lo + hi
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)]
        if cap_top:
            f.append((4, 5, 6, 7))
        if cap_bot:
            f.append((3, 2, 1, 0))
        return poly(nm, v, f, F, mcx, bevel=bevel)

    panes_pts = []
    parts = []
    gz0, gz1 = sill, top
    if lod:
        parts.append(shell(f'{name}_base', 0.0, gz0, 0.0, siding))
        parts.append(shell(f'{name}_band', gz1, gz1 + 0.3, 0.0, mc))
        panes = [shell(f'{name}_glass', gz0, gz1, -0.01, glass, cap_top=False)]
    else:
        # base: foundation + siding knee wall + sill shelf
        parts.append(shell(f'{name}_plinth', 0.0, 0.42, 0.04, CONCRETE, bevel=0.015))
        parts.append(shell(f'{name}_knee', 0.42, gz0 - 0.06, 0.0, siding, cap_top=False))
        parts.append(shell(f'{name}_sill', gz0 - 0.06, gz0, 0.07, mc, bevel=0.015, cap_bot=True))
        parts.append(shell(f'{name}_head', gz1, gz1 + 0.28, 0.03, mc, bevel=0.012, cap_bot=True))
        # glass: inset 4 cm behind the frame line
        panes = [shell(f'{name}_glass', gz0, gz1, -0.05, glass, cap_top=False)]
        # corner posts + transom + mullion on the front panel
        corners = outline(0.0, 0)
        for i, (x, y, _z) in enumerate(corners):
            if i in (0, 3):
                x += (0.06 if i == 0 else -0.06)
            parts.append(box(f'{name}_post{i}', (0.13, 0.13, h), (x, y - 0.01 if i in (1, 2) else y - 0.065, gz0 + h / 2),
                             F, mc, bevel=0.01, rot=(0, 0, 22.5 if i in (1, 2) else 0), open=('-z', '+z')))
        zt = gz0 + h * 0.7
        # transom bars on the three panels + muntins in the upper lights
        segs = [(corners[0], corners[1]), (corners[1], corners[2]), (corners[2], corners[3])]
        for i, ((xa, ya, _), (xb, yb, _)) in enumerate(segs):
            ln = math.hypot(xb - xa, yb - ya)
            ang = math.degrees(math.atan2(yb - ya, xb - xa))
            mx, my = (xa + xb) / 2, (ya + yb) / 2
            nx, ny = (yb - ya) / ln, -(xb - xa) / ln        # outward normal
            off = 0.035
            parts.append(box(f'{name}_transom{i}', (ln - 0.1, 0.05, 0.06), (mx + nx * off, my + ny * off, zt),
                             F, mc, rot=(0, 0, ang), open=('-z',)))
            nm = 3 if i == 1 else 1
            for j in range(nm):
                t = (j + 1) / (nm + 1)
                px, py = xa + (xb - xa) * t + nx * off, ya + (yb - ya) * t + ny * off
                parts.append(box(f'{name}_munt{i}{j}', (0.035, 0.04, gz1 - zt), (px, py, (zt + gz1) / 2), F, mc,
                                 rot=(0, 0, ang), open=('-z', '+z')))
            if i == 1:
                parts.append(box(f'{name}_mull', (0.06, 0.05, zt - gz0), (mx + nx * off, my + ny * off, (gz0 + zt) / 2),
                                 F, mc, rot=(0, 0, ang), open=('-z', '+z')))
    # roof: hipped cap from the head band up to the wall
    ze = gz1 + 0.28
    ov = 0.12
    o = outline(ov + 0.03, ze)
    rise = 0.42
    tz = ze + rise
    ri = [(-w / 2 + depth * 0.5, 0, tz), (w / 2 - depth * 0.5, 0, tz)]
    th = 0.08
    lo = [(x, y, z - th) for x, y, z in o]
    v = o + lo + ri
    # 0..3 top-edge outline, 4..7 under, 8..9 ridge at wall
    f = [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (0, 1, 8), (1, 2, 9, 8), (2, 3, 9),
         (7, 6, 5, 4), (3, 9, 8, 0)]
    parts.append(poly(f'{name}_roof', v, f, F, roof_mc, bevel=0 if lod else 0.015))
    return parts, panes


# --------------------------------------------------------------------------
# masonry
# --------------------------------------------------------------------------
def chimney(name, at, face, w=1.05, d=0.55, top=5.2, shoulder=2.2, stack_w=0.68, mc=BRICK, lod=0):
    """Exterior brick chimney against a wall. `at` = wall-line point at the
    centre of the chimney on the ground. Firebox base up to `shoulder`, sloped
    shoulders, slim stack up to `top`, corbel band and concrete crown."""
    F = frame(at, face)
    yc = -d / 2
    sh = 0.45
    bev = 0 if lod else 0.02
    p = [box(f'{name}_base', (w, d, shoulder), (0, yc, shoulder / 2), F, mc, bevel=bev, open=('+y',)),
         poly(f'{name}_shoulder',
              [(-w / 2, -d, shoulder), (w / 2, -d, shoulder), (w / 2, 0, shoulder), (-w / 2, 0, shoulder),
               (-stack_w / 2, -d + 0.04, shoulder + sh), (stack_w / 2, -d + 0.04, shoulder + sh),
               (stack_w / 2, 0, shoulder + sh), (-stack_w / 2, 0, shoulder + sh)],
              [(0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (4, 5, 6, 7)], F, mc, bevel=bev),
         box(f'{name}_stack', (stack_w, d - 0.04, top - shoulder - sh), (0, yc + 0.02, (top + shoulder + sh) / 2), F, mc,
             bevel=bev, open=('-z',))]
    if lod:
        return p
    for i, z in enumerate((0.55, shoulder - 0.08)):
        p.append(box(f'{name}_course{i}', (w + 0.04, d + 0.02, 0.09), (0, yc - 0.01, z), F, mc, bevel=0.012, open=('+y',)))
    p.append(box(f'{name}_corbel', (stack_w + 0.1, d + 0.06, 0.12), (0, yc + 0.02, top - 0.4), F, mc, bevel=0.015))
    p.append(box(f'{name}_crown', (stack_w + 0.14, d + 0.1, 0.09), (0, yc + 0.02, top + 0.045), F, CONCRETE, bevel=0.02))
    p.append(box(f'{name}_flue', (0.24, 0.24, 0.22), (0, yc + 0.02, top + 0.2), F, ('M_Brick', 'roof.terracotta'),
                 bevel=0.015, open=('-z',)))
    return p


# --------------------------------------------------------------------------
# porch
# --------------------------------------------------------------------------
def porch(name, x0, x1, y_front, y_wall, deck_z=0.34, step_x=None, step_w=1.5, columns=2, pier=0.48,
          beam_z=2.7, roof='gable', pitch=0.62, rake=0.35, eave=0.3, roof_mc=ROOF, trim=TRIM,
          base=BRICK, siding=SIDING, rail_h=0.85, sides=(True, True), lod=0):
    """Front porch against the wall at y_wall (house faces -Y), deck from
    y_front to y_wall and x0..x1. Brick base and piers, tapered square
    columns, beam, rail with balusters (gap for the steps), steps of two
    risers down to the ground in front of y_front centred at step_x, and a
    roof: 'gable' (front-gabled, with brackets), 'shed', 'hip' or None.

    With columns=3 the middle column sits at the porch centre: put the steps
    between two columns (step_x), not under one.

    Returns (parts, info) where info has 'mat' (doormat top centre),
    'karen' (a free spot on the deck) and 'columns' (x list)."""
    step_x = (x0 + x1) / 2 if step_x is None else step_x
    yc = y_front + pier / 2 + 0.04                      # column line
    xs = [x0 + pier / 2 + 0.04 + i * ((x1 - x0 - pier - 0.08) / (columns - 1)) for i in range(columns)]
    p = []
    bev = 0 if lod else 0.02
    # deck: brick base + wood deck slab with a trim nosing
    p.append(box(f'{name}_base', (x1 - x0, y_wall - y_front, deck_z - 0.06), (( x0 + x1) / 2, (y_front + y_wall) / 2, (deck_z - 0.06) / 2),
                 mc=base, bevel=bev, open=('+y', '-z')))
    p.append(box(f'{name}_deck', (x1 - x0 + 0.06, y_wall - y_front + 0.03, 0.06),
                 ((x0 + x1) / 2, (y_front + y_wall) / 2 - 0.015, deck_z - 0.03), mc=DECK, bevel=0 if lod else 0.012,
                 open=('+y', '-z')))
    # steps: one lower tread, the deck edge is the second riser
    sd = 0.3
    rz = deck_z / 2
    p.append(box(f'{name}_step', (step_w, sd + 0.02, rz), (step_x, y_front - sd / 2 + 0.01, rz / 2), mc=CONCRETE,
                 bevel=bev, open=('-z', '+y')))
    if not lod:
        # cheek walls flanking the steps
        for k in (-1, 1):
            p.append(box(f'{name}_cheek{k}', (0.2, sd, deck_z), (step_x + k * (step_w / 2 + 0.1), y_front - sd / 2, deck_z / 2),
                         mc=base, bevel=0.015, open=('-z', '+y')))
        p.append(box(f'{name}_mat', (0.9, 0.5, 0.025), (step_x, y_front + 0.32, deck_z + 0.012), mc=('M_Base', 'wood.natural'),
                     bevel=0.008, open=('-z',)))
    # piers + columns
    pz = deck_z + rail_h + 0.02
    ct = beam_z                       # column top
    for i, x in enumerate(xs):
        p.append(box(f'{name}_pier{i}', (pier, pier, pz), (x, yc, pz / 2), mc=base, bevel=bev, open=('-z',)))
        if not lod:
            p.append(box(f'{name}_piercap{i}', (pier + 0.08, pier + 0.08, 0.07), (x, yc, pz + 0.035), mc=CONCRETE, bevel=0.015))
        cb = pz + (0.07 if not lod else 0)
        p.append(cyl(f'{name}_col{i}', pier * 0.56, ct - cb - 0.1, (x, yc, (cb + ct - 0.1) / 2), mc=trim, segs=4,
                     r_top=pier * 0.36, rot=(0, 0, 45), bevel=0 if lod else 0.015, open=('-z', '+z')))
        if not lod:
            p.append(box(f'{name}_capital{i}', (pier * 0.66, pier * 0.66, 0.1), (x, yc, ct - 0.05), mc=trim, bevel=0.012))
    # beams: front + two sides back to the wall
    bh = 0.3
    p.append(box(f'{name}_beamF', (x1 - x0 - 0.04, 0.22, bh), ((x0 + x1) / 2, yc, ct + bh / 2), mc=trim, bevel=bev))
    for i, x in ((0, xs[0]), (1, xs[-1])):
        p.append(box(f'{name}_beamS{i}', (0.2, y_wall - yc, bh), (x, (yc + y_wall) / 2, ct + bh / 2), mc=trim, bevel=bev,
                     open=('+y',)))
    # rails + balusters (lod1: top rails only)
    runs = []
    if True:
        xa, xb = xs[0] + pier / 2, step_x - step_w / 2 - 0.165
        if xb - xa > 0.2:
            runs.append(((xa, yc), (xb, yc)))
        xa, xb = step_x + step_w / 2 + 0.165, xs[-1] - pier / 2
        if xb - xa > 0.2:
            runs.append(((xa, yc), (xb, yc)))
        for k in (-1, 1) if not lod else ():   # newel posts beside the steps
            p.append(box(f'{name}_newel{k}', (0.13, 0.13, rail_h + 0.06), (step_x + k * (step_w / 2 + 0.1), yc, deck_z + (rail_h + 0.06) / 2),
                         mc=trim, bevel=0.012, open=('-z',)))
        if sides[0]:
            runs.append(((xs[0], yc + pier / 2), (xs[0], y_wall - LIP)))
        if sides[1]:
            runs.append(((xs[-1], yc + pier / 2), (xs[-1], y_wall - LIP)))
        for r, ((ax, ay), (bx, by)) in enumerate(runs):
            ln = math.hypot(bx - ax, by - ay)
            along_x = abs(bx - ax) > abs(by - ay)
            mx, my = (ax + bx) / 2, (ay + by) / 2
            sz = (ln, 0.09, 0.07) if along_x else (0.09, ln, 0.07)
            if lod and not along_x:
                continue
            p.append(box(f'{name}_rail{r}', sz, (mx, my, deck_z + rail_h - 0.035), mc=trim, bevel=0 if lod else 0.012,
                         open=('-z',)))
            if lod:
                continue
            szb = (ln, 0.07, 0.06) if along_x else (0.07, ln, 0.06)
            p.append(box(f'{name}_brail{r}', szb, (mx, my, deck_z + 0.1), mc=trim))
            n = max(1, int(ln / 0.15))
            for i in range(n):
                t = (i + 0.5) / n
                bx_, by_ = ax + (bx - ax) * t, ay + (by - ay) * t
                p.append(box(f'{name}_bal{r}_{i}', (0.045, 0.045, rail_h - 0.2), (bx_, by_, deck_z + 0.13 + (rail_h - 0.2) / 2),
                             mc=trim, open=('+z', '-z')))
    # roof
    oy0 = yc - 0.11
    if roof == 'gable':
        rx0, rx1 = x0 + 0.03, x1 - 0.03
        hw = (rx1 - rx0) / 2
        ridge = ct + bh + 0.12 + hw * pitch
        p += gable_roof(f'{name}_roof', rx0, rx1, oy0, y_wall, ct + bh, ridge, axis='Y', eave=eave, rake=rake,
                        thick=0.12, mc=roof_mc, trim=trim, siding=siding, ends=('lo',), fill=True, tails=0.55,
                        vent=False, lod=lod)
    elif roof == 'shed':
        rz0 = ct + bh
        prof = [(oy0 - eave, rz0 + 0.12 - eave * 0.25), (y_wall, rz0 + 0.12 + (y_wall - oy0) * 0.25),
                (y_wall, rz0 + (y_wall - oy0) * 0.25), (oy0 - eave, rz0 - eave * 0.25)]
        p.append(prism(f'{name}_roof', [(u, v) for u, v in prof], x1 - x0 + 2 * eave,
                       ((x0 + x1) / 2, 0, 0), mc=roof_mc, axis='X', bevel=bev))
    elif roof == 'hip':
        p += hip_roof(f'{name}_roof', xs[0] - 0.11, xs[-1] + 0.11, oy0, y_wall + 0.3, ct + bh, ct + bh + 0.9,
                      eave=eave, mc=roof_mc, trim=trim, lod=lod)
    info = {'mat': (step_x, y_front + 0.05, deck_z), 'karen': (xs[0] + 0.9, (yc + y_wall) / 2 + 0.2, deck_z),
            'columns': xs, 'column_y': yc}
    return p, info


def stoop(name, at, face, w=1.4, d=1.0, h=0.34, rail=True, mc=TRIM, lod=0):
    """Small back/side landing with one step and a simple rail. `at` =
    wall-line point at the centre of the door threshold."""
    F = frame(at, face)
    p = [box(f'{name}_land', (w, d, h), (0, -d / 2, h / 2), F, CONCRETE, bevel=0 if lod else 0.02, open=('+y', '-z')),
         box(f'{name}_step', (w * 0.8, 0.3, h / 2), (0, -d - 0.15, h / 4), F, CONCRETE, bevel=0 if lod else 0.015,
             open=('+y', '-z'))]
    if rail and not lod:
        for sd in (-1, 1):
            x = sd * (w / 2 - 0.04)
            p.append(box(f'{name}_post{sd}', (0.07, 0.07, 0.85), (x, -d + 0.05, h + 0.425), F, mc, bevel=0.01, open=('-z',)))
            p.append(box(f'{name}_hr{sd}', (0.05, d - 0.05, 0.06), (x, -d / 2 + 0.02, h + 0.82), F, mc, open=('+y',)))
            p.append(box(f'{name}_mr{sd}', (0.04, d - 0.05, 0.04), (x, -d / 2 + 0.02, h + 0.45), F, mc, open=('+y',)))
    return p


def dormer(name, at, face, w=1.6, h=1.1, depth=1.6, pitch=0.6, roof_mc=ROOF, mc=TRIM, siding=SIDING,
           win=(1.0, 0.7), lod=0):
    """Front-gabled dormer. `at` = point at the centre of the dormer front
    wall at the height where it leaves the main roof (compute it from the
    roof's eave/ridge); `face` = the way it looks. The body runs `depth` back
    into the roof (bury it). Pass the main roof's material as roof_mc."""
    F = frame(at, face)
    ang = FACES[face] if isinstance(face, str) else face
    p = [box(f'{name}_body', (w, depth, h), (0, depth / 2, h / 2), F, siding, bevel=0 if lod else 0.015, open=('-z',))]
    if not lod:
        for sd in (-1, 1):
            p.append(box(f'{name}_cb{sd}', (0.12, 0.12, h), (sd * (w / 2 - 0.03), -0.03, h / 2), F, mc, bevel=0.01,
                         open=('-z',)))
    hw = w / 2
    p += gable_roof(f'{name}_roof', -hw, hw, 0, depth, h, h + 0.1 + hw * pitch, axis='Y', eave=0.18, rake=0.2,
                    thick=0.1, mc=roof_mc, trim=mc, siding=siding, ends=('lo',), fill=True, tails=0,
                    brackets=False, vent=False, base=F, lod=lod)
    wz = (h - win[1]) / 2
    p += window(f'{name}_win', tuple(F @ Vector((0, 0, wz))), ang, win[0], win[1], upper=2, meeting=0, lod=lod)
    return p


def planter(name, at, r=0.17, h=0.28, flowers='cloth.pink', foliage='foliage.lime', rng=None, n=5, lod=0):
    """Terracotta pot with a leafy blob dotted with `n` little flowers; `at` =
    centre of the pot bottom. Porch steps, stoops, window ledges."""
    if lod:
        return []
    x, y, z = at
    terra = ('M_Brick', 'roof.terracotta')
    p = [cyl(f'{name}_pot', r * 0.75, h, (x, y, z + h / 2), mc=terra, segs=7, r_top=r, open=('-z',)),
         cyl(f'{name}_rim', r + 0.025, 0.05, (x, y, z + h - 0.02), mc=terra, segs=7, open=('-z',))]
    R = r * 1.3
    cz = z + h + R * 0.5
    o = mesh.sphere(f'{name}_leaf', R, (x, y, cz), mat='M_Base', color=foliage, segs=7, rings=4, scale=(1, 1, 0.8))
    p.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    for i in range(n):
        a = (i / n + (rng.random() * 0.1 if rng else 0)) * math.tau
        el = math.radians(32 + (i % 3) * 16)
        fx, fy = x + math.cos(a) * math.cos(el) * R, y + math.sin(a) * math.cos(el) * R
        fz = cz + math.sin(el) * R * 0.8
        f = mesh.sphere(f'{name}_fl{i}', 0.05, (fx, fy, fz), mat='M_Base', color=flowers, segs=4, rings=2)
        p.append(mesh.finalize(f, bevel=0, sharp_deg=180))
    return p

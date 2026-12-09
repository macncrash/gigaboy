"""_a8_kit — A8's private pieces for multi-family buildings (apartments,
rowhouses, duplex). Built on top of gb.kit_house (never edit that module).

Same conventions as kit_house: world space, house faces -Y, wall-mounted
pieces take `at` = a point ON THE WALL LINE and `face` ('front', 'back',
'left', 'right' or degrees); every function returns a flat list of finalised
objects; `lod=1` returns a cheap version with the same silhouette.

Pieces: walls (polyline wall with AO rows), wall_box, flat_roof, cornice,
apt_window, glass_strip, stoop, canopy, intercom, ac_unit, window_box,
fire_escape, water_tank, bulkhead, vent, hedge, rail_run.
"""
import math
from mathutils import Vector
import gb
from gb import mesh, kit_house as K

BRICK = ('M_Brick', 'masonry.brick')
BRICK_D = ('M_Brick', 'masonry.chimney')
TERRA = ('M_Brick', 'roof.terracotta')
STONE = ('M_Base', 'concrete.foundation')
STONE_L = ('M_Base', 'concrete.sidewalk')
CURB = ('M_Base', 'concrete.curb')
STEEL = ('M_Base', 'metal.steel')
ALU = ('M_Base', 'metal.aluminium')
WOOD = ('M_Base', 'wood.natural')
HEDGE = ('M_Base', 'foliage.hedge')
INK = ('M_Base', 'ink')
GLASS = K.GLASS
GLASS_D = ('M_Glass', 'glass.dark')
TRIM = K.TRIM
SIDING = K.SIDING
ROOF = K.ROOF
F = K.frame


def box(*a, **k):
    return K.box(*a, **k)


# --------------------------------------------------------------------------
# walls
# --------------------------------------------------------------------------
def walls(name, pts, zs, mc=BRICK, closed=True, lod=0):
    """Wall surface along the footprint polyline `pts` [(x, y), ...] (CCW
    seen from above, so outward is to the right of travel) with horizontal
    rows at heights `zs` (ascending, first = bottom, last = top). Rows give
    the vertex AO a vertical gradient on big walls. lod=1: bottom/top only."""
    if lod:
        zs = [zs[0], zs[-1]]
    n = len(pts)
    verts, faces = [], []
    for z in zs:
        verts += [(x, y, z) for x, y in pts]
    segs = n if closed else n - 1
    for r in range(len(zs) - 1):
        for i in range(segs):
            j = (i + 1) % n
            a, b = r * n, (r + 1) * n
            faces.append((a + i, a + j, b + j, b + i))
    return [K.poly(name, verts, faces, mc=mc, sharp=30)]


def offset(pts, d, closed=True):
    """Offset a CCW polyline outward (to the right of travel) by d, mitred."""
    n = len(pts)
    out = []
    for i in range(n):
        p = Vector(pts[i])
        nrm = []
        if closed or i > 0:
            a = Vector(pts[i - 1])
            e = (p - a).normalized()
            nrm.append(Vector((e.y, -e.x)))
        if closed or i < n - 1:
            b = Vector(pts[(i + 1) % n])
            e = (b - p).normalized()
            nrm.append(Vector((e.y, -e.x)))
        m = sum(nrm, Vector((0, 0))).normalized()
        k = d / max(0.3, m.dot(nrm[0]))
        q = p + m * k
        out.append((q.x, q.y))
    return out


def ring_band(name, pts, z0, z1, out=0.06, mc=STONE, closed=True, bottom=True, bevel=0.012, lod=0):
    """Horizontal band (plinth, belt course, sill course) following the
    footprint polyline, `out` proud of it: outer face, top and bottom."""
    o = offset(pts, out, closed)
    n = len(pts)
    v = [(x, y, z0) for x, y in o] + [(x, y, z1) for x, y in o] + [(x, y, z1) for x, y in pts] + [(x, y, z0) for x, y in pts]
    f = []
    segs = n if closed else n - 1
    for i in range(segs):
        j = (i + 1) % n
        f.append((i, j, n + j, n + i))
        f.append((n + i, n + j, 2 * n + j, 2 * n + i))
        if bottom:
            f.append((3 * n + i, 3 * n + j, j, i))
    if not closed:   # end caps
        e = n - 1
        f.append((0, 3 * n, 2 * n, n))
        f.append((e, n + e, 2 * n + e, 3 * n + e))
    return [K.poly(name, v, f, mc=mc, bevel=0 if lod else bevel, fix_normals=not closed)]


def banded(name, pts, z0, z1, board=0.42, lip=0.02, base_out=0.03, mc=SIDING, closed=True, lod=0):
    """Rusticated (banded) render/stucco skin `base_out` proud of the wall
    line along the polyline: each course kicks out by `lip` at its bottom so
    the AO draws a groove line. lod=1: one plain skin."""
    base = offset(pts, base_out, closed)
    if lod:
        return walls(name, base, [z0, z1], mc=mc, closed=closed, lod=1)
    kick = offset(pts, base_out + lip, closed)
    n = len(pts)
    nb = max(1, round((z1 - z0) / board))
    b = (z1 - z0) / nb
    verts, faces = [], []
    segs = n if closed else n - 1

    def add(ring, z):
        verts.extend((x, y, z) for x, y in ring)
        return len(verts) - n

    def strip(lo, hi):
        for i in range(segs):
            j = (i + 1) % n
            faces.append((lo + i, lo + j, hi + j, hi + i))

    inner = add(base, z0)
    for k in range(nb):
        z = z0 + k * b
        o = add(kick, z)
        strip(inner, o)
        inner = add(base, z + b - 0.02 if k < nb - 1 else z + b)
        strip(o, inner)
        if k < nb - 1:
            nxt = add(base, z + b)
            strip(inner, nxt)
            inner = nxt
    return [K.poly(name, verts, faces, mc=mc, sharp=30)]


def rect(x0, x1, y0, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def rows(z0, z1, step=0.75, dense=(0.35, 0.8, 1.4)):
    """Row heights for walls(): dense near the ground (AO), then ~step."""
    out = [z0] + [z0 + d for d in dense if z0 + d < z1 - 0.2]
    z = out[-1]
    while z + step < z1 - 0.2:
        z += step
        out.append(z)
    out.append(z1)
    return out


def band(name, x0, x1, y, z0, z1, out=0.06, mc=STONE, face='front', ends=True, bevel=0.012, lod=0):
    """Straight horizontal band (belt course, sill course) on a wall line.
    For 'front'/'back' x0..x1 are world X; for 'left'/'right' world Y."""
    L = x1 - x0
    c = (x0 + x1) / 2
    if face == 'front':
        loc, size = (c, y - out / 2, (z0 + z1) / 2), (L + (2 * out if ends else 0), out, z1 - z0)
    elif face == 'back':
        loc, size = (c, y + out / 2, (z0 + z1) / 2), (L + (2 * out if ends else 0), out, z1 - z0)
    elif face == 'left':
        loc, size = (y - out / 2, c, (z0 + z1) / 2), (out, L + (2 * out if ends else 0), z1 - z0)
    else:
        loc, size = (y + out / 2, c, (z0 + z1) / 2), (out, L + (2 * out if ends else 0), z1 - z0)
    op = {'front': '+y', 'back': '-y', 'left': '+x', 'right': '-x'}[face]
    return [box(name, size, loc, mc=mc, bevel=0 if lod else bevel, open=(op,))]


# --------------------------------------------------------------------------
# roof
# --------------------------------------------------------------------------
def flat_roof(name, x0, x1, y0, y1, z, parapet=0.9, t=0.25, wall=BRICK, coping=STONE, deck=ROOF,
              coping_out=0.06, lod=0):
    """Flat roof deck at height z inside a parapet: the outer wall is assumed
    to rise to z + parapet (build it with walls()); this adds the deck, the
    parapet's inner face and the coping cap."""
    zt = z + parapet
    p = [box(f'{name}_deck', (x1 - x0 - 2 * t + 0.02, y1 - y0 - 2 * t + 0.02, 0.1), ((x0 + x1) / 2, (y0 + y1) / 2, z - 0.05),
             mc=deck, open=('-z',))]
    # inner faces of the parapet (facing in), as one ring
    xi0, xi1, yi0, yi1 = x0 + t, x1 - t, y0 + t, y1 - t
    pts = [(xi0, yi0), (xi0, yi1), (xi1, yi1), (xi1, yi0)]          # CW -> faces inward
    p += walls(f'{name}_pin', pts, [z, zt], mc=wall, lod=1)
    co = coping_out
    p += K.trim_ring(f'{name}_coping', x0 + 0.0, x1 - 0.0, y0, y1, zt - 0.0, zt + 0.12, out=co, mc=coping,
                     bevel=0 if lod else 0.015)
    # top of the coping across the wall thickness (trim_ring only covers `out`)
    if True:   # top of the cap across the wall thickness
        v = [(x0 - co, y0 - co, zt + 0.12), (x1 + co, y0 - co, zt + 0.12), (x1 + co, y1 + co, zt + 0.12), (x0 - co, y1 + co, zt + 0.12),
             (xi0 - 0.03, yi0 - 0.03, zt + 0.12), (xi1 + 0.03, yi0 - 0.03, zt + 0.12), (xi1 + 0.03, yi1 + 0.03, zt + 0.12), (xi0 - 0.03, yi1 + 0.03, zt + 0.12)]
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        p.append(K.poly(f'{name}_captop', v, f, mc=coping))
    return p


def cornice(name, x0, x1, y, z, proj=0.45, h=0.55, face='front', brackets=0.9, returns=0.0, mc=TRIM,
            frieze=SIDING, lod=0):
    """Projecting cornice along a wall line: frieze band, bed moulding,
    projecting crown with a drip, and scroll brackets every `brackets` m.
    The top of the crown is at z + h. x0..x1 along the wall (world X for
    front/back). `returns` wraps the crown that far around both ends."""
    ang = {'front': 0, 'back': 180}[face]
    L = x1 - x0
    cx = (x0 + x1) / 2
    M = F((cx, y, 0), ang)
    if face == 'back':
        pass
    p = []
    # crown profile in the local (y, z) plane: wall at y=0, out to -proj
    prof = [(0.0, z), (0.0, z + h), (-proj, z + h), (-proj, z + h - 0.16), (-proj + 0.08, z + h - 0.24),
            (-0.18, z + h - 0.3), (-0.18, z + 0.18), (-0.1, z + 0.12), (-0.1, z)]
    if lod:
        prof = [(0.0, z), (0.0, z + h), (-proj, z + h), (-proj, z + h - 0.2), (-0.12, z)]
    # prism(axis='X') takes a (u=y, v=z) profile and extrudes along X
    prof_ccw = prof[::-1]
    p.append(K.prism(f'{name}_crown', prof_ccw, L + 2 * returns, (0, 0, 0), M, mc, axis='X'))
    if lod:
        return p
    # frieze panel under the crown (paint A)
    p.append(box(f'{name}_frieze', (L, 0.05, 0.42), (0, -0.025, z - 0.21), M, frieze, open=('+y',)))
    p.append(box(f'{name}_bed', (L + 0.04, 0.09, 0.07), (0, -0.045, z - 0.45), M, mc, open=('+y',)))
    if brackets:
        n = max(2, round(L / brackets))
        for i in range(n + 1):
            x = -L / 2 + 0.12 + i * (L - 0.24) / n
            p.append(K.prism(f'{name}_brk{i}', [(-0.16, z + 0.02), (-0.06, z - 0.32), (0, z - 0.32), (0, z + 0.02)],
                             0.12, (x, 0, 0), M, mc, axis='X'))
    return p


# --------------------------------------------------------------------------
# openings
# --------------------------------------------------------------------------
def apt_window(name, at, face, w=1.0, h=1.5, mc=TRIM, sill=STONE, lintel=STONE, meeting=0.55, mull=False,
               key=False, glass=GLASS, frame_w=0.08, lod=0, lip=0.0, panes=None, cheap=False):
    """Brick-wall window: glass at the wall line inside a frame that stands
    6 cm proud, meeting rail, stone sill and lintel (optional keystone).
    `at` = wall-line point under the glass centre at sill height. If `panes`
    is a list the glass goes there instead of into the returned parts."""
    M = F(at, face)
    yo = -lip
    p = []
    gy = yo - 0.03 if cheap else yo - 0.005
    g = box(f'{name}_glass', (w + 0.02, 0.02, h + 0.02), (0, gy, h / 2), M, glass, open=('+y', '-x', '+x', '-z', '+z'))
    (panes if panes is not None else p).append(g)
    if lod:
        if sill:
            p.append(box(f'{name}_sill', (w + 0.2, 0.08, 0.08), (0, yo - 0.04, -0.04), M, sill, open=('+y', '-z')))
        return p
    fw, fd = frame_w, 0.06
    W2, H = w / 2 + fw, h + fw
    # frame ring: outer rect and inner rect, front face + outer sides
    v = [(-W2, yo - fd, -0.0), (W2, yo - fd, 0.0), (W2, yo - fd, H), (-W2, yo - fd, H),
         (-w / 2, yo - fd, fw * 0.5), (w / 2, yo - fd, fw * 0.5), (w / 2, yo - fd, h), (-w / 2, yo - fd, h),
         (-W2, yo, 0.0), (W2, yo, 0.0), (W2, yo, H), (-W2, yo, H),
         (-w / 2, yo, fw * 0.5), (w / 2, yo, fw * 0.5), (w / 2, yo, h), (-w / 2, yo, h)]
    f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),           # front
         (8, 9, 1, 0), (9, 10, 2, 1), (10, 11, 3, 2), (11, 8, 0, 3),       # outer sides
         (4, 5, 13, 12), (5, 6, 14, 13), (6, 7, 15, 14), (7, 4, 12, 15)]   # reveals
    if cheap:          # back/side windows: flat trim plate behind the glass + sill
        p.append(box(f'{name}_case', (w + 2 * fw, 0.03, h + 2 * fw), (0, yo + 0.0, h / 2), M, mc, open=('+y', '-z')))
        if sill:
            p.append(box(f'{name}_sill', (w + 2 * fw + 0.1, 0.1, 0.06), (0, yo - 0.05, -0.03 - fw), M, sill,
                         open=('+y', '-z')))
        return p
    p.append(K.poly(f'{name}_frame', v, f, M, mc, fix_normals=False))
    if meeting:
        p.append(box(f'{name}_rail', (w, 0.04, 0.05), (0, yo - 0.03, h * meeting), M, mc, open=('+y',)))
    if mull:
        p.append(box(f'{name}_mull', (0.05, 0.04, h), (0, yo - 0.03, h / 2), M, mc, open=('+y', '-z', '+z')))
    if sill:
        p.append(box(f'{name}_sill', (w + 2 * fw + 0.14, 0.12, 0.07), (0, yo - 0.06, -0.035), M, sill, open=('+y',)))
    if lintel:
        p.append(box(f'{name}_lintel', (w + 2 * fw + 0.16, 0.07, 0.2), (0, yo - 0.035, H + 0.1), M, lintel,
                     open=('+y',)))
        if key:
            p.append(box(f'{name}_key', (0.16, 0.1, 0.26), (0, yo - 0.05, H + 0.12), M, lintel, open=('+y', '-z')))
    return p


def glass_lod(name, at, face, w, h, glass=GLASS):
    return [box(name, (w, 0.03, h), (0, -0.03, h / 2), F(at, face), glass, open=('+y',))]


# --------------------------------------------------------------------------
# entrances
# --------------------------------------------------------------------------
def stoop(name, x, y_front, y_wall, z_top, w=2.0, n=3, tread=0.28, mc=STONE, cheek=BRICK, rail=STEEL,
          rail_h=0.9, cheeks=True, lod=0):
    """Landing at z_top from y_front..y_wall (centred on x, width w) with `n`
    risers coming forward (toward -Y) from y_front. Brick cheek walls carry
    an iron hand rail. Returns parts; the top tread / landing nose is at
    (x, y_front, z_top)."""
    p = []
    rh = z_top / n
    bev = 0 if lod else 0.015
    p.append(box(f'{name}_land', (w, y_wall - y_front, z_top), (x, (y_front + y_wall) / 2, z_top / 2), mc=mc, bevel=bev,
                 open=('+y', '-z')))
    for i in range(1, n):
        zt = z_top - i * rh
        y1 = y_front - (i - 1) * tread
        p.append(box(f'{name}_step{i}', (w - 0.02, tread + 0.02, zt), (x, y1 - tread / 2, zt / 2), mc=mc,
                     bevel=bev if n <= 3 else 0, open=('+y', '-z')))
    y_toe = y_front - (n - 1) * tread
    if cheeks:
        cw = 0.24
        for k in (-1, 1):
            cx = x + k * (w / 2 + cw / 2)
            # sloped cheek wall: profile in (y, z)
            prof = [(y_wall, 0), (y_toe, 0), (y_toe, 0.35), (y_front, z_top + 0.35), (y_wall, z_top + 0.35)]
            p.append(K.prism(f'{name}_cheek{k}', prof, cw, (cx, 0, 0), mc=cheek, axis='X'))
            if not lod:
                p.append(box(f'{name}_cap{k}', (cw + 0.06, 0.3, 0.06), (cx, y_toe + 0.15, 0.38), mc=mc, bevel=0.01))
    if not lod and rail:
        for k in (-1, 1):
            rx = x + k * (w / 2 + 0.12)
            # posts
            for j, (py, pz) in enumerate(((y_toe + 0.12, 0.41), (y_front + 0.05, z_top + 0.35), (y_wall - 0.1, z_top + 0.35))):
                p.append(box(f'{name}_post{k}{j}', (0.05, 0.05, rail_h - 0.3), (rx, py, pz + (rail_h - 0.3) / 2), mc=rail,
                             open=('-z',)))
            # sloped hand rail + level rail
            a = (y_toe + 0.12, 0.41 + rail_h - 0.3)
            b = (y_front + 0.05, z_top + 0.35 + rail_h - 0.3)
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            p.append(box(f'{name}_hr{k}', (0.06, L + 0.06, 0.05), (rx, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), mc=rail,
                         rot=(ang, 0, 0)))
            p.append(box(f'{name}_lr{k}', (0.06, y_wall - y_front - 0.1, 0.05), (rx, (y_front + y_wall) / 2, b[1]), mc=rail))
            # ball finial on the bottom post
            p.append(box(f'{name}_fin{k}', (0.09, 0.09, 0.09), (rx, a[0], a[1] + 0.06), mc=rail))
    return p


def canopy(name, x, y_wall, z, w=2.2, d=1.3, mc=TRIM, top=ROOF, tie=STEEL, lod=0):
    """Flat entrance canopy hung from the wall at height z (underside):
    roofed slab with a deep fascia, two tie rods back to the wall."""
    p = [box(f'{name}_slab', (w, d, 0.14), (x, y_wall - d / 2, z + 0.07), mc=top, bevel=0 if lod else 0.02, open=('+y',)),
         box(f'{name}_fascia', (w + 0.06, 0.08, 0.3), (x, y_wall - d - 0.02, z + 0.08), mc=mc, bevel=0 if lod else 0.012)]
    if lod:
        return p
    for k in (-1, 1):
        p.append(box(f'{name}_side{k}', (0.06, d, 0.26), (x + k * (w / 2 + 0.01), y_wall - d / 2, z + 0.06), mc=mc,
                     open=('+y',)))
        ay, az, by, bz = y_wall - d + 0.12, z + 0.14, y_wall, z + 1.1
        L = math.hypot(by - ay, bz - az)
        ang = math.degrees(math.atan2(bz - az, by - ay))
        p.append(box(f'{name}_tie{k}', (0.04, L, 0.04), (x + k * (w / 2 - 0.15), (ay + by) / 2, (az + bz) / 2),
                     mc=tie, rot=(ang, 0, 0)))
        p.append(box(f'{name}_plate{k}', (0.12, 0.03, 0.16), (x + k * (w / 2 - 0.15), y_wall - 0.015, z + 1.1), mc=tie,
                     open=('+y',)))
    # soffit light
    p.append(box(f'{name}_light', (0.3, 0.3, 0.05), (x, y_wall - d / 2, z - 0.02), mc=('M_Glass', 'glass.lit'), open=('+z',)))
    return p


def door(name, at, face, w=1.0, h=2.15, color='door.navy', leaves=1, lite=True, mc=TRIM, lod=0):
    """Cheap panelled door (single or double leaf) with a glass lite and a
    trim casing. `at` = wall-line point at the threshold centre."""
    M = F(at, face)
    dm = ('M_Base', color)
    p = [box(f'{name}_slab', (w, 0.05, h), (0, -0.01, h / 2), M, dm, open=('+y', '-z'))]
    if lod:
        return p
    p.append(K.poly(f'{name}_case', *_ring(w / 2, h, 0.1, 0.06), M, mc))
    lw = w / leaves
    for i in range(leaves):
        x = -w / 2 + lw * (i + 0.5)
        if lite:
            p.append(box(f'{name}_lite{i}', (lw - 0.24, 0.02, h * 0.36), (x, -0.04, h * 0.7), M, GLASS, open=('+y', '-x', '+x', '-z', '+z')))
        p.append(box(f'{name}_pan{i}', (lw - 0.26, 0.03, h * 0.3), (x, -0.045, h * 0.24), M, dm, open=('+y', '-z')))
        kx = x + (0.36 * lw if leaves == 1 else (lw / 2 - 0.1) * (1 if i == 0 else -1))
        p.append(box(f'{name}_knob{i}', (0.05, 0.07, 0.05), (kx, -0.07, 1.0), M, ('M_Base', 'door.yellow')))
    if leaves > 1:
        p.append(box(f'{name}_stile', (0.06, 0.03, h), (0, -0.045, h / 2), M, mc, open=('+y', '-z', '+z')))
    return p


def _ring(hw, h, fw, fd):
    """Verts/faces of a door/window casing ring (front + outer sides) round
    an opening of half-width hw and height h, bottom open."""
    v = [(-hw - fw, -fd, 0), (-hw - fw, -fd, h + fw), (hw + fw, -fd, h + fw), (hw + fw, -fd, 0),
         (-hw, -fd, 0), (-hw, -fd, h), (hw, -fd, h), (hw, -fd, 0),
         (-hw - fw, 0, 0), (-hw - fw, 0, h + fw), (hw + fw, 0, h + fw), (hw + fw, 0, 0)]
    f = [(0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3),            # front (CCW seen from -y)
         (8, 0, 1, 9), (9, 1, 2, 10), (10, 2, 3, 11)]         # outer sides
    return v, f


def intercom(name, at, face, rows_=3, lod=0):
    """Brushed panel of call buttons beside an entrance (`at` = wall point at
    the panel centre)."""
    if lod:
        return []
    M = F(at, face)
    p = [box(f'{name}_plate', (0.22, 0.03, 0.36), (0, -0.015, 0), M, ALU, bevel=0.008, open=('+y',)),
         box(f'{name}_grille', (0.12, 0.02, 0.06), (0, -0.035, 0.12), M, INK, open=('+y',))]
    for r in range(rows_):
        p.append(box(f'{name}_btn{r}', (0.14, 0.02, 0.035), (0, -0.035, 0.03 - r * 0.07), M, STEEL, open=('+y',)))
    return p


def mailslots(name, at, face, n=4, lod=0):
    """Bank of brass-ish mail slots (`at` = wall point, bottom centre)."""
    if lod:
        return []
    M = F(at, face)
    w = n * 0.16 + 0.06
    p = [box(f'{name}_box', (w, 0.06, 0.34), (0, -0.03, 0.17), M, ('M_Base', 'door.yellow'), bevel=0.008, open=('+y',))]
    for i in range(n):
        p.append(box(f'{name}_s{i}', (0.1, 0.02, 0.03), (-w / 2 + 0.11 + i * 0.16, -0.065, 0.24), M, INK, open=('+y',)))
    return p


def ac_unit(name, at, face, lod=0):
    """Window air conditioner poking out under a sash: `at` = wall point at
    the sill centre."""
    M = F(at, face)
    if lod:
        return [box(f'{name}_body', (0.6, 0.45, 0.38), (0, -0.2, 0.19), M, ALU, open=('+y',))]
    return [box(f'{name}_body', (0.62, 0.48, 0.38), (0, -0.2, 0.19), M, ALU, open=('+y',)),
            box(f'{name}_grille', (0.5, 0.02, 0.26), (0, -0.445, 0.19), M, STEEL, open=('+y',))]


def window_box(name, at, face, w=1.1, flowers='flower.pink', box_mc=TRIM, lod=0):
    """Planter box under a window with a hedge-green mound and flowers.
    `at` = wall point at the top centre of the box (just below the sill)."""
    M = F(at, face)
    p = [box(f'{name}_box', (w, 0.26, 0.22), (0, -0.15, -0.11), M, box_mc, bevel=0 if lod else 0.015, open=('+y',))]
    if lod:
        return p
    o = mesh.sphere(f'{name}_leaf', 0.5, (0, 0, 0), mat='M_Base', color='foliage.lime', segs=8, rings=3,
                    scale=(w / 1.0, 0.24 / 0.5 * 0.6, 0.36))
    o.data.transform(M.__class__.Translation((0, -0.15, 0.02)))
    o.data.transform(M)
    p.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    n = max(3, int(w / 0.36))
    for i in range(n):
        x = -w / 2 + 0.12 + i * (w - 0.24) / (n - 1)
        fz = 0.12 + (0.04 if i % 2 else 0)
        p.append(box(f'{name}_fl{i}', (0.09, 0.09, 0.08), (x, -0.2 - (0.05 if i % 2 else 0), fz), M, ('M_Base', flowers),
                     rot=(0, 0, 45)))
    return p


# --------------------------------------------------------------------------
# iron work
# --------------------------------------------------------------------------
def rail_run(name, a, b, z0, h=0.95, spacing=0.3, mc=STEEL, top=None, lod=0, posts=True):
    """Straight railing from a=(x,y) to b=(x,y) standing on z0: top rail,
    bottom rail, pickets every `spacing`. lod=1: top rail only."""
    ax, ay = a
    bx, by = b
    L = math.hypot(bx - ax, by - ay)
    ang = math.degrees(math.atan2(by - ay, bx - ax))
    mx, my = (ax + bx) / 2, (ay + by) / 2
    top = top or mc
    p = [box(f'{name}_top', (L + 0.04, 0.06, 0.05), (mx, my, z0 + h), mc=top, rot=(0, 0, ang))]
    if lod:
        return p
    p.append(box(f'{name}_bot', (L, 0.04, 0.04), (mx, my, z0 + 0.12), mc=mc, rot=(0, 0, ang)))
    n = max(1, round(L / spacing))
    for i in range(n + 1 if posts else n):
        t = i / n if posts else (i + 0.5) / n
        x, y = ax + (bx - ax) * t, ay + (by - ay) * t
        thick = 0.05 if posts and i in (0, n) else 0.025
        z_lo = z0 if posts and i in (0, n) else z0 + 0.1
        p.append(box(f'{name}_pk{i}', (thick, thick, z0 + h - z_lo), (x, y, (z0 + h + z_lo) / 2), mc=mc,
                     rot=(0, 0, ang), open=('-z', '+z')))
    return p


def fire_escape(name, x0, x1, y_wall, levels, depth=1.15, mc=STEEL, lod=0, ladder=True):
    """Fire escape on a front/back wall (front: platforms toward -Y): one
    balcony platform per level (z list), switchback stairs between them and
    a drop ladder under the lowest one."""
    p = []
    L = x1 - x0
    cx = (x0 + x1) / 2
    yf = y_wall - depth
    for li, z in enumerate(levels):
        p.append(box(f'{name}_pl{li}', (L, depth, 0.06), (cx, y_wall - depth / 2, z - 0.03), mc=mc, open=('+y',)))
        if lod:
            p.append(box(f'{name}_rl{li}', (L, 0.05, 0.9), (cx, yf, z + 0.45), mc=mc, open=('-z',)))
            continue
        # edge channel + brackets
        p.append(box(f'{name}_ch{li}', (L + 0.04, 0.05, 0.14), (cx, yf + 0.02, z - 0.07), mc=mc))
        for k in (-1, 1):
            bx = cx + k * (L / 2 - 0.25)
            ln = math.hypot(depth - 0.1, 0.7)
            a = math.degrees(math.atan2(0.7, depth - 0.1))
            p.append(box(f'{name}_br{li}{k}', (0.05, ln, 0.05), (bx, y_wall - (depth - 0.1) / 2, z - 0.4), mc=mc, rot=(-a, 0, 0)))
        p += rail_run(f'{name}_rf{li}', (x0, yf), (x1, yf), z, h=0.95, spacing=0.32, mc=mc)
        for k, xx in ((0, x0), (1, x1)):
            p += rail_run(f'{name}_rs{li}{k}', (xx, yf), (xx, y_wall - 0.02), z, h=0.95, spacing=0.55, mc=mc, posts=False)
    # stairs between consecutive levels: along X inside the platform
    for li in range(len(levels) - 1):
        za, zb = levels[li], levels[li + 1]
        run = min(L - 0.9, (zb - za) * 0.95)
        going_right = li % 2 == 0
        sx0 = x0 + 0.35 if going_right else x1 - 0.35
        sx1 = sx0 + run if going_right else sx0 - run
        sy = y_wall - depth * 0.55
        Ls = math.hypot(run, zb - za)
        ang = math.degrees(math.atan2(zb - za, run)) * (1 if going_right else -1)
        for k in (-1, 1):
            p.append(box(f'{name}_str{li}{k}', (Ls, 0.04, 0.16), ((sx0 + sx1) / 2, sy + k * 0.3, (za + zb) / 2),
                         mc=mc, rot=(0, -ang, 0)))
        if not lod:
            nt = int((zb - za) / 0.24)
            for t in range(1, nt):
                u = t / nt
                p.append(box(f'{name}_tr{li}_{t}', (0.2, 0.6, 0.03), (sx0 + (sx1 - sx0) * u, sy, za + (zb - za) * u),
                             mc=mc, open=('-z',)))
            # hand rail on the open side
            p.append(box(f'{name}_shr{li}', (Ls, 0.04, 0.04), ((sx0 + sx1) / 2, sy - 0.32, (za + zb) / 2 + 0.85),
                         mc=mc, rot=(0, -ang, 0)))
        # hole in the platform above is implied: the stair lands on it
    if ladder and levels:
        z = levels[0]
        lx = x1 - 0.6
        ly = yf + 0.15
        lz0 = max(0.9, z - 2.6)
        hl = z - lz0 + 0.9
        if lod:
            p.append(box(f'{name}_lad', (0.5, 0.05, hl), (lx, ly, lz0 + hl / 2), mc=mc))
        else:
            for k in (-1, 1):
                p.append(box(f'{name}_lad{k}', (0.05, 0.05, hl), (lx + k * 0.22, ly, lz0 + hl / 2), mc=mc))
            n = int((z - lz0) / 0.3)
            for r in range(n + 1):
                p.append(box(f'{name}_rung{r}', (0.44, 0.03, 0.03), (lx, ly, lz0 + 0.1 + r * 0.3), mc=mc))
    return p


# --------------------------------------------------------------------------
# rooftop
# --------------------------------------------------------------------------
def water_tank(name, at, r=1.15, h=2.0, legs=1.6, wood=WOOD, mc=STEEL, cap=ROOF, lod=0):
    """Wooden rooftop water tank on a steel stand with a conical cap: the
    big-city silhouette. `at` = centre of the stand on the roof deck."""
    x, y, z = at
    segs = 8 if lod else 12
    p = []
    for i, (dx, dy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        p.append(box(f'{name}_leg{i}', (0.14, 0.14, legs), (x + dx * r * 0.62, y + dy * r * 0.62, z + legs / 2), mc=mc,
                     open=('-z',)))
    p.append(box(f'{name}_deck', (r * 1.9, r * 1.9, 0.14), (x, y, z + legs + 0.07), mc=mc, bevel=0 if lod else 0.015))
    zb = z + legs + 0.14
    p.append(K.cyl(f'{name}_body', r, h, (x, y, zb + h / 2), mc=wood, segs=segs, r_top=r * 0.93,
                   bevel=0 if lod else 0.02, open=('-z',)))
    p.append(K.cyl(f'{name}_cap', r * 1.06, 0.75, (x, y, zb + h + 0.36), mc=cap, segs=segs, r_top=0.12,
                   bevel=0 if lod else 0.02))
    if not lod:
        for k, f in enumerate((0.22, 0.55, 0.85)):
            rr = r * (1 - 0.07 * f) + 0.03
            p.append(K.cyl(f'{name}_hoop{k}', rr, 0.06, (x, y, zb + h * f), mc=mc, segs=segs, open=('-z', '+z')))
        # cross bracing between the legs on all four faces
        o = r * 0.62
        L = math.hypot(2 * o, legs * 0.8)
        a = math.degrees(math.atan2(legs * 0.8, 2 * o))
        for s_ in (-1, 1):
            for k, side in enumerate((-1, 1)):
                p.append(box(f'{name}_xf{k}{s_}', (L, 0.05, 0.05), (x, y + side * o, z + legs / 2), mc=mc, rot=(0, s_ * a, 0)))
                p.append(box(f'{name}_xs{k}{s_}', (0.05, L, 0.05), (x + side * o, y, z + legs / 2), mc=mc, rot=(s_ * a, 0, 0)))
    return p


def bulkhead(name, x0, x1, y0, y1, z, h=2.4, mc=BRICK, cap=STONE, door_face='front', lod=0):
    """Stair bulkhead on the roof: brick box with a coping cap and a steel
    door on one face."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    p = [box(f'{name}_body', (x1 - x0, y1 - y0, h), (cx, cy, z + h / 2), mc=mc, bevel=0 if lod else 0.02, open=('-z',)),
         box(f'{name}_cap', (x1 - x0 + 0.14, y1 - y0 + 0.14, 0.14), (cx, cy, z + h + 0.07), mc=cap,
             bevel=0 if lod else 0.02)]
    if not lod:
        if door_face == 'front':
            at = (cx, y0, z)
        elif door_face == 'back':
            at = (cx, y1, z)
        elif door_face == 'left':
            at = (x0, cy, z)
        else:
            at = (x1, cy, z)
        M = F(at, door_face)
        p.append(box(f'{name}_door', (0.9, 0.05, 2.0), (0, -0.025, 1.0), M, STEEL, open=('+y', '-z')))
        p.append(box(f'{name}_dhead', (1.1, 0.08, 0.1), (0, -0.04, 2.05), M, cap, open=('+y',)))
    return p


def vent(name, at, r=0.18, h=0.7, mc=ALU, lod=0):
    x, y, z = at
    p = [K.cyl(f'{name}_pipe', r, h, (x, y, z + h / 2), mc=mc, segs=6 if lod else 8, open=('-z',))]
    if not lod:
        p.append(K.cyl(f'{name}_hat', r * 1.8, 0.16, (x, y, z + h + 0.1), mc=mc, segs=8, r_top=r * 0.4))
    return p


def flue(name, x, y, z, w=0.9, d=0.6, h=1.3, mc=BRICK_D, lod=0):
    """Brick chimney stack rising from a flat roof (crown + pots)."""
    p = [box(f'{name}_stack', (w, d, h), (x, y, z + h / 2), mc=mc, bevel=0 if lod else 0.02, open=('-z',))]
    if not lod:
        p.append(box(f'{name}_crown', (w + 0.12, d + 0.12, 0.1), (x, y, z + h + 0.05), mc=STONE))
        for k in (-1, 1):
            p.append(K.cyl(f'{name}_pot{k}', 0.1, 0.3, (x + k * w * 0.22, y, z + h + 0.25), mc=TERRA, segs=6))
    return p


def hedge(name, x0, x1, y0, y1, h=0.7, lod=0):
    """Clipped hedge block (bevelled)."""
    return [box(name, (x1 - x0, y1 - y0, h), ((x0 + x1) / 2, (y0 + y1) / 2, h / 2), mc=HEDGE,
                bevel=0 if lod else 0.12, open=('-z',))]


def shrub(name, at, r=0.5, lod=0):
    x, y, z = at
    o = mesh.sphere(name, r, (x, y, z + r * 0.78), mat='M_Base', color='foliage.hedge', segs=7 if not lod else 5,
                    rings=4 if not lod else 3, scale=(1, 1, 0.8))
    return [mesh.finalize(o, bevel=0, sharp_deg=180)]


def pane_node(panes, name):
    """Join glass parts into a breakable pane node with its pivot at the
    centre of the glass (window_pane / window_pane_2)."""
    from mathutils import Matrix
    pane = mesh.join(panes, name)
    c = sum((Vector(b) for b in pane.bound_box), Vector()) / 8
    pane.data.transform(Matrix.Translation(-c))
    pane.location = c
    return pane


def tri_report(parts, top=25):
    """Debug: triangle count by part-name prefix (set GB_A8_TRIS=1)."""
    import os
    import re
    if not os.environ.get('GB_A8_TRIS'):
        return
    acc = {}
    for o in parts:
        if o.type != 'MESH':
            continue
        k = re.sub(r'[0-9_mp]*$', '', o.name.split('_')[0]) + '_' + (o.name.split('_')[1] if '_' in o.name else '')
        k = re.sub(r'\d+', '', k)
        acc[k] = acc.get(k, 0) + mesh.tri_count(o)
    for k, v in sorted(acc.items(), key=lambda kv: -kv[1])[:int(os.environ.get('GB_A8_TRIS'))]:
        print(f'GB_PART {k:24s} {v}')


def stair_run(name, x, w, y0, y1, z0, z1, mc=STEEL, tread=WOOD, rail=TRIM, rail_side=(1,), lod=0):
    """Open-riser straight stair along Y from (y0, z0) to (y1, z1), centred
    on x, width w: two steel stringers, floating treads, hand rail on the
    given sides (+1 = +X side, -1 = -X side)."""
    p = []
    dy, dz = y1 - y0, z1 - z0
    L = math.hypot(dy, dz)
    # rotation about X that tips a +Y box up toward (dy, dz)
    rx_ = math.degrees(math.atan2(dz, dy)) if dy > 0 else -math.degrees(math.atan2(dz, -dy))
    ym, zm = (y0 + y1) / 2, (z0 + z1) / 2
    for k in (-1, 1):
        p.append(box(f'{name}_str{k}', (0.06, L, 0.2), (x + k * (w / 2 - 0.03), ym, zm - 0.08), mc=mc, rot=(rx_, 0, 0)))
    n = max(2, round(abs(dz) / 0.18))
    if lod:
        p.append(box(f'{name}_slab', (w - 0.1, L, 0.06), (x, ym, zm), mc=tread, rot=(rx_, 0, 0)))
        return p
    for i in range(1, n + 1):
        t = i / n
        y = y0 + dy * (t - 0.5 / n)
        z = z0 + dz * t - 0.02
        p.append(box(f'{name}_tr{i}', (w - 0.1, abs(dy) / n + 0.04, 0.05), (x, y, z), mc=tread))
    for k in rail_side:
        rx = x + k * (w / 2 - 0.03)
        p.append(box(f'{name}_hr{k}', (0.05, L, 0.05), (rx, ym, zm + 0.9), mc=rail, rot=(rx_, 0, 0)))
        for j, t in enumerate((0.15, 0.5, 0.85)):
            p.append(box(f'{name}_bp{k}{j}', (0.04, 0.04, 0.9), (rx, y0 + dy * t, z0 + dz * t + 0.45), mc=mc,
                         open=('-z', '+z')))
    return p

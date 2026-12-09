"""_a3_kit — package A3 additions to gb.kit_house (Victorians, foursquare).

Same conventions as kit_house: world space, the house faces -Y, every
function finalises its pieces and returns a flat list of objects. Footprints
are counter-clockwise polygons seen from above, [(x, y), ...].

Pieces: siding_poly, ring_poly, fishscale, pyramid, porch_roof, mansard,
turned_post, bracket, iron_rail, bay_stack, finial, roof_pan.
"""
import math
from mathutils import Matrix, Vector
from gb import mesh, kit_house as K

SIDING, TRIM, ROOF, BRICK, GLASS, CONCRETE, DECK = K.SIDING, K.TRIM, K.ROOF, K.BRICK, K.GLASS, K.CONCRETE, K.DECK
IRON = ('M_Base', 'metal.steel')
box, cyl, poly, prism, frame, LIP = K.box, K.cyl, K.poly, K.prism, K.frame, K.LIP


# --------------------------------------------------------------------------
# polygon helpers
# --------------------------------------------------------------------------
def _normal(a, b):
    """Outward (right-hand) unit normal of edge a->b of a CCW polygon."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dy)
    return (dy / ln, -dx / ln)


def offset(pts, off, closed=True):
    """Miter-offset a CCW polygon (or open polyline) outward by `off`."""
    n = len(pts)
    out = []
    for i in range(n):
        ns = []
        if closed or i > 0:
            ns.append(_normal(pts[i - 1], pts[i]))
        if closed or i < n - 1:
            ns.append(_normal(pts[i], pts[(i + 1) % n]))
        if len(ns) == 1:
            m, k = ns[0], 1.0
        else:
            mx, my = ns[0][0] + ns[1][0], ns[0][1] + ns[1][1]
            ln = math.hypot(mx, my) or 1.0
            m = (mx / ln, my / ln)
            k = 1.0 / max(0.3, m[0] * ns[0][0] + m[1] * ns[0][1])
        out.append((pts[i][0] + m[0] * off * k, pts[i][1] + m[1] * off * k))
    return out


def ngon(c, r, n, rot=0.0):
    """Regular CCW polygon, circumradius r; rot in degrees (0 = vertex on +X)."""
    return [(c[0] + r * math.cos(math.radians(rot) + i * math.tau / n),
             c[1] + r * math.sin(math.radians(rot) + i * math.tau / n)) for i in range(n)]


def face_angle(a, b):
    """kit_house `face` angle (degrees) of the wall a->b of a CCW polygon."""
    nx, ny = _normal(a, b)
    return math.degrees(math.atan2(nx, -ny))


def along(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


# --------------------------------------------------------------------------
# walls
# --------------------------------------------------------------------------
def siding_poly(name, pts, z0, z1, board=0.2, lip=LIP, mc=SIDING, closed=True, lod=0):
    """Lap-sided wall along a CCW polygon (closed ring) or polyline, z0..z1.
    lod=1: one plain band."""
    verts, faces = [], []
    n = len(pts)
    edges = n if closed else n - 1

    def add(z, off):
        ring = offset(pts, off, closed) if off else pts
        verts.extend((x, y, z) for x, y in ring)
        return list(range(len(verts) - n, len(verts)))

    def band(lo, hi):
        for i in range(edges):
            j = (i + 1) % n
            faces.append((lo[i], lo[j], hi[j], hi[i]))

    if lod:
        band(add(z0, 0), add(z1, 0))
        return [poly(name, verts, faces, mc=mc)]
    k = max(1, round((z1 - z0) / board))
    b = (z1 - z0) / k
    inner = add(z0, 0)
    for i in range(k):
        outer = add(z0 + i * b, lip)
        band(inner, outer)
        inner = add(z0 + (i + 1) * b, 0)
        band(outer, inner)
    return [poly(name, verts, faces, mc=mc, sharp=30)]


def ring_poly(name, pts, z0, z1, out=0.04, mc=TRIM, bevel=0.012, bottom=True, closed=True, top=True):
    """Horizontal band (belt course, plinth, cornice) `out` proud of a polygon
    wall line. Hidden inner faces omitted."""
    n = len(pts)
    o = offset(pts, out, closed)
    v = [(x, y, z0) for x, y in o] + [(x, y, z1) for x, y in o] + [(x, y, z1) for x, y in pts] + [(x, y, z0) for x, y in pts]
    f = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        f.append((i, j, n + j, n + i))
        if top:
            f.append((n + i, n + j, 2 * n + j, 2 * n + i))
        if bottom:
            f.append((3 * n + i, 3 * n + j, j, i))
    if not closed:      # end caps
        for i, s in ((0, 1), (n - 1, -1)):
            q = (3 * n + i, i, n + i, 2 * n + i)
            f.append(q if s < 0 else q[::-1])
    return [poly(name, v, f, mc=mc, bevel=bevel)]


def corner_posts(name, pts, z0, z1, w=0.13, out=0.04, mc=TRIM, idx=None, lod=0):
    """Corner boards at (convex) polygon vertices, mitred along the bisector."""
    o = offset(pts, out + w / 2 - 0.02)
    p = []
    for i in (idx if idx is not None else range(len(pts))):
        a, b = pts[i - 1], pts[(i + 1) % len(pts)]
        ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        p.append(box(f'{name}_{i}', (w, w, z1 - z0), (o[i][0], o[i][1], (z0 + z1) / 2), mc=mc,
                     bevel=0 if lod else 0.01, rot=(0, 0, ang), open=('-z', '+z') if lod else ('-z',)))
    return p


def fishscale(name, M, zb, top, x_range, sw=0.3, rh=0.24, lip=0.035, mc=SIDING, segs=4, holes=()):
    """Fish-scale (round-butt) shingles on the plane of the front frame M
    (faces -y). Rows start at zb; `top(x)` = the highest z the shingles may
    reach at local x (a gable: the rake line); scallops in [x_range]. Each
    row tilts out to `lip` at its butt so the row above overlaps it."""
    r = sw / 2
    verts, faces = [], []
    k = 0
    xa, xb = x_range
    while True:
        z = zb + k * rh
        hi = z + rh * 1.6
        x0 = xa + (r if k % 2 else 0.0)
        placed = False
        xc = x0 + r
        while xc + r <= xb + 1e-6:
            xl, xr = xc - r, xc + r
            tl, tr = min(hi, top(xl)), min(hi, top(xr))
            hit = any(xl < h[1] and xr > h[0] and z < h[3] and hi > h[2] for h in holes)
            if min(tl, tr) > z + r * 1.15 and not hit:
                placed = True
                base = len(verts)

                def y_at(zz):
                    return -lip * max(0.0, min(1.0, 1 - (zz - z) / (hi - z)))
                verts.append((xl, y_at(tl), tl))
                for s in range(segs + 1):
                    th = math.pi + math.pi * s / segs
                    zz = z + r + r * math.sin(th)
                    verts.append((xc + r * math.cos(th), y_at(zz), zz))
                verts.append((xr, y_at(tr), tr))
                faces.append(tuple(range(base, len(verts))))
            xc += sw
        if not placed and z > zb + rh * 2:
            break
        k += 1
        if k > 80:
            break
    if not faces:
        return []
    return [poly(name, verts, faces, M, mc, sharp=60)]


# --------------------------------------------------------------------------
# roofs
# --------------------------------------------------------------------------
def pyramid(name, pts, eave_z, apex_z, overhang=0.4, thick=0.14, mc=ROOF, trim=TRIM, fascia=True,
            centre=None, bevel=0.015, lod=0):
    """Pyramid / cone roof over a convex CCW polygon (square: foursquare,
    octagon: turret). eave_z = underside at the wall line; boxed soffit."""
    n = len(pts)
    cx = centre[0] if centre else sum(p[0] for p in pts) / n
    cy = centre[1] if centre else sum(p[1] for p in pts) / n
    ap = min(abs((cx - a[0]) * _normal(a, b)[0] + (cy - a[1]) * _normal(a, b)[1])
             for a, b in zip(pts, pts[1:] + pts[:1]))
    zw = eave_z + thick
    s = (apex_z - zw) / ap
    zo = zw - s * overhang
    o = offset(pts, overhang)
    v = [(x, y, zo) for x, y in o] + [(x, y, zo - thick) for x, y in o] + [(cx, cy, apex_z)]
    f = [(i, (i + 1) % n, 2 * n) for i in range(n)]
    f += [(n + i, n + (i + 1) % n, (i + 1) % n, i) for i in range(n)]
    f.append(tuple(range(2 * n - 1, n - 1, -1)))
    p = [poly(name, v, f, mc=mc, bevel=0 if lod else bevel, sharp=25)]
    if fascia and not lod:
        p += ring_poly(f'{name}_fascia', offset(pts, overhang - 0.03), zo - thick - 0.07, zo - 0.02, 0.05, trim, bevel=0)
    return p


def porch_roof(name, outer, inner, z_lo, z_hi, thick=0.12, mc=ROOF, trim=TRIM, caps=(True, True), lod=0):
    """Low porch roof between an `outer` eave polyline (at z_lo) and the
    matching `inner` wall polyline (z_hi). Equal depths per run give planar
    slopes meeting at hips; repeat an inner point for a hipped end. Ends with
    a distinct inner point get a vertical cap (`caps`)."""
    n = len(outer)
    top_o = [(x, y, z_lo) for x, y in outer]
    top_i = [(x, y, z_hi) for x, y in inner]
    bot_o = [(x, y, z_lo - thick) for x, y in outer]
    bot_i = [(x, y, z_hi - thick) for x, y in inner]
    v = top_o + top_i + bot_o + bot_i
    O, I, BO, BI = 0, n, 2 * n, 3 * n
    f = []

    def quad(a, b, c, d):
        q = []
        for idx in (a, b, c, d):
            if not q or v[idx] != v[q[-1]]:
                q.append(idx)
        if len(q) > 1 and v[q[0]] == v[q[-1]]:
            q.pop()
        if len(q) >= 3:
            f.append(tuple(q))

    for i in range(n - 1):
        # outer polyline is CCW around the porch: the roof interior is on the left
        quad(O + i, O + i + 1, I + i + 1, I + i)          # top
        quad(BI + i, BI + i + 1, BO + i + 1, BO + i)      # underside
        quad(BO + i, BO + i + 1, O + i + 1, O + i)        # fascia
    for k, (i, use) in enumerate(((0, caps[0]), (n - 1, caps[1]))):
        q = (O + i, I + i, BI + i, BO + i)
        quad(*(q if k == 0 else q[::-1]))
    p = [poly(name, v, f, mc=mc, bevel=0 if lod else 0.015, sharp=20, fix_normals=False)]
    if not lod:
        # fascia board under the eave
        fo = offset(outer, -0.02, closed=False)
        for i in range(n - 1):
            a, b = fo[i], fo[i + 1]
            ln = math.hypot(b[0] - a[0], b[1] - a[1])
            ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            p.append(box(f'{name}_fascia{i}', (ln + 0.04, 0.05, 0.2), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z_lo - thick - 0.06),
                         mc=trim, bevel=0.01, rot=(0, 0, ang)))
    return p


def mansard(name, pts, z0, z1, inset=0.7, overhang=0.15, flare=0.35, mc=ROOF, trim=TRIM, top_rise=0.25, lod=0):
    """Mansard roof ring over a CCW polygon: steep lower slope from the wall
    plate (z0) with a small bell flare, up to a curb at z1 inset by `inset`,
    then a low hipped top. Returns parts."""
    n = len(pts)
    rings = [(offset(pts, overhang), z0), (offset(pts, overhang - 0.12), z0 + flare)]
    if not lod:
        rings.insert(1, (offset(pts, overhang - 0.03), z0 + flare * 0.35))
    rings.append((offset(pts, -inset), z1))
    v, f = [], []
    for ring, z in rings:
        v.extend((x, y, z) for x, y in ring)
    for k in range(len(rings) - 1):
        a, b = k * n, (k + 1) * n
        for i in range(n):
            j = (i + 1) % n
            f.append((a + i, a + j, b + j, b + i))
    # underside at the plate
    f.append(tuple(range(n - 1, -1, -1)))
    top = rings[-1][0]
    p = [poly(name, v, f, mc=mc, bevel=0 if lod else 0.02, sharp=12)]
    cx = sum(q[0] for q in top) / n
    cy = sum(q[1] for q in top) / n
    # low top: pyramid-ish cap from the curb
    p += pyramid(f'{name}_cap', top, z1 - 0.1, z1 + top_rise, overhang=0.08, thick=0.1, mc=mc, trim=trim,
                 fascia=False, centre=(cx, cy), lod=lod)
    if not lod:
        p += ring_poly(f'{name}_curb', top, z1 - 0.14, z1 + 0.02, 0.1, trim, bevel=0.012)
    return p


# --------------------------------------------------------------------------
# ornament
# --------------------------------------------------------------------------
def turned_post(name, at, z0, z1, r=0.075, mc=TRIM, lod=0):
    """Victorian turned porch post: square base and top blocks, a slim
    octagonal shaft with two beads."""
    x, y = at
    if lod:
        return [box(f'{name}_shaft', (2 * r, 2 * r, z1 - z0), (x, y, (z0 + z1) / 2), mc=mc, open=('-z', '+z'))]
    h = z1 - z0
    bb, tb = 0.62, 0.42
    p = [box(f'{name}_base', (2.3 * r, 2.3 * r, bb), (x, y, z0 + bb / 2), mc=mc, open=('-z',)),
         box(f'{name}_top', (2.3 * r, 2.3 * r, tb), (x, y, z1 - tb / 2), mc=mc, open=('+z',)),
         cyl(f'{name}_shaft', r * 0.85, h - bb - tb, (x, y, z0 + bb + (h - bb - tb) / 2), mc=mc, segs=6, open=('-z', '+z'))]
    zz = z0 + bb + (h - bb - tb) * 0.8
    p.append(cyl(f'{name}_bead', r * 1.3, 0.12, (x, y, zz), mc=mc, segs=6, r_top=r * 0.85))
    p.append(cyl(f'{name}_neck', r * 1.2, 0.1, (x, y, z0 + bb + 0.05), mc=mc, segs=6, r_top=r * 0.8, open=('-z',)))
    return p


def bracket(name, at, face, size=0.4, depth=0.07, mc=TRIM, flip=False, lod=0):
    """Curved-ish scroll bracket in the plane of `face` (front frame: local x
    along the wall-mounted beam, it hangs under a beam at local z=0, wall/post
    at local x=0, reaching +x by `size`). `flip` mirrors it to -x."""
    if lod:
        return []
    s = size
    prof = [(0, 0), (s, 0), (s * 0.82, -s * 0.18), (s * 0.45, -s * 0.38), (s * 0.18, -s * 0.72), (0, -s)]
    if flip:
        prof = [(-u, v) for u, v in prof][::-1]
    F = frame(at, face)
    return [prism(name, prof, depth, (0, 0, 0), F, mc, axis='Y')]


def cornice_brackets(name, a, b, z, n, face, size=(0.22, 0.42), out=0.0, thick=0.1, mc=TRIM, lod=0):
    """`n` scroll brackets evenly along wall a->b (wall line), hanging from z,
    reaching `size[0]` out from the wall (+`out`), `size[1]` tall."""
    if lod or n < 1:
        return []
    w, h = size
    prof = [(0, 0), (w, 0), (w, -0.06), (w * 0.5, -h * 0.45), (0.06, -h), (0, -h)]   # (outward, z)
    p = []
    for i in range(n):
        x, y = along(a, b, (i + 0.5) / n)
        o = mesh.prism(f'{name}_{i}', [(-u - out - LIP, v) for u, v in prof], thick, (0, 0, 0), mat=mc[0], color=mc[1], axis='X')
        p.append(K._place(o, frame((x, y, z), face), 0.0))
    return p


def finial(name, at, h=0.7, mc=IRON, lod=0):
    x, y, z = at
    if lod:
        return [cyl(f'{name}_spike', 0.06, h, (x, y, z + h / 2), mc=mc, segs=4, r_top=0.01)]
    o = mesh.sphere(f'{name}_ball', 0.09, (x, y, z + h * 0.35), mat=mc[0], color=mc[1], segs=6, rings=4)
    return [cyl(f'{name}_base', 0.07, h * 0.25, (x, y, z + h * 0.12), mc=mc, segs=6, r_top=0.04),
            mesh.finalize(o, bevel=0, sharp_deg=180),
            cyl(f'{name}_spike', 0.035, h * 0.6, (x, y, z + h * 0.7), mc=mc, segs=4, r_top=0.005)]


def iron_rail(name, a, b, z0, h=0.9, spacing=0.14, z1=None, mc=IRON, newels=True, lod=0):
    """Iron-look railing from a=(x, y) to b along the ground/landing; z0 at
    a, z1 at b (stairs slope). Bars, top rail, bottom rail, finial newels."""
    z1 = z0 if z1 is None else z1
    ln = math.hypot(b[0] - a[0], b[1] - a[1])
    ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    pitch = math.degrees(math.atan2(z1 - z0, ln))
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    zm = (z0 + z1) / 2
    L = math.hypot(ln, z1 - z0)
    p = [box(f'{name}_top', (L + 0.04, 0.06, 0.05), (mx, my, zm + h), mc=mc, bevel=0 if lod else 0.01, rot=(0, -pitch, ang))]
    if lod:
        return p
    p.append(box(f'{name}_bot', (L, 0.04, 0.04), (mx, my, zm + 0.12), mc=mc, rot=(0, -pitch, ang)))
    k = max(1, int(ln / spacing))
    for i in range(1, k):
        t = i / k
        x, y = along(a, b, t)
        zz = z0 + (z1 - z0) * t
        p.append(box(f'{name}_bar{i}', (0.025, 0.025, h - 0.1), (x, y, zz + 0.07 + (h - 0.1) / 2), mc=mc,
                     open=('-z', '+z')))
    if newels:
        for k2, (q, zz) in enumerate(((a, z0), (b, z1))):
            p.append(box(f'{name}_newel{k2}', (0.08, 0.08, h + 0.08), (q[0], q[1], zz + (h + 0.08) / 2), mc=mc,
                         bevel=0.01, open=('-z',)))
            p.append(mesh.finalize(mesh.sphere(f'{name}_knob{k2}', 0.06, (q[0], q[1], zz + h + 0.13), mat=mc[0],
                                               color=mc[1], segs=6, rings=4), bevel=0, sharp_deg=180))
    return p


# --------------------------------------------------------------------------
# bays
# --------------------------------------------------------------------------
def bay_outline(cx, y_wall, w, depth):
    """Canted bay plan (CCW polyline, wall points at the ends)."""
    fw = w - 2 * depth
    return [(cx - w / 2, y_wall), (cx - fw / 2, y_wall - depth), (cx + fw / 2, y_wall - depth), (cx + w / 2, y_wall)]


def bay_stack(name, cx, y_wall, w, depth, z0, storeys, top_z, win=(1.55, 0.9), siding=SIDING, mc=TRIM,
              panel=None, roof=None, lod=0):
    """Multi-storey canted bay from z0 to top_z against the front wall y_wall.
    storeys = [sill_z, ...] one per storey (window sill heights); the first
    storey's glass is returned separately as the pane.
    Returns (parts, panes)."""
    pts = bay_outline(cx, y_wall, w, depth)
    p, panes = [], []
    p += siding_poly(f'{name}_wall', pts, z0, top_z, closed=False, mc=siding, lod=lod)
    # bottom/top caps (under side seen from the porch is never visible; top is)
    cap = [(x, y, top_z) for x, y in pts]
    p.append(poly(f'{name}_lid', cap, [(0, 1, 2, 3)], mc=siding))
    if not lod:
        p += corner_posts(f'{name}_cb', pts, z0 + 0.02, top_z, w=0.11, idx=(1, 2), mc=mc)
    segs = list(zip(pts, pts[1:]))
    for s, sill in enumerate(storeys):
        h = win[0]
        for i, (a, b) in enumerate(segs):
            ln = math.hypot(b[0] - a[0], b[1] - a[1])
            ww = max(0.45, ln - 0.42)
            m = along(a, b, 0.5)
            parts = window(f'{name}_w{s}{i}', (m[0], m[1], sill), face_angle(a, b), w=ww, h=h, mullion=ww > 0.8,
                           mc=mc, lod=lod)
            if s == 0:
                panes += [o for o in parts if o.name.endswith('_glass')]
                parts = [o for o in parts if not o.name.endswith('_glass')]
            p += parts
            if panel is not None and not lod and s + 1 < len(storeys):
                # sunk panel between this window head and the next sill
                za, zb = sill + h + 0.32, storeys[s + 1] - 0.22
                if zb - za > 0.15:
                    F = frame((m[0], m[1], 0), face_angle(a, b))
                    p.append(box(f'{name}_pan{s}{i}', (ww, 0.04, zb - za), (0, -LIP - 0.02, (za + zb) / 2), F, panel,
                                 bevel=0.008, open=('+y',)))
        if s > 0 and not lod:
            p += ring_poly(f'{name}_belt{s}', pts, sill - 0.42, sill - 0.3, 0.035, mc, closed=False)
    return p, panes


def roof_pan(name, pts, z, thick=0.12, mc=ROOF, rise=0.3, lod=0):
    """Small hipped lid over an open polyline bay (wall points at the ends)."""
    o = offset(pts, 0.12, closed=False)
    a, b = pts[0], pts[-1]
    ridge = [(along(a, b, 0.25)[0], a[1], z + rise), (along(a, b, 0.75)[0], b[1], z + rise)]
    n = len(o)
    v = [(x, y, z) for x, y in o] + [(x, y, z - thick) for x, y in o] + ridge
    R0, R1 = 2 * n, 2 * n + 1
    f = [(0, 1, R0), (1, 2, R1, R0), (2, 3, R1)] if n == 4 else []
    f += [(n + i, n + i + 1, i + 1, i) for i in range(n - 1)]
    f.append(tuple(range(2 * n - 1, n - 1, -1)))
    f.append((3, R1, R0, 0))
    return [poly(name, v, f, mc=mc, bevel=0 if lod else 0.012, fix_normals=True)]


def report(parts, label='lod0'):
    """Print triangle counts grouped by part-name prefix (build log only)."""
    import re
    g = {}
    for o in parts:
        if o.type != 'MESH':
            continue
        k = re.split(r'[0-9]', o.name)[0].rstrip('_-')
        g[k] = g.get(k, 0) + mesh.tri_count(o)
    print(f'GB_A3 {label} ' + ' '.join(f'{k}={v}' for k, v in sorted(g.items(), key=lambda kv: -kv[1])))


def window(name, at, face, w=0.85, h=1.5, meeting=0.55, mullion=False, mc=TRIM, glass=GLASS, hood=True, lod=0):
    """Cheap double-hung window (about 40 tris): one casing ring with
    outer returns, sill, capped head, meeting rail. Same `at` convention as
    kit_house.window (wall-line point under the glass centre at sill height).
    Returns parts; the glass part's name ends in '_glass'."""
    F = frame(at, face)
    yo = -LIP
    c = 0.1
    if lod:
        return [box(f'{name}_case', (w + 2 * c, 0.04, h + 0.16), (0, yo - 0.02, h / 2 + 0.03), F, mc, open=('+y', '-z')),
                box(f'{name}_glass', (w, 0.04, h), (0, yo - 0.04, h / 2), F, glass, open=('+y', '-x', '+x', '-z', '+z'))]
    d = 0.05
    xo, xi = w / 2 + c, w / 2
    zo0, zi0, zi1, zo1 = 0.0, 0.0, h, h + c
    yf = yo - d
    v = [(-xo, yf, zo0), (xo, yf, zo0), (xo, yf, zo1), (-xo, yf, zo1),            # 0-3 outer front
         (-xi, yf, zi0), (xi, yf, zi0), (xi, yf, zi1), (-xi, yf, zi1),            # 4-7 inner front
         (-xo, yo, zo0), (xo, yo, zo0), (xo, yo, zo1), (-xo, yo, zo1),            # 8-11 outer back
         (-xi, yo + 0.0, zi0), (xi, yo, zi0), (xi, yo, zi1), (-xi, yo, zi1)]      # 12-15 inner back (reveal)
    f = [(0, 4, 7, 3), (5, 1, 2, 6), (7, 6, 2, 3),                                # front ring (bottom under the sill)
         (1, 9, 10, 2), (3, 2, 10, 11), (8, 0, 3, 11),                            # outer returns
         (4, 12, 15, 7), (13, 5, 6, 14), (7, 15, 14, 6)]                          # reveals
    p = [poly(f'{name}_case', v, f, F, mc, bevel=0, sharp=40),
         box(f'{name}_glass', (w + 0.02, 0.02, h + 0.02), (0, yo - 0.01, h / 2), F, glass, open=('+y', '-x', '+x', '-z', '+z')),
         box(f'{name}_sill', (w + 2 * c + 0.1, 0.1, 0.06), (0, yo - 0.05, -0.03), F, mc, open=('+y',))]
    if hood:
        p.append(box(f'{name}_cap', (w + 2 * c + 0.12, 0.1, 0.06), (0, yo - 0.05, h + c + 0.03), F, mc, open=('+y', '-z')))
    if meeting:
        p.append(box(f'{name}_rail', (w, 0.035, 0.05), (0, yo - 0.025, h * meeting), F, mc, open=('+y', '-x', '+x')))
    if mullion:
        p.append(box(f'{name}_mull', (0.04, 0.035, h * (1 - meeting)), (0, yo - 0.025, h * (1 + meeting) / 2), F, mc,
                     open=('+y', '-z', '+z')))
    return p


def hip_caps(name, corners, apex, w=0.13, mc=ROOF, lod=0):
    """Diamond ridge caps from each roof corner (x, y, z) up to the apex."""
    if lod:
        return []
    p = []
    ax, ay, az = apex
    for i, (x, y, z) in enumerate(corners):
        dx, dy, dz = ax - x, ay - y, az - z
        hl = math.hypot(dx, dy)
        L = math.hypot(hl, dz)
        pitch = math.degrees(math.atan2(dz, hl))
        yaw = math.degrees(math.atan2(dy, dx))
        p.append(box(f'{name}{i}', (L, w, w), (x + dx / 2, y + dy / 2, z + dz / 2), mc=mc, bevel=0.015,
                     rot=(45, -pitch, yaw)))
    return p

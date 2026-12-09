"""_a5_kit — private helpers for package A5 (rail + robots).

Imported by veh/, prop/ and bot/ A5 scripts:

    sys.path.insert(0, <assets/blender/assets/veh>)
    import _a5_kit as A

Everything returns FINALIZED objects (bevel + normals done) in world space,
ready for gb.ao.bake + mesh.join, like gb.kit_vehicle.
"""
import math
import bmesh
from mathutils import Matrix, Vector
import gb
from gb import mesh, kit_vehicle as kv, kit_house as K

V = Vector
I4 = Matrix.Identity(4)


def bx(name, size, loc, mc=('M_Base', 'metal.steel'), bevel=0.0, rot=(0, 0, 0), open=()):
    """Box centred at loc (world), optional dropped faces, finalized."""
    return K.box(name, size, loc, mc=mc, bevel=bevel, rot=rot, open=open)


def cy(name, r, depth, loc, mc=('M_Base', 'metal.steel'), bevel=0.0, segs=8, rot=(0, 0, 0), r_top=None, open=()):
    return K.cyl(name, r, depth, loc, mc=mc, bevel=bevel, segs=segs, rot=rot, r_top=r_top, open=open)


def xform(obj, M):
    """Bake matrix M into the mesh (world-space parts with identity transform)."""
    obj.data.transform(M)
    obj.data.update()
    return obj


def lathe_z(name, profile, segs=12, loc=(0, 0, 0), mc=('M_Base', 'metal.steel'), closed=False, caps=True,
            bevel=0.0, sharp=50, part_mats=None, arc=None):
    """Surface of revolution about the world Z axis through `loc`.
    profile = [(r, z), ...] bottom to top. arc=(a0, a1) degrees measured from +X
    toward +Y (counter-clockwise seen from above)."""
    prof = [(z, r) for r, z in profile]
    # kv.lathe angle a puts a point at (x, r cos a, r sin a); after the X->Z
    # rotation below it sits at world angle a + 90 from +X.
    kv_arc = None if arc is None else (arc[0] - 90, arc[1] - 90)
    o = kv.lathe(name, prof, segs=segs, mat=mc[0], color=mc[1], closed=closed, caps=caps, arc=kv_arc,
                 part_mats=part_mats)
    # local X (axis) -> world Z
    xform(o, Matrix.Translation(V(loc)) @ Matrix.Rotation(math.radians(-90), 4, 'Y'))
    return mesh.finalize(o, bevel=bevel, sharp_deg=sharp)


def rprism_x(name, profile_xz, width, loc=(0, 0, 0), mc=('M_CarPaint', 'hazard.orange'), round_r=0.05,
             round_segs=2, bevel=0.01, cuts=(), round_only=None):
    """kv.rounded_prism but the profile lies in XZ (CCW seen from -Y) and the
    slab is extruded along Y (`width`), centred at loc."""
    # rounded_prism profile is (y, z) CCW seen from +X.  Build with (x, z) as
    # (y, z), then rotate -90 deg about Z: (X, Y) -> (Y, -X).
    o = kv.rounded_prism(name, [(-u, v) for u, v in profile_xz][::-1], width, round_r=round_r,
                         round_segs=round_segs, mat=mc[0], color=mc[1], bevel=bevel, finalize=False,
                         cuts=cuts, round_only=round_only)
    xform(o, Matrix.Translation(V(loc)) @ Matrix.Rotation(math.radians(90), 4, 'Z'))
    return mesh.finalize(o, bevel=bevel, sharp_deg=40)


def rprism_y(name, profile_yz, length, loc=(0, 0, 0), mc=('M_CarPaint', 'hazard.orange'), round_r=0.05,
             round_segs=2, bevel=0.01, cuts=(), round_only=None, taper=None):
    """kv.rounded_prism: cross-section in YZ (CCW seen from +X) extruded along X."""
    o = kv.rounded_prism(name, profile_yz, length, round_r=round_r, round_segs=round_segs, mat=mc[0],
                         color=mc[1], bevel=bevel, finalize=False, cuts=cuts, round_only=round_only, taper=taper)
    xform(o, Matrix.Translation(V(loc)))
    return mesh.finalize(o, bevel=bevel, sharp_deg=40)


def arc_pts(cx, cy_, r, a0, a1, n):
    """Points on a circle arc (degrees), inclusive."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)),
             cy_ + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def rounded_rect(w, h, r, n=2, cx=0.0, cy_=0.0):
    """CCW rounded rectangle outline (2D)."""
    hw, hh = w / 2, h / 2
    pts = []
    for (x, y, a) in ((hw - r, -hh + r, -90), (hw - r, hh - r, 0), (-hw + r, hh - r, 90), (-hw + r, -hh + r, 180)):
        pts += arc_pts(cx + x, cy_ + y, r, a, a + 90, n)
    return pts


# ---------------------------------------------------------------- stripes
def _clip(poly, x0, y0, x1, y1):
    """Sutherland-Hodgman: clip a 2D polygon to the rectangle."""
    def clip_edge(pts, inside, inter):
        out = []
        for i in range(len(pts)):
            a, b = pts[i - 1], pts[i]
            ia, ib = inside(a), inside(b)
            if ib:
                if not ia:
                    out.append(inter(a, b))
                out.append(b)
            elif ia:
                out.append(inter(a, b))
        return out

    def ix(xc):
        return lambda a, b: (xc, a[1] + (b[1] - a[1]) * (xc - a[0]) / (b[0] - a[0]))

    def iy(yc):
        return lambda a, b: (a[0] + (b[0] - a[0]) * (yc - a[1]) / (b[1] - a[1]), yc)

    pts = list(poly)
    for inside, inter in ((lambda p: p[0] >= x0, ix(x0)), (lambda p: p[0] <= x1, ix(x1)),
                          (lambda p: p[1] >= y0, iy(y0)), (lambda p: p[1] <= y1, iy(y1))):
        if not pts:
            break
        pts = clip_edge(pts, inside, inter)
    return pts


def _area(p):
    return 0.5 * sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))


def stripes(name, origin, u, v, W, H, band=0.18, slope=1.0, phase=0.0, chevron=False, mc=('M_Base', 'hazard.yellow'),
            proud=0.012, thick=0.03, min_area=0.002):
    """Diagonal hazard stripes on the planar rectangle origin + s*u + t*v,
    s in [0, W], t in [0, H]; the face normal is u x v (stripes are proud of
    it). Bands of width `band` (measured along s) leaning by `slope`;
    `chevron` mirrors the right half so the stripes form a V. Returns a list
    of finalized slabs (only the coloured bands — put a contrasting backing
    plate behind)."""
    o, u, v = V(origin), V(u).normalized(), V(v).normalized()
    out = []
    period = band * 2
    halves = [(0.0, W / 2, 1.0), (W / 2, W, -1.0)] if chevron else [(0.0, W, 1.0)]
    k = 0
    for (s0, s1, sg) in halves:
        sl = slope * sg
        # band i occupies s in [a, a+band] at t=0, sheared by sl*t
        start = -H * abs(slope) - period + phase
        a = start
        while a < W + H * abs(slope) + period:
            quad = [(a, 0.0), (a + band, 0.0), (a + band + sl * H, H), (a + sl * H, H)]
            if chevron and sg < 0:
                # mirror around the centre so the V is symmetric
                quad = [(W - x, y) for x, y in quad][::-1]
            pc = _clip(quad, s0, 0.0, s1, H)
            if len(pc) >= 3 and abs(_area(pc)) > min_area:
                if _area(pc) < 0:
                    pc = pc[::-1]
                poly = [o + u * x + v * y for x, y in pc]
                out.append(kv.panel(f'{name}_{k}', poly, thickness=thick, proud=proud, mat=mc[0], color=mc[1],
                                    bevel=0))
                k += 1
            a += period
    return out


# ---------------------------------------------------------------- rail bits
def rail_wheel(name, R, loc, w=0.13, flange=0.035, segs=12, inner=1, color='metal.steel', tread='metal.aluminium'):
    """Flanged train wheel; the axle runs along Y (the train rolls along X).
    `inner` = +1 if the flange is on the +Y side, -1 for -Y."""
    hw = w / 2
    prof = [(-hw, 0.06), (-hw, R * 0.94), (-hw * 0.6, R), (hw * 0.55, R),
            (hw, R + flange), (hw * 1.25, R + flange * 0.8), (hw * 1.25, 0.06)]
    o = kv.lathe(name, prof, segs=segs, mat='M_Metal', color=color, closed=True,
                 part_mats={2: ('M_Metal', tread), 1: ('M_Metal', tread)})
    xform(o, Matrix.Translation(V(loc)) @ Matrix.Rotation(math.radians(90 * inner), 4, 'Z'))
    return mesh.finalize(o, bevel=0, sharp_deg=60)


def ladder(name, x, y, z0, z1, w=0.42, rungs=3, mc=('M_Base', 'hazard.yellow'), facing='y', rail=0.035):
    """Two stiles + rungs. facing 'y': ladder plane is XZ at y; 'x': plane YZ at x."""
    parts = []
    h = z1 - z0
    for s in (-1, 1):
        if facing == 'y':
            parts.append(bx(f'{name}_st{s}', (rail, rail, h), (x + s * w / 2, y, z0 + h / 2), mc, open=()))
        else:
            parts.append(bx(f'{name}_st{s}', (rail, rail, h), (x, y + s * w / 2, z0 + h / 2), mc, open=()))
    for i in range(rungs):
        z = z0 + h * (i + 0.5) / rungs
        if facing == 'y':
            parts.append(bx(f'{name}_r{i}', (w, rail * 0.8, rail * 0.8), (x, y, z), mc, open=('-x', '+x')))
        else:
            parts.append(bx(f'{name}_r{i}', (rail * 0.8, w, rail * 0.8), (x, y, z), mc, open=('-y', '+y')))
    return parts


def tag():
    K.tag_materials()


def banded_bar(name, x0, x1, w, h, band, colors, mat='M_Base', taper=0.0, chamfer=0.012, loc=(0, 0, 0),
               caps=(True, True), hex=False):
    """Bar along X from x0 to x1 (section w x h with chamfered corners),
    painted in bands of `band` metres cycling through palette `colors`,
    tapering linearly to (1 - taper) at x1. One cheap mesh, no bevel pass."""
    c = chamfer
    hw, hh = w / 2, h / 2
    prof = [(-hw + c, -hh), (hw - c, -hh), (hw, -hh + c), (hw, hh - c), (hw - c, hh), (-hw + c, hh),
            (-hw, hh - c), (-hw, -hh + c)]
    if hex:   # chamfer only the top corners (cheaper)
        prof = [(-hw, -hh), (hw, -hh), (hw, hh - c), (hw - c, hh), (-hw + c, hh), (-hw, hh - c)]
    bm = bmesh.new()
    xs = [x0]
    x = x0
    while x + band < x1 - 1e-6:
        x += band
        xs.append(x)
    xs.append(x1)
    rings = []
    for xv in xs:
        t = (xv - x0) / (x1 - x0)
        k = 1 - taper * t
        rings.append([bm.verts.new((xv, u * k, v * k)) for u, v in prof])
    band_faces = []
    for i in range(len(rings) - 1):
        A_, B_ = rings[i], rings[i + 1]
        fs = []
        for j in range(len(prof)):
            jj = (j + 1) % len(prof)
            fs.append(bm.faces.new((A_[j], A_[jj], B_[jj], B_[j])))
        band_faces.append(fs)
    if caps[0]:
        f0 = bm.faces.new(list(reversed(rings[0])))
        band_faces[0].append(f0)
    if caps[1]:
        band_faces[-1].append(bm.faces.new(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.index_update()
    groups = [[f.index for f in fs] for fs in band_faces]
    o = mesh._new_object(name, bm, mat, colors[0], (0, 0, 0))
    for i, g in enumerate(groups):
        mesh.paint(o, colors[i % len(colors)], faces=g)
    xform(o, Matrix.Translation(V(loc)))
    return mesh.finalize(o, bevel=0, sharp_deg=30)


def report(parts, label=''):
    """Print a per-part triangle table when GB_TRIS=1 (debug)."""
    import os
    if not os.environ.get('GB_TRIS'):
        return
    tot = totv = 0
    for o in sorted(parts, key=lambda o: -mesh.tri_count(o)):
        n = mesh.tri_count(o)
        me = o.data
        nr = me.corner_normals
        keys = set()
        for p in me.polygons:
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                v = nr[li].vector
                keys.add((vi, round(v.x, 2), round(v.y, 2), round(v.z, 2)))
        tot += n
        totv += len(keys)
        print(f'GB_TRIS {label:10s} {o.name:24s} {n:5d} tris {len(keys):5d} verts')
    print(f'GB_TRIS {label:10s} TOTAL {tot} tris {totv} verts')


# ---------------------------------------------------------------- decals
def decal(name, poly, mc=('M_Base', 'ink'), lift=0.0):
    """Single-sided flat polygon (world points, CCW seen from the outside),
    moved `lift` metres along its normal. For paint-like markings (stripes,
    seams, lettering) that sit 5-15 mm proud of a surface: no sides, no back."""
    poly = [V(p) for p in poly]
    n = kv._newell(poly)
    bm = bmesh.new()
    vs = [bm.verts.new(p + n * lift) for p in poly]
    bm.faces.new(vs)
    o = mesh._new_object(name, bm, mc[0], mc[1])
    return mesh.finalize(o, bevel=0, weighted=False)


def decal_rect(name, center, u, v, w, h, mc=('M_Base', 'ink'), lift=0.006):
    """Rectangle decal centred at `center` spanned by unit axes u (width) and
    v (height); the visible side faces u x v."""
    c, u, v = V(center), V(u).normalized(), V(v).normalized()
    pts = [c - u * w / 2 - v * h / 2, c + u * w / 2 - v * h / 2, c + u * w / 2 + v * h / 2, c - u * w / 2 + v * h / 2]
    return decal(name, pts, mc, lift)


def stripe_decals(name, origin, u, v, W, H, band=0.18, slope=1.0, phase=0.0, chevron=False,
                  mc=('M_Base', 'hazard.yellow'), lift=0.012, min_area=0.002):
    """Like stripes() but every band is a flat decal polygon (cheap)."""
    o, u, v = V(origin), V(u).normalized(), V(v).normalized()
    out = []
    period = band * 2
    halves = [(0.0, W / 2, 1.0), (W / 2, W, -1.0)] if chevron else [(0.0, W, 1.0)]
    k = 0
    for (s0, s1, sg) in halves:
        a = -H * abs(slope) - period + phase
        while a < W + H * abs(slope) + period:
            quad = [(a, 0.0), (a + band, 0.0), (a + band + slope * H, H), (a + slope * H, H)]
            if chevron and sg < 0:
                quad = [(W - x, y) for x, y in quad][::-1]
            pc = _clip(quad, s0, 0.0, s1, H)
            if len(pc) >= 3 and abs(_area(pc)) > min_area:
                if _area(pc) < 0:
                    pc = pc[::-1]
                out.append(decal(f'{name}_{k}', [o + u * x + v * y for x, y in pc], mc, lift))
                k += 1
            a += period
    return out


# ---------------------------------------------------------------- block lettering
FONT = {   # 3 x 5 block glyphs: rectangles (col, row, w, h) in cells, row 0 = bottom
    'G': [(0, 0, 3, 1), (0, 4, 3, 1), (0, 1, 1, 3), (2, 1, 1, 1), (1.4, 2, 1.6, 1)],
    'I': [(1, 0, 1, 5), (0, 0, 3, 1), (0, 4, 3, 1)],
    'X': [(0, 0, 1, 2), (2, 0, 1, 2), (1, 2, 1, 1), (0, 3, 1, 2), (2, 3, 1, 2)],
    '0': [(0, 0, 3, 1), (0, 4, 3, 1), (0, 1, 1, 3), (2, 1, 1, 3)],
    '1': [(1, 0, 1, 5), (0, 3, 1, 1)],
    '2': [(0, 0, 3, 1), (0, 2, 3, 1), (0, 4, 3, 1), (2, 3, 1, 1), (0, 1, 1, 1)],
    '4': [(2, 0, 1, 5), (0, 2, 2, 1), (0, 3, 1, 2)],
    '7': [(0, 4, 3, 1), (2, 0, 1, 4)],
    '8': [(0, 0, 3, 1), (0, 2, 3, 1), (0, 4, 3, 1), (0, 1, 1, 3), (2, 1, 1, 3), (0, 3, 1, 1), (2, 3, 1, 1)],
}


def glyphs(text, height, cell_gap=0.0, letter_gap=0.12):
    """Rectangles (du, dz, w, h) for blocky text `height` tall, starting at
    du = 0, vertically centred on dz = 0."""
    c = height / 5
    out = []
    x = 0.0
    for ch in text:
        for (cx, cz, w, h) in FONT[ch]:
            out.append((x + (cx + w / 2) * c, (cz + h / 2) * c - height / 2, w * c, h * c))
        x += 3 * c + letter_gap
    return out



def text_decals(name, text, start, u, height, mc=('M_Base', 'trim.white'), lift=0.008, letter_gap=None, space=None):
    """Block lettering on a vertical face: `start` = left end of the text
    baseline-centre line (vertical centre), reading along u; spaces allowed."""
    start, u = V(start), V(u).normalized()
    up = V((0, 0, 1))
    gap = height * 0.24 if letter_gap is None else letter_gap
    out = []
    x = 0.0
    for i, ch in enumerate(text):
        if ch == ' ':
            x += height * 0.6 if space is None else space
            continue
        for j, (du, dz, w, h) in enumerate(glyphs(ch, height, letter_gap=gap)):
            out.append(decal_rect(f'{name}{i}_{j}', start + u * (x + du) + up * dz, u, up, w, h, mc, lift))
        x += 3 * height / 5 + gap
    return out


# ---------------------------------------------------------------- rolling stock
RAIL_TOP = 0.18
GAUGE_Y = 0.7575            # rail centre |y| (1.435 between the inner faces of 80 mm heads)


def truck(name, xc, R=0.46, wheelbase=1.9, frame_y=0.97, mc=('M_Base', 'ink'), spring=('M_Base', 'hazard.yellow'),
          lite=False):
    """Two-axle bogie centred at x = xc: four wheels on the rails, cast side
    frames outside the wheels with journal boxes and a spring nest. Returns
    finalized parts (world space)."""
    P = []
    az = RAIL_TOP + R
    hb = wheelbase / 2
    for ax in (-hb, hb):
        for s in (-1, 1):
            w = cy(f'{name}_w{ax:+.1f}{s}', R, 0.13, (xc + ax, s * GAUGE_Y, az), ('M_Metal', 'metal.steel'), segs=12,
                   rot=(90, 0, 0))
            P.append(w)
    for s in (-1, 1):
        y = s * frame_y
        L = wheelbase + 2 * R * 0.95
        zb, zt = az - 0.20, az + 0.30
        prof = [(-L / 2, zb + 0.08), (-L / 2 + 0.25, zb), (-0.45, zb), (-0.3, zb - 0.1), (0.3, zb - 0.1), (0.45, zb),
                (L / 2 - 0.25, zb), (L / 2, zb + 0.08), (L / 2 - 0.1, zt), (-L / 2 + 0.1, zt)]
        f = mesh.prism(f'{name}_frame{s}', [(xc + u, v) for u, v in prof], 0.14, (0, y, 0), mat=mc[0], color=mc[1],
                       axis='Y')
        P.append(mesh.finalize(f, bevel=0 if lite else 0.02, sharp_deg=35))
        for ax in (-hb, hb):
            P.append(bx(f'{name}_jb{ax:+.1f}{s}', (0.30, 0.10, 0.30), (xc + ax, y + s * 0.10, az), mc,
                        bevel=0 if lite else 0.025, open=(('-y',) if s > 0 else ('+y',))))
        # spring nest in the frame window
        for k in ((0,) if lite else (-1, 1)):
            P.append(cy(f'{name}_spr{s}{k}', 0.085, 0.26, (xc + k * 0.16, y + s * 0.09, az + 0.02), spring, segs=8,
                        open=('-z', '+z')))
    # bolster across the truck
    P.append(bx(f'{name}_bolster', (0.55, 2 * frame_y, 0.22), (xc, 0, az + 0.18), mc, open=('-z',)))
    return P


def coupler(name, x_face, facing, z=0.86, mc=('M_Base', 'metal.steel')):
    """Knuckle coupler whose face is at x = x_face, pointing `facing` (+-1 along X)."""
    P = []
    P.append(bx(f'{name}_shank', (0.55, 0.16, 0.14), (x_face - facing * 0.38, 0, z), mc, open=(('+x',) if facing < 0 else ('-x',))))
    P.append(bx(f'{name}_head', (0.22, 0.34, 0.24), (x_face - facing * 0.11, 0.04, z), mc, bevel=0.03))
    return P


def small_wheel(name, R, w, loc, outer=1, segs=12, tyre=('M_Base', 'rubber'), cap=('M_Base', 'metal.aluminium'),
                mark=('M_Base', 'ink')):
    """Cheap chunky wheel for bots: tyre drum + hub cap on the `outer` side
    (+1 = +X) + a dark mark so the spin reads. Origin at the axle (spins
    about local X). Returns the joined, AO-baked object."""
    o = 1 if outer >= 0 else -1
    parts = [cy(f'{name}_tyre', R, w, (0, 0, 0), tyre, segs=segs, rot=(0, 90, 0)),
             cy(f'{name}_cap', R * 0.6, 0.02, (o * (w / 2 + 0.004), 0, 0), cap, segs=8, rot=(0, 90, 0),
                open=('-z',) if o > 0 else ('+z',)),
             bx(f'{name}_mark', (0.012, R * 0.9, R * 0.18), (o * (w / 2 + 0.012), 0, 0), mark,
                open=('-x',) if o > 0 else ('+x',))]
    gb.ao.bake(parts, rays=16, dist=max(0.1, R), strength=0.4, ground=False)
    obj = kv.join(parts, name)
    obj.location = loc
    return obj

"""_b6a_kit — package B6a's private house pieces and the variant-part build.

Built on gb.kit_house (shared, never edited) plus the wave-1 helpers
_a2_parts / _a8_kit / _a9_kit (imported, never edited).

Conventions are kit_house's: world space, the house faces -Y, origin on the
front lot line, wall-mounted pieces take `at` = a point ON THE WALL LINE and
`face`; every function returns a flat list of finalised objects; `lod=1`
gives a cheap version with the same silhouette.

Variant parts (docs/overhaul/CONTRACTS.md "Added for wave 2"): a house
function returns its optional parts in a dict {'dormer': [parts], ...}; the
build joins each group into a top-level node `var_<name>` parented to `lod0`.
AO is baked so the base never "remembers" a variant (a hidden part leaves no
shadow), while each variant is grounded against the base it sits on.

    def house(lod, rng):
        H = B.House()
        H.P += ...            # base parts      (H.S: the lap-sided subset)
        H.panes += ...        # breakable feature glass
        H.var('dormer', parts)  # optional part (lod0 only; ignored at lod1)
        H.anchors['porch'] = (x, y, z) ...
        return H
    def build(ctx): B.build(ctx, house, paint=('siding.x', 'trim.y', 'roof.z'))
"""
import math
import os
import random
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import gb
from gb import mesh, materials, kit_house as K
import _a2_parts as A2   # noqa: F401  (re-exported for the house scripts)
import _a8_kit as A8     # noqa: F401
import _a9_kit as A9     # noqa: F401

LIP = K.LIP
I4 = K.I4
SIDING, TRIM, ROOF, BRICK, GLASS, CONCRETE, DECK = K.SIDING, K.TRIM, K.ROOF, K.BRICK, K.GLASS, K.CONCRETE, K.DECK
BRICK_D = ('M_Brick', 'masonry.chimney')
STONE = ('M_Base', 'concrete.foundation')
PAVE = ('M_Base', 'concrete.sidewalk')
ALU = ('M_Base', 'metal.aluminium')
STEEL = ('M_Base', 'metal.steel')
WHITE = ('M_Base', 'trim.white')
INK = ('M_Base', 'ink')
WOOD = ('M_Base', 'wood.natural')
HEDGE = ('M_Base', 'foliage.hedge')
DARK = ('M_Glass', 'glass.dark')
LIT = ('M_Glass', 'glass.lit')
box, cyl, poly, prism, frame = K.box, K.cyl, K.poly, K.prism, K.frame


# --------------------------------------------------------------------------
# assembly
# --------------------------------------------------------------------------
class House:
    def __init__(self):
        self.P, self.S, self.panes = [], [], []
        self.V = {}          # variant name -> [parts]
        self.VS = {}         # variant name -> [lap-sided parts] (crease AO)
        self.anchors = {}

    def var(self, name, parts, siding=()):
        self.V.setdefault(name, []).extend(parts)
        self.VS.setdefault(name, []).extend(siding)
        return parts


def _ao(targets, occluders, rays=48, dist=1.4, strength=0.55, ground=True):
    """gb.ao.bake, but rays hit `occluders` while only `targets` are shaded."""
    occ = [o for o in occluders if o.type == 'MESH']
    targets = [o for o in targets if o.type == 'MESH']
    verts, polys = [], []
    for o in occ:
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
    hemi = gb.ao._fibonacci_hemisphere(rays)
    up = Vector((0, 0, 1))
    for o in targets:
        me = o.data
        attr = me.color_attributes.get(mesh.COL)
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
                v = cache.get(key)
                if v is None:
                    origin = (mw @ me.vertices[vi].co) + n * 0.01
                    rot = up.rotation_difference(n)
                    hit = 0.0
                    for d in hemi:
                        loc, _n, _i, t = tree.ray_cast(origin, rot @ d, dist)
                        if loc is not None:
                            hit += 1.0 - (t / dist)
                    v = hit / rays
                    cache[key] = v
                k = 1.0 - strength * v
                c = attr.data[li].color
                attr.data[li].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)


def _report(tag, H):
    if not os.environ.get('GB_B6A_TRIS'):
        return
    agg = {}
    for o in H.P + H.panes:
        k = o.name.split('_')[0].rstrip('0123456789-')
        agg[k] = agg.get(k, 0) + mesh.tri_count(o)
    print(f'GB_B6A {tag} ' + ' '.join(f'{k}={v}' for k, v in sorted(agg.items(), key=lambda kv: -kv[1])))


def build(ctx, house, paint=('siding.sage', 'trim.white', 'roof.brown')):
    """lod0 (+ var_* children) + window_pane (pivot at the glass centre) +
    lod1, and the anchors from H.anchors (lod0's). GB_B6A_VARS=none builds
    without the variant nodes (for 'all variants off' review renders)."""
    materials.mat('M_Siding', preview=paint[0])
    materials.mat('M_Trim', preview=paint[1])
    materials.mat('M_Roof', preview=paint[2])
    H = house(0, ctx.rng)
    _report('lod0', H)
    lowest(H.P + H.panes + [o for v in H.V.values() for o in v])
    K.tag_materials()
    base = H.P + H.panes
    _ao(base, base)
    if H.S:
        _ao(H.S, H.S, rays=24, dist=0.14, strength=0.45, ground=False)
    novar = os.environ.get('GB_B6A_VARS') == 'none'
    vnodes = []
    for vn in sorted(H.V):
        parts = H.V[vn]
        if novar:
            for o in parts:
                gb.ctx().objects.remove(o)
                import bpy
                bpy.data.objects.remove(o)
            continue
        _ao(parts, base + parts)
        if H.VS.get(vn):
            _ao(H.VS[vn], H.VS[vn], rays=24, dist=0.14, strength=0.45, ground=False)
        vnodes.append((vn, parts))
    lod0 = mesh.join(H.P, 'lod0')
    vt = {}
    for vn, parts in vnodes:
        v = mesh.join(parts, f'var_{vn}')
        v.parent = lod0
        v.matrix_parent_inverse = lod0.matrix_world.inverted()
        vt[vn] = mesh.tri_count(v)
    pane = mesh.join(H.panes, 'window_pane')
    c = sum((Vector(b) for b in pane.bound_box), Vector()) / 8
    pane.data.transform(Matrix.Translation(-c))
    pane.location = c

    H1 = house(1, random.Random(7))
    _report('lod1', H1)
    K.tag_materials()
    _ao(H1.P + H1.panes, H1.P + H1.panes, strength=0.5)
    lod1 = mesh.join(H1.P + H1.panes, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)} '
          f'vars={sum(vt.values())} ' + ' '.join(f'{k}={v}' for k, v in vt.items()))
    for k, v in H.anchors.items():
        gb.anchor(k, v)
    return H


def porchlight(lamp_at, face='front'):
    """anchor position for a K.lamp placed at `lamp_at` on a wall."""
    F = frame(lamp_at, face)
    return tuple(F @ Vector((0, -LIP - 0.14, 0)))


# --------------------------------------------------------------------------
# gable geometry helpers (canonical frame of K.gable_roof)
# --------------------------------------------------------------------------
class Gable:
    """Mirror of K.gable_roof's geometry so details can sit on its slopes.
    u = across the ridge (+ = +X for axis 'Y', + = +Y... see to_world),
    v = along the ridge."""

    def __init__(self, x0, x1, y0, y1, eave_z, ridge_z, axis='Y', eave=0.55, rake=0.4, thick=0.14):
        self.axis = axis
        if axis == 'Y':
            self.c, self.hw, self.a, self.b = (x0 + x1) / 2, (x1 - x0) / 2, y0, y1
        else:
            self.c, self.hw, self.a, self.b = (y0 + y1) / 2, (y1 - y0) / 2, x0, x1
        self.eave_z, self.ridge_z, self.eave, self.rake, self.thick = eave_z, ridge_z, eave, rake, thick
        self.s = (ridge_z - thick - eave_z) / self.hw
        self.ang = math.degrees(math.atan(self.s))
        self.W = self.hw + eave

    def ztop(self, u):
        return self.ridge_z - self.s * abs(u)

    def world(self, u, v, z):
        """canonical (u, v, z) -> world. axis 'Y': u -> +X. axis 'X': the
        kit rotates by -90 deg about Z, so u -> -Y (u>0 = front slope)."""
        if self.axis == 'Y':
            return (self.c + u, v, z)
        return (v, self.c - u, z)

    def rot(self, sd, extra=(0, 0, 0)):
        """Euler (deg) that lays a box's local X along the slope on side sd
        (box local Y runs along the ridge)."""
        if self.axis == 'Y':
            return (extra[0], sd * self.ang + extra[1], extra[2])
        # Ry tilts local X down the slope, Rz(-90) maps local X -> world -Y
        return (extra[0], sd * self.ang + extra[1], -90 + extra[2])


def on_slope(G, name, sd, u, v, size, lift, mc, bevel=0.0, open=()):
    """Box of `size` (across, along, up) lying on gable slope sd at canonical
    (u, v), its underside `lift` above the roof surface."""
    n = Vector((sd * math.sin(math.radians(G.ang)), 0, math.cos(math.radians(G.ang))))
    z = G.ztop(u) + lift + size[2] / 2 / n.z
    c = G.world(sd * abs(u), v, z)
    return box(name, size, c, mc=mc, bevel=bevel, rot=G.rot(sd), open=open)


def gable_gutters(name, G, sides=(1, -1), pipes=(), mc=TRIM, lod=0):
    """Gutter along each eave of a K.gable_roof (Gable G) and downpipes at
    `pipes` = [(sd, v), ...] that dog-leg back to the wall and run down it.
    lod=1: gutters only."""
    p = []
    L = G.b - G.a + 2 * G.rake
    vm = (G.a + G.b) / 2
    ze = G.ztop(G.W) - G.thick
    for sd in sides:
        u = sd * (G.W + 0.06)
        c = G.world(u, vm, ze + 0.02)
        sz = (0.14, L - 0.02, 0.13) if G.axis == 'Y' else (L - 0.02, 0.14, 0.13)
        p.append(box(f'{name}_g{sd}', sz, c, mc=mc, bevel=0 if lod else 0.02))
    if lod:
        return p
    for i, (sd, v) in enumerate(pipes):
        uo, uw = sd * (G.W + 0.06), sd * (G.hw + LIP + 0.06)
        z0 = ze - 0.05
        z1 = z0 - 0.45
        a, b = Vector(G.world(uo, v, z0)), Vector(G.world(uw, v, z1))
        mid, d = (a + b) / 2, b - a
        ln = d.length
        # dog-leg: a box whose local Z runs from a to b
        o = mesh.box(f'{name}_dl{i}', (0.08, 0.08, ln + 0.06), (0, 0, 0), mat=mc[0], color=mc[1])
        o.data.transform(Matrix.Translation(mid) @ Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4())
        p.append(mesh.finalize(o, bevel=0))
        bw = Vector(G.world(uw, v, 0.0))
        p.append(box(f'{name}_dp{i}', (0.08, 0.08, z1 - 0.3), (bw.x, bw.y, (z1 + 0.3) / 2), mc=mc, open=('-z', '+z')))
        out = Vector(G.world(uw + sd * 0.15, v, 0.0)) - bw
        o = mesh.box(f'{name}_sh{i}', (0.08, 0.08, 0.34), (0, 0, 0), mat=mc[0], color=mc[1])
        o.data.transform(Matrix.Translation(bw + out + Vector((0, 0, 0.2))) @
                         Vector((0, 0, 1)).rotation_difference((out.normalized() * 0.9 + Vector((0, 0, 1)) * 0.5).normalized())
                         .to_matrix().to_4x4())
        p.append(mesh.finalize(o, bevel=0))
        sp = bw + out * 2.4
        p.append(box(f'{name}_spl{i}', (0.32, 0.32, 0.05), (sp.x, sp.y, 0.025), mc=STONE, open=('-z',)))
    return p


def rect_gutters(name, x0, x1, y0, y1, z, edges='fblr', pipes=(), mc=TRIM, lod=0):
    """Gutters around (part of) a rectangle of eave edges at height z (top of
    the gutter at z); downpipes at [(x, y), ...] corner points run to the
    ground straight down."""
    p = []
    t = 0.14
    e = {'f': ((x0 + x1) / 2, y0 - t / 2, x1 - x0 + 2 * t, t), 'b': ((x0 + x1) / 2, y1 + t / 2, x1 - x0 + 2 * t, t),
         'l': (x0 - t / 2, (y0 + y1) / 2, t, y1 - y0), 'r': (x1 + t / 2, (y0 + y1) / 2, t, y1 - y0)}
    for k in edges:
        cx, cy, sx, sy = e[k]
        p.append(box(f'{name}_{k}', (sx, sy, 0.13), (cx, cy, z - 0.065), mc=mc, bevel=0 if lod else 0.02))
    if lod:
        return p
    for i, pp in enumerate(pipes):
        x, y = pp[0], pp[1]
        zt = z - 0.1
        if len(pp) == 4:
            # gutter outlet at (x, y) dog-legs back to the wall at (wx, wy)
            wx, wy = pp[2], pp[3]
            p.append(seg(f'{name}_dl{i}', (x, y, zt), (wx, wy, zt - 0.4), 0.08, 0.08, mc))
            x, y, zt = wx, wy, zt - 0.4
        p.append(box(f'{name}_dp{i}', (0.08, 0.08, zt - 0.3), (x, y, (zt + 0.3) / 2), mc=mc, open=('-z', '+z')))
        p.append(box(f'{name}_spl{i}', (0.32, 0.32, 0.05), (x, y, 0.025), mc=STONE, open=('-z',)))
    return p


def wall_pipe(name, at, z_top, face, mc=TRIM, lod=0):
    """Downpipe on a wall from z_top to the ground with a kick-out shoe."""
    if lod:
        return []
    F = frame(at, face)
    return [box(f'{name}_p', (0.08, 0.08, z_top - 0.3), (0, -LIP - 0.06, (z_top + 0.3) / 2), F, mc, open=('-z', '+z')),
            box(f'{name}_s', (0.08, 0.3, 0.08), (0, -LIP - 0.18, 0.28), F, mc, rot=(35, 0, 0)),
            box(f'{name}_spl', (0.32, 0.36, 0.05), (0, -LIP - 0.45, 0.025), F, STONE, open=('-z',))]


def seams(name, G, sides=(1, -1), step=0.48, mc=ROOF, lod=0):
    """Standing-seam ribs on a gable's slopes (metal roof)."""
    if lod:
        return []
    p = []
    L = G.b - G.a + 2 * G.rake
    n = max(2, int(L / step))
    ln = math.hypot(G.W, G.s * G.W) - 0.06
    for sd in sides:
        for i in range(1, n):
            v = G.a - G.rake + L * i / n
            p.append(on_slope(G, f'{name}{sd}_{i}', sd, G.W / 2, v, (ln, 0.035, 0.045), -0.005, mc, open=('-z',)))
    return p


def courses(name, G, sides=(1, -1), step=0.75, mc=ROOF, lod=0):
    """Shingle course steps: a thin lip every `step` down each slope so the
    roof reads as shingled rather than a slab (the AO darkens under each)."""
    if lod:
        return []
    p = []
    L = G.b - G.a + 2 * G.rake - 0.04
    vm = (G.a + G.b) / 2
    slope = math.hypot(G.W, G.s * G.W)
    n = max(1, int(slope / step))
    for sd in sides:
        for i in range(1, n):
            u = G.W * i / n
            p.append(on_slope(G, f'{name}{sd}_{i}', sd, u, vm, (0.16, L, 0.03), -0.012, mc, open=('-z',)))
    return p


def ridge_vent(name, G, frac=0.7, lod=0):
    """Low continuous ridge vent along the middle `frac` of the ridge."""
    if lod:
        return []
    L = (G.b - G.a) * frac
    vm = (G.a + G.b) / 2
    c = G.world(0, vm, G.ridge_z + 0.03)
    sz = (0.42, L, 0.08) if G.axis == 'Y' else (L, 0.42, 0.08)
    return [box(name, sz, c, mc=ROOF, bevel=0.025)]


def pipe_vent(name, x, y, z, h=0.35, r=0.06, lod=0):
    """Plumbing stack / exhaust vent poking out of a roof at surface z."""
    if lod:
        return []
    return [cyl(f'{name}_p', r, h + 0.2, (x, y, z + h / 2 - 0.1), mc=INK, segs=6, open=('-z',)),
            cyl(f'{name}_f', r * 2.4, 0.05, (x, y, z + 0.0), mc=INK, segs=6, open=('-z',))]


def box_vent(name, G, sd, u, v, lod=0):
    """Square roof vent (turtle) sitting on slope sd."""
    if lod:
        return []
    return [on_slope(G, f'{name}', sd, u, v, (0.46, 0.46, 0.16), -0.03, STEEL, bevel=0.03, open=('-z',))]


def ridge_chimney(name, x, y, z_base, top, w=0.9, d=0.6, mc=BRICK, lod=0):
    """Brick stack rising through a roof (z_base buried below the surface),
    corbel, concrete crown and flue tiles."""
    p = [box(f'{name}_stack', (w, d, top - z_base), (x, y, (top + z_base) / 2), mc=mc, bevel=0 if lod else 0.02, open=('-z',))]
    if lod:
        return p
    p.append(box(f'{name}_band', (w + 0.1, d + 0.1, 0.12), (x, y, top - 0.35), mc=mc, bevel=0.015))
    p.append(box(f'{name}_crown', (w + 0.12, d + 0.12, 0.08), (x, y, top + 0.04), mc=CONCRETE, bevel=0.02))
    p.append(box(f'{name}_flue', (0.24, 0.24, 0.24), (x - w * 0.2, y, top + 0.2), mc=('M_Brick', 'roof.terracotta'),
                 bevel=0.015, open=('-z',)))
    p.append(box(f'{name}_flue2', (0.2, 0.2, 0.16), (x + w * 0.22, y, top + 0.16), mc=('M_Brick', 'roof.terracotta'),
                 bevel=0.015, open=('-z',)))
    return p


# --------------------------------------------------------------------------
# small wall pieces
# --------------------------------------------------------------------------
def shutters(name, at, face, w, h, mc=ROOF, louvres=True, lod=0):
    """Pair of shutters beside a window of width w (casing incl.); `at` =
    wall point at sill height under the window centre. mc defaults to the
    roof paint so shutters change colour with the roof scheme."""
    F = frame(at, face)
    sw = min(0.46, max(0.3, w * 0.36))
    p = []
    for sd in (-1, 1):
        x = sd * (w / 2 + sw / 2 + 0.04)
        p.append(box(f'{name}_{sd}', (sw, 0.04, h), (x, -LIP - 0.02, h / 2), F, mc, bevel=0 if lod else 0.01, open=('+y',)))
        if lod:
            continue
        if louvres:
            n = max(3, int(h / 0.27))
            for i in range(1, n):
                z = h * i / n
                if abs(z - h / 2) < 0.08:
                    continue
                p.append(box(f'{name}_{sd}_l{i}', (sw - 0.1, 0.025, 0.05), (x, -LIP - 0.045, z), F, mc, rot=(-30, 0, 0),
                             open=('+y',)))
            p.append(box(f'{name}_{sd}_r', (sw - 0.1, 0.03, 0.07), (x, -LIP - 0.05, h / 2), F, mc, open=('+y',)))
        else:
            for k, (zb, zt) in enumerate(((0.09, h * 0.45), (h * 0.53, h - 0.09))):
                p.append(box(f'{name}_{sd}_f{k}', (sw - 0.12, 0.02, zt - zb), (x, -LIP - 0.05, (zb + zt) / 2), F, mc,
                             open=('+y',)))
        p.append(box(f'{name}_{sd}_h', (0.03, 0.05, 0.03), (sd * (w / 2 + 0.02), -LIP - 0.03, h * 0.8), F, STEEL))
    return p


def awning(name, at, face, w, depth=0.8, drop=0.55, stripes=('cloth.teal', 'cloth.white'), n=7, valance=0.18, lod=0):
    """Striped canvas awning: `at` = wall point at the top centre. Slopes out
    `depth` and down `drop`, closed triangular cheeks, scalloped-ish valance."""
    F = frame(at, face)
    p = []
    th = 0.03
    prof = [(0, 0), (-depth, -drop), (-depth, -drop - th), (0, -th)]     # (y, z) in local
    if lod:
        p.append(prism(f'{name}_sl', [(u, v) for u, v in prof], w, (0, 0, 0), F @ Matrix.Rotation(0, 4, 'Z'),
                       ('M_Base', stripes[0]), axis='X'))
        return p
    sw = w / n
    for i in range(n):
        x = -w / 2 + sw * (i + 0.5)
        col = ('M_Base', stripes[i % 2])
        p.append(prism(f'{name}_s{i}', prof, sw + 0.002, (x, 0, 0), F, col, axis='X'))
        p.append(box(f'{name}_v{i}', (sw + 0.002, 0.02, valance), (x, -depth - 0.01, -drop - valance / 2 + 0.01), F, col,
                     open=('+z',)))
    for sd in (-1, 1):
        tri = [(0, 0), (-depth, -drop), (-depth, -drop - valance), (0, -0.04)]
        p.append(prism(f'{name}_ch{sd}', tri, 0.02, (sd * (w / 2 + 0.01), 0, 0), F, ('M_Base', stripes[0]), axis='X'))
    p.append(box(f'{name}_bar', (w + 0.04, 0.05, 0.05), (0, -0.03, -0.02), F, STEEL))
    return p


def metal_awning(name, at, face, w, depth=0.75, drop=0.35, mc=WHITE, ribs=True, lod=0):
    """1960s aluminium awning with ribs and two support arms."""
    F = frame(at, face)
    prof = [(0, 0), (-depth, -drop), (-depth, -drop - 0.12), (-depth + 0.04, -drop - 0.12), (-depth + 0.04, -drop - 0.03),
            (0, -0.05)]
    p = [prism(f'{name}_sl', prof, w, (0, 0, 0), F, mc, axis='X', bevel=0 if lod else 0.01)]
    if lod:
        return p
    n = max(3, int(w / 0.3))
    ln = math.hypot(depth, drop)
    ang = math.degrees(math.atan2(drop, depth))
    for i in range(1, n):
        x = -w / 2 + w * i / n
        p.append(box(f'{name}_r{i}', (0.04, ln, 0.03), (x, -depth / 2, -drop / 2 + 0.012), F, mc, rot=(ang, 0, 0), open=('-z',)))
    for sd in (-1, 1):
        a = Vector((sd * (w / 2 - 0.08), -0.02, -drop - 0.5))
        b = Vector((sd * (w / 2 - 0.08), -depth + 0.06, -drop - 0.05))
        d = b - a
        p.append(box(f'{name}_arm{sd}', (0.03, d.length, 0.03), tuple((a + b) / 2), F, STEEL,
                     rot=(math.degrees(math.atan2(d.z, -d.y)) * -1, 0, 0)))
    return p


def sat_dish(name, at, face, lod=0):
    """Satellite dish on a short wall/fascia bracket: `at` = mount point on
    the wall line; dish looks out and up (south-ish = toward `face`)."""
    if lod:
        return []
    F = frame(at, face)
    p = [box(f'{name}_plate', (0.16, 0.04, 0.22), (0, -LIP - 0.02, 0), F, ALU, open=('+y',)),
         box(f'{name}_arm', (0.05, 0.42, 0.05), (0, -LIP - 0.23, 0.0), F, ALU),
         box(f'{name}_mast', (0.05, 0.05, 0.4), (0, -LIP - 0.42, 0.18), F, ALU)]
    o = mesh.cyl(f'{name}_dish', 0.34, 0.12, (0, 0, 0), mat='M_Base', color='trim.white', segs=12, radius_top=0.08)
    o.data.transform(F @ Matrix.Translation((0, -LIP - 0.56, 0.45)) @ Matrix.Rotation(math.radians(115), 4, 'X'))
    p.append(mesh.finalize(o, bevel=0, sharp_deg=50))
    p.append(box(f'{name}_lnb_arm', (0.03, 0.45, 0.03), (0, -LIP - 0.78, 0.36), F, ALU, rot=(-20, 0, 0)))
    p.append(box(f'{name}_lnb', (0.07, 0.1, 0.07), (0, -LIP - 0.98, 0.28), F, INK))
    return p


def condenser(name, at, face, lod=0):
    """Ground AC condenser on a pad against a wall, with its line set.
    `at` = wall point on the ground."""
    F = frame(at, face)
    p = [box(f'{name}_pad', (0.95, 0.85, 0.08), (0, -0.55, 0.04), F, STONE, bevel=0 if lod else 0.015, open=('-z',)),
         box(f'{name}_body', (0.78, 0.7, 0.72), (0, -0.55, 0.44), F, ALU, bevel=0 if lod else 0.03)]
    if lod:
        return p
    p.append(cyl(f'{name}_fan', 0.27, 0.04, (0, -0.55, 0.81), F, INK, segs=10, open=('-z',)))
    p.append(box(f'{name}_grille', (0.6, 0.02, 0.5), (0, -0.91, 0.42), F, STEEL, open=('+y',)))
    p.append(box(f'{name}_line', (0.06, 0.2, 0.06), (0.3, -0.12, 0.6), F, INK))
    p.append(box(f'{name}_lineup', (0.06, 0.06, 0.9), (0.3, -LIP - 0.04, 0.95), F, INK))
    p.append(box(f'{name}_disc', (0.22, 0.1, 0.3), (-0.55, -LIP - 0.05, 1.2), F, ALU, bevel=0.01, open=('+y',)))
    return p


def window_ac(name, at, face, lod=0):
    """Window air-conditioner hanging out under a sash (`at` = sill point)."""
    F = frame(at, face)
    p = [box(f'{name}_body', (0.6, 0.5, 0.38), (0, -0.2, 0.2), F, ALU, bevel=0 if lod else 0.02, open=('+y',))]
    if lod:
        return p
    p.append(box(f'{name}_grille', (0.5, 0.02, 0.28), (0, -0.46, 0.2), F, STEEL, open=('+y',)))
    p.append(box(f'{name}_brk', (0.5, 0.3, 0.03), (0, -0.15, -0.08), F, STEEL, rot=(30, 0, 0)))
    return p


def meter(name, at, face, lod=0):
    """Electric meter box + gas meter on a wall (`at` = wall point, ground)."""
    if lod:
        return []
    F = frame(at, face)
    return [box(f'{name}_box', (0.32, 0.14, 0.42), (0, -LIP - 0.07, 1.5), F, ALU, bevel=0.015, open=('+y',)),
            cyl(f'{name}_dial', 0.1, 0.1, (0, -LIP - 0.17, 1.52), F, GLASS, segs=8, rot=(90, 0, 0)),
            box(f'{name}_conduit', (0.06, 0.06, 1.3), (0, -LIP - 0.05, 0.65), F, STEEL),
            box(f'{name}_gas', (0.28, 0.2, 0.32), (0.55, -LIP - 0.18, 0.5), F, ('M_Base', 'hazard.yellow'), bevel=0.02),
            box(f'{name}_gpipe', (0.05, 0.05, 0.4), (0.55, -LIP - 0.18, 0.2), F, STEEL)]


def hose_reel(name, at, face, lod=0):
    """Wall spigot with a coiled green hose."""
    if lod:
        return []
    F = frame(at, face)
    o = mesh.cyl(f'{name}_coil', 0.2, 0.12, (0, 0, 0), mat='M_Base', color='foliage.lime', segs=10)
    o.data.transform(F @ Matrix.Translation((0, -LIP - 0.1, 0.55)) @ Matrix.Rotation(math.radians(90), 4, 'X'))
    return [box(f'{name}_bracket', (0.12, 0.08, 0.12), (0, -LIP - 0.04, 0.55), F, STEEL),
            mesh.finalize(o, bevel=0, sharp_deg=50),
            box(f'{name}_tail', (0.04, 0.5, 0.04), (0.12, -LIP - 0.35, 0.03), F, ('M_Base', 'foliage.lime'))]


def house_number(name, at, face, lod=0):
    return K.plaque(name, at, face, lod=lod)


# --------------------------------------------------------------------------
# porch furniture (variants)
# --------------------------------------------------------------------------
def swing(name, x, y, z_floor, z_ceiling, rot=0.0, mc=WOOD, lod=0):
    """Hanging porch swing centred at (x, y), seat 0.45 above the floor,
    chains to the ceiling. rot = degrees about Z (0: faces -Y)."""
    M = Matrix.Translation((x, y, z_floor)) @ Matrix.Rotation(math.radians(rot), 4, 'Z')
    zs = 0.45
    p = [box(f'{name}_seat', (1.3, 0.5, 0.06), (0, 0, zs), M, mc, bevel=0 if lod else 0.012),
         box(f'{name}_back', (1.3, 0.06, 0.45), (0, 0.24, zs + 0.24), M, mc, bevel=0 if lod else 0.012, rot=(-10, 0, 0))]
    if lod:
        return p
    for sd in (-1, 1):
        p.append(box(f'{name}_arm{sd}', (0.06, 0.48, 0.05), (sd * 0.62, 0.0, zs + 0.24), M, mc))
        p.append(box(f'{name}_armp{sd}', (0.05, 0.05, 0.22), (sd * 0.62, -0.2, zs + 0.12), M, mc))
        for k, yy in enumerate((-0.18, 0.22)):
            p.append(box(f'{name}_ch{sd}{k}', (0.02, 0.02, z_ceiling - z_floor - zs - 0.05),
                         (sd * 0.6, yy, (z_ceiling - z_floor + zs) / 2), M, STEEL, open=('-z', '+z')))
    p.append(box(f'{name}_cush', (1.15, 0.42, 0.08), (0, -0.02, zs + 0.07), M, ('M_Base', 'cloth.red'), bevel=0.02))
    return p


def rocker(name, x, y, z, rot=0.0, mc=WOOD, cushion='cloth.yellow', lod=0):
    """Rocking chair at (x, y, z) facing rot (deg about Z, 0 = faces -Y)."""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot), 4, 'Z')
    p = [box(f'{name}_seat', (0.5, 0.5, 0.05), (0, 0, 0.44), M, mc, bevel=0 if lod else 0.01),
         box(f'{name}_back', (0.5, 0.05, 0.62), (0, 0.27, 0.78), M, mc, rot=(-12, 0, 0), bevel=0 if lod else 0.01)]
    if lod:
        return p
    for sd in (-1, 1):
        p.append(box(f'{name}_run{sd}', (0.04, 0.85, 0.05), (sd * 0.22, 0.02, 0.05), M, mc, rot=(-4, 0, 0)))
        p.append(box(f'{name}_side{sd}', (0.04, 0.42, 0.36), (sd * 0.22, 0.0, 0.25), M, mc, open=('-z', '+z')))
        p.append(box(f'{name}_arm{sd}', (0.06, 0.55, 0.04), (sd * 0.25, 0.0, 0.68), M, mc, open=('-z',)))
        p.append(box(f'{name}_armp{sd}', (0.04, 0.04, 0.24), (sd * 0.25, -0.22, 0.56), M, mc, open=('-z', '+z')))
    p.append(box(f'{name}_cush', (0.44, 0.44, 0.06), (0, -0.01, 0.5), M, ('M_Base', cushion), open=('-z',)))
    return p


def wood_rail(name, a, b, z0, h=0.9, spacing=0.17, mc=TRIM, lod=0):
    """Square-baluster porch rail from a=(x, y) to b=(x, y) on z0."""
    ax, ay = a
    bx, by = b
    L = math.hypot(bx - ax, by - ay)
    ang = math.degrees(math.atan2(by - ay, bx - ax))
    mx, my = (ax + bx) / 2, (ay + by) / 2
    p = [box(f'{name}_top', (L, 0.1, 0.06), (mx, my, z0 + h - 0.03), mc=mc, rot=(0, 0, ang), bevel=0 if lod else 0.012)]
    if lod:
        return p
    p.append(box(f'{name}_bot', (L, 0.07, 0.06), (mx, my, z0 + 0.1), mc=mc, rot=(0, 0, ang)))
    n = max(1, int(L / spacing))
    for i in range(n):
        t = (i + 0.5) / n
        p.append(box(f'{name}_b{i}', (0.045, 0.045, h - 0.19), (ax + (bx - ax) * t, ay + (by - ay) * t, z0 + 0.13 + (h - 0.19) / 2),
                     mc=mc, rot=(0, 0, ang), open=('-z', '+z')))
    return p


def hanging_plant(name, x, y, z_top, lod=0):
    """Fern basket hanging on a chain from z_top."""
    p = [cyl(f'{name}_pot', 0.16, 0.16, (x, y, z_top - 0.75), mc=('M_Brick', 'roof.terracotta'), segs=7, r_top=0.2)]
    o = mesh.sphere(f'{name}_fern', 0.3, (x, y, z_top - 0.72), mat='M_Base', color='foliage.lime', segs=7, rings=4,
                    scale=(1.15, 1.15, 0.75))
    p.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    if not lod:
        p.append(box(f'{name}_ch', (0.02, 0.02, 0.5), (x, y, z_top - 0.25), mc=STEEL))
    return p


def solar(name, G, sd, v0, v1, u0, u1, lod=0):
    """Solar array on gable slope sd: from u0..u1 across (from the ridge) and
    v0..v1 along the ridge. Dark glass in a frame, cell grid lines."""
    p = []
    slope = math.hypot(1, G.s)
    across = (u1 - u0) * slope
    um, vm = (u0 + u1) / 2, (v0 + v1) / 2
    p.append(on_slope(G, f'{name}_rack', sd, um, vm, (across + 0.06, v1 - v0 + 0.06, 0.05), 0.04, ALU, open=('-z',)))
    p.append(on_slope(G, f'{name}_cells', sd, um, vm, (across - 0.04, v1 - v0 - 0.04, 0.03), 0.085, DARK, open=('-z',)))
    if lod:
        return p
    nv = max(1, round((v1 - v0) / 1.0))
    for i in range(1, nv):
        v = v0 + (v1 - v0) * i / nv
        p.append(on_slope(G, f'{name}_gv{i}', sd, um, v, (across - 0.04, 0.035, 0.02), 0.11, ALU, open=('-z',)))
    nu = max(1, round(across / 1.65))
    for i in range(1, nu):
        u = u0 + (u1 - u0) * i / nu
        p.append(on_slope(G, f'{name}_gu{i}', sd, u, vm, (0.035, v1 - v0 - 0.04, 0.02), 0.11, ALU, open=('-z',)))
    return p


def flat_solar(name, x0, x1, y0, y1, z, tilt=12, rows=2, lod=0):
    """Tilted panel rows on a flat / low roof (top surface z)."""
    p = []
    d = (y1 - y0) / rows
    for r in range(rows):
        yc = y0 + d * (r + 0.5)
        h = math.sin(math.radians(tilt)) * d * 0.8
        p.append(box(f'{name}_p{r}', (x1 - x0, d * 0.8, 0.05), ((x0 + x1) / 2, yc, z + 0.15 + h / 2), mc=DARK,
                     rot=(-tilt, 0, 0)))
        if not lod:
            p.append(box(f'{name}_f{r}', (x1 - x0 + 0.04, d * 0.82, 0.03), ((x0 + x1) / 2, yc, z + 0.12 + h / 2), mc=ALU,
                         rot=(-tilt, 0, 0)))
            for sd in (-1, 1):
                p.append(box(f'{name}_leg{r}{sd}', (0.06, 0.06, 0.15 + h), (x0 + 0.2 if sd < 0 else x1 - 0.2, yc + d * 0.3,
                                                                           z + (0.15 + h) / 2), mc=ALU, open=('-z',)))
    return p


def shrub(name, at, r=0.45, rng=None, flowers=None, lod=0):
    x, y, z = at
    return A2.shrub(name, (x, y, z + 0.075 * r), r=r, rng=rng, flowers=flowers, lod=lod)


def walk(name, x, y0, y1, w=1.0, z=0.0, lod=0):
    """Concrete front walk slab from y0 to y1 (thin, sits on the lawn)."""
    return [box(name, (w, y1 - y0, 0.04), (x, (y0 + y1) / 2, z + 0.02), mc=PAVE, bevel=0 if lod else 0.01, open=('-z',))]


def steps(name, x, y_top, z_top, n, w=1.4, tread=0.28, mc=CONCRETE, axis='-y', lod=0):
    """Flight of `n` risers descending from a landing edge at (x, y_top,
    z_top) toward -Y (axis '-y'), or along +/-X ('+x', '-x': x is then the
    landing edge and y the flight centre). Returns (parts, toe_coordinate)."""
    rh = z_top / n
    p = []
    for k in range(1, n):
        zt = z_top - k * rh
        m = k * tread - tread / 2
        if axis == '-y':
            c, sz = (x, y_top - m, zt / 2), (w, tread + 0.01, zt)
        elif axis == '+x':
            c, sz = (x + m, y_top, zt / 2), (tread + 0.01, w, zt)
        else:
            c, sz = (x - m, y_top, zt / 2), (tread + 0.01, w, zt)
        p.append(box(f'{name}_{k}', sz, c, mc=mc, bevel=0 if lod else 0.012, open=('-z',)))
    return p, (n - 1) * tread


# --------------------------------------------------------------------------
# hips
# --------------------------------------------------------------------------
def seg(name, a, b, w=0.14, h=None, mc=ROOF, bevel=0.0, open=()):
    """Box whose local Z runs from point a to point b (cross-section w x h)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    o = mesh.box(name, (w, h or w, d.length), (0, 0, 0), mat=mc[0], color=mc[1])
    K._drop(o, open)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.data.transform(Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4())
    return mesh.finalize(o, bevel=bevel)


class Hip:
    """Geometry of K.hip_roof(x0, x1, y0, y1, eave_z, ridge_z, eave, thick)."""

    def __init__(self, x0, x1, y0, y1, eave_z, ridge_z, eave=0.45, thick=0.12):
        self.x0, self.x1, self.y0, self.y1 = x0, x1, y0, y1
        self.hx, self.hy = (x1 - x0) / 2, (y1 - y0) / 2
        self.cx, self.cy = (x0 + x1) / 2, (y0 + y1) / 2
        self.short = min(self.hx, self.hy)
        self.s = (ridge_z - thick - eave_z) / self.short
        self.ridge_z, self.eave, self.thick, self.eave_z = ridge_z, eave, thick, eave_z
        self.zt = ridge_z - self.s * (self.short + eave)       # top surface at the eave edge
        self.rx, self.ry = (self.hx - self.short, 0) if self.hx >= self.hy else (0, self.hy - self.short)

    def z(self, x, y):
        """Top surface height at plan point (x, y) (inside the eave line)."""
        d = min(self.hx + self.eave - abs(x - self.cx), self.hy + self.eave - abs(y - self.cy))
        return self.zt + self.s * d

    def caps(self, name, w=0.15, lod=0):
        if lod:
            return []
        e = self.eave
        r0 = (self.cx - self.rx, self.cy - self.ry, self.ridge_z - 0.03)
        r1 = (self.cx + self.rx, self.cy + self.ry, self.ridge_z - 0.03)
        cs = [(self.x0 - e, self.y0 - e), (self.x1 + e, self.y0 - e), (self.x1 + e, self.y1 + e), (self.x0 - e, self.y1 + e)]
        p = []
        if self.rx or self.ry:
            p.append(seg(f'{name}_ridge', r0, r1, w, w, ROOF))
        for i, (x, y) in enumerate(cs):
            # each corner runs to the nearer ridge end
            rr = min((r0, r1), key=lambda r: (r[0] - x) ** 2 + (r[1] - y) ** 2)
            p.append(seg(f'{name}_hip{i}', (x, y, self.zt - 0.01), rr, w * 0.9, w * 0.9, ROOF))
        return p

    def gutters(self, name, edges='fblr', pipes=(), lod=0):
        e = self.eave
        return rect_gutters(name, self.x0 - e, self.x1 + e, self.y0 - e, self.y1 + e, self.zt - 0.03, edges, pipes, lod=lod)


def keep(parts, names):
    """Keep only the parts whose name ends with one of `names`; delete the
    rest from the scene (so they are not exported)."""
    import bpy
    out = []
    for o in parts:
        if any(o.name.endswith(n) for n in names):
            out.append(o)
        else:
            gb.ctx().objects.remove(o)
            bpy.data.objects.remove(o)
    return out


def lowest(parts):
    """Debug: the lowest few parts (GB_B6A_TRIS)."""
    if not os.environ.get('GB_B6A_TRIS'):
        return
    low = []
    for o in parts:
        if o.type == 'MESH' and len(o.data.vertices):
            low.append((min((o.matrix_world @ v.co).z for v in o.data.vertices), o.name))
    print('GB_B6A low ' + ' '.join(f'{n}={z:.3f}' for z, n in sorted(low)[:4]))


def hip_courses(name, R, step=0.8, lod=0):
    """Shingle course lips on all four slopes of a K.hip_roof (Hip R): a
    ring of thin strips every `step` up the slope."""
    if lod:
        return []
    p = []
    ang = math.degrees(math.atan(R.s))
    e = R.eave
    slope = math.hypot(1, R.s)
    k = 1
    while True:
        d = k * step / slope                      # plan inset from the eave edge
        if d > R.short + e - 0.35:
            break
        z = R.zt + R.s * (d + 0.076) - 0.008 + 0.015 / math.cos(math.radians(ang))
        x0, x1 = R.x0 - e + d, R.x1 + e - d
        y0, y1 = R.y0 - e + d, R.y1 + e - d
        w = 0.16
        for sd, y in ((-1, y0), (1, y1)):
            p.append(box(f'{name}_{k}y{sd}', (x1 - x0 - 0.1, w, 0.03), ((x0 + x1) / 2, y - sd * w / 2 * 0.95, z), mc=ROOF,
                         rot=(-sd * ang, 0, 0), open=('-z',)))
        for sd, x in ((-1, x0), (1, x1)):
            p.append(box(f'{name}_{k}x{sd}', (w, y1 - y0 - 0.1, 0.03), (x - sd * w / 2 * 0.95, (y0 + y1) / 2, z), mc=ROOF,
                         rot=(0, sd * ang, 0), open=('-z',)))
        k += 1
    return p

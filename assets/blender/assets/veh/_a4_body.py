"""_a4_body — lofted car bodies for the A4 road vehicles (private helper).

A body is a loft of cross-sections along Y (front at -Y). Each section is a
soft, symmetric "car section" built from a few numbers (see `section`), so
the sides bulge, tuck under at the sill and roll into the roof instead of
being one extruded side profile. Wheel arches are made by raising the
section bottom (`zb`) over each axle on densely sampled stations, which
gives round arches, and `arch_lip` adds a moulding that follows them.

    body = Loft('car', keys, ys, mat='M_CarPaint', color='paint.prius')
    body.obj                        finalized mesh
    body.pt(y, s) / body.nrm(y, s)  point / outward normal on the surface
    body.patch(name, (y0, y1), (s0, s1), ...)  thin shell that follows the
                                    surface (glass, cladding, seams, decals)

Surface parameter `s` runs round the section: 0 = left bottom edge, 9 = top
centre, 18 = right bottom edge (left = +X). Section points (left half):
    0 bottom edge   1 lower corner   2 widest   3 bulge   4 shoulder (belt)
    5 greenhouse base   6 side top   7 roof round   8 roof edge   9 top centre
Mirror for the right side with `S(s) = 18 - s`.
"""
import math
import bmesh
import bpy
from mathutils import Vector
import gb
from gb import mesh
from gb import kit_vehicle as kv

V = Vector
N = 10                      # points per half section (incl. top centre)
RING = 2 * N - 1            # 19 points round the ring
TOP = N - 1                 # s of the top centre


def S(s):
    """Mirror a left-side s onto the right side."""
    return 2 * TOP - s


PARAMS = ('zb', 'hwb', 'hw', 'zw', 'zs', 'hws', 'hwc', 'zt', 'hwt', 'rt', 'crown', 'rb')
DEFAULT = dict(rb=0.06, crown=0.02, rt=0.10)


def section(p):
    """Half section [(x, z)] * N from bottom edge to top centre.

    zb bottom, hwb bottom half-width, rb lower corner radius,
    hw / zw widest half-width and its height, zs / hws shoulder (belt line),
    hwc greenhouse half-width just above the belt, zt / hwt roof height and
    roof-edge half-width, rt roof-edge round, crown roof camber."""
    e = 0.004
    zb, hwb, rb = p['zb'], p['hwb'], p['rb']
    hw, zw, zs, hws = p['hw'], p['zw'], p['zs'], p['hws']
    hwc, zt, hwt, rt, crown = p['hwc'], p['zt'], p['hwt'], p['rt'], p['crown']
    z0 = zb
    z1 = zb + rb
    z2 = max(zw, z1 + e)
    z4 = max(zs, z2 + 2 * e)
    z3 = (z2 + z4) / 2
    gh = max(zt - z4, 0.02)                      # greenhouse height
    dz = min(0.035, gh * 0.2)
    z5 = z4 + dz
    rt = min(rt, gh * 0.45)
    z8 = max(zt, z5 + 3 * e)
    z6 = max(z8 - rt, z5 + e)
    z7 = max(z8 - rt * 0.32, z6 + e)
    # side of the greenhouse runs straight from hwc at z5 to hwt + rt at z6
    x6 = hwt + rt * 0.75
    x7 = hwt + rt * 0.28
    return [(hwb - rb * 0.9, z0), (hwb, z1), (hw, z2), (hw - (hw - hws) * 0.3, z3), (hws, z4),
            (hwc, z5), (x6, z6), (x7, z7), (hwt, z8), (0.0, z8 + crown)]


def lerp_keys(keys, y):
    """Linear interpolation of the parameter dicts in `keys` [(y, dict)]."""
    if y <= keys[0][0]:
        return dict(keys[0][1])
    for (ya, a), (yb, b) in zip(keys, keys[1:]):
        if ya <= y <= yb:
            u = 0.0 if yb == ya else (y - ya) / (yb - ya)
            return {k: a[k] + (b[k] - a[k]) * u for k in a}
    return dict(keys[-1][1])


def fill(keys):
    """Fill missing params of each key from the previous key / defaults."""
    out, prev = [], dict(DEFAULT)
    for y, p in keys:
        q = dict(prev)
        q.update(p)
        out.append((y, q))
        prev = q
    for y, q in out:
        missing = [k for k in PARAMS if k not in q]
        if missing:
            raise ValueError(f'key at y={y} misses {missing}')
    return out


def arch_stations(yc, R, A, sill, angles=(0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180)):
    """[(y, zb)] stations for a wheel arch centred on axle `yc` (traversed
    front -> rear, i.e. increasing y). Arch radius A about the axle (R high).
    Includes the vertical step from the sill at both ends."""
    pts = []
    for a in sorted(angles, reverse=True):          # 194 -> -14 : y increasing (cos)
        r = math.radians(a)
        pts.append((yc + A * math.cos(r), R + A * math.sin(r)))
    out = [(pts[0][0] - 0.004, sill)] + pts + [(pts[-1][0] + 0.004, sill)]
    return out


def _on_arch(f, a):
    c = f.center
    if abs(f.normal.x) > 0.3:
        return False
    if len(a) == 3 and not isinstance(a[0], (tuple, list)):
        yc, R, A = a
        return abs(math.hypot(c.y - yc, c.z - R) - A) < 0.02 and f.normal.dot(V((0, c.y - yc, c.z - R))) < 0
    pts = [V((0, y, z)) for y, z in a]
    cen = sum(pts, V((0, 0, 0))) / len(pts)
    p = V((0, c.y, c.z))
    d = min(_seg_dist(p, pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts)))
    return d < 0.02 and f.normal.dot(cen - p) > 0


def _seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (a + ab * t - p).length


class Loft:
    def __init__(self, name, keys, ys, mat='M_CarPaint', color='paint.sedan', zb=None, end_inset=None,
                 bevel=0.012, sharp_deg=48, cuts=(), arches=(), arch_segs=20, well_color='ink'):
        """keys: [(y, params)] (sparse; interpolated linearly). ys: station Y
        values, or (y, zb) pairs to override the section bottom (arches).
        end_inset=(front, rear): (dy, shrink) rounds the end caps by adding a
        station shrunk by `shrink` metres, `dy` beyond the first/last station."""
        keys = fill(keys)
        st = []
        for item in ys:
            y, zbo = (item if isinstance(item, tuple) else (item, None))
            p = lerp_keys(keys, y)
            if zbo is not None:
                p['zb'] = max(p['zb'], zbo)
            st.append((y, section(p)))
        if end_inset:
            f, r = end_inset
            if f:
                st.insert(0, (st[0][0] - f[0], self._shrink(st[0][1], f[1])))
            if r:
                st.append((st[-1][0] + r[0], self._shrink(st[-1][1], r[1])))
        self.st = [(y, [V((x, y, z)) for x, z in half] + [V((-x, y, z)) for x, z in reversed(half[:-1])])
                   for y, half in st]
        bm = bmesh.new()
        rings = [[bm.verts.new(p) for p in ring] for _, ring in self.st]
        for A, B in zip(rings, rings[1:]):
            for i in range(RING):
                j = (i + 1) % RING
                bm.faces.new((A[i], A[j], B[j], B[i]))
        caps = [bm.faces.new(rings[0]), bm.faces.new(list(reversed(rings[-1])))]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=caps, quad_method='BEAUTY', ngon_method='BEAUTY')
        for z in cuts:
            bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), dist=1e-5,
                                   plane_co=(0, 0, z), plane_no=(0, 0, 1))
        obj = kv._finish(name, bm, mat, color, recalc=True)
        # wheel arches: boolean a cylinder (along X) out of the body per axle
        cutters = []
        for k, a in enumerate(arches):
            if len(a) == 3 and not isinstance(a[0], (tuple, list)):
                yc, R, A = a
                c = mesh.cyl(f'{name}_archcut{k}', A, 4.0, (0, yc, R), mat=mat, color=color, segs=arch_segs,
                             rot=(0, 90, 0))
            else:                                   # polygon arch [(y, z)] (angular arches)
                c = mesh.prism(f'{name}_archcut{k}', list(a), 4.0, mat=mat, color=color, axis='X')
            cutters.append(c)
            m = obj.modifiers.new(f'arch{k}', 'BOOLEAN')
            m.operation = 'DIFFERENCE'
            m.object = c
            m.solver = 'EXACT'
        if cutters:
            mesh.apply_modifiers(obj)
            for c in cutters:
                gb.ctx().objects.remove(c)
                bpy.data.objects.remove(c)
            # arch tunnel faces -> dark well
            me = obj.data
            tunnel = [f.index for f in me.polygons if any(_on_arch(f, a) for a in arches)]
            if tunnel:
                kv.add_material(obj, 'M_Base', well_color, tunnel)
        self.obj = mesh.finalize(obj, bevel=bevel, sharp_deg=sharp_deg)
        self.mat, self.color = mat, color

    @staticmethod
    def _shrink(half, d):
        out = []
        n = len(half)
        for i, (x, z) in enumerate(half):
            zc = (half[0][1] + half[-1][1]) / 2
            x2 = max(0.0, x - d) if x > 0 else 0.0
            z2 = z + d * 0.8 if i <= 1 else (z - d * 0.6 if i >= n - 3 else z)
            out.append((x2, z2))
        return out

    # ---------------------------------------------------------- surface query
    def _ring_at(self, y):
        st = self.st
        if y <= st[0][0]:
            return st[0][1]
        for (ya, a), (yb, b) in zip(st, st[1:]):
            if ya <= y <= yb:
                u = 0.0 if yb - ya < 1e-9 else (y - ya) / (yb - ya)
                return [pa.lerp(pb, u) for pa, pb in zip(a, b)]
        return st[-1][1]

    def pt(self, y, s):
        ring = self._ring_at(y)
        s = max(0.0, min(RING - 1.0, s))
        i = min(int(math.floor(s)), RING - 2)
        return ring[i].lerp(ring[i + 1], s - i)

    def nrm(self, y, s, dy=0.01, ds=0.05):
        ty = self.pt(y + dy, s) - self.pt(y - dy, s)
        ts = self.pt(y, s + ds) - self.pt(y, s - ds)
        n = ts.cross(ty)
        if n.length < 1e-9:
            n = ty.cross(V((1, 0, 0)))
        n.normalize()
        p = self.pt(y, s)
        ring = self._ring_at(y)
        c = V((0, y, (ring[0].z + ring[TOP].z) / 2))
        if n.dot(p - c) < 0:
            n = -n
        return n

    def patch(self, name, yr, sr, mat='M_Glass', color='glass.dark', ny=4, ns=3, proud=0.008, thick=0.03,
              bevel=0.0, sharp_deg=40, finalize=True):
        """Shell following the surface over y in yr=(y0, y1) and s in sr=(s0, s1).
        Either range end may be a (bottom_value, top_value) pair to slant it
        along s (window pillars): yr=((y0_at_s0, y0_at_s1), y1)."""
        def val(v, u):
            return v[0] + (v[1] - v[0]) * u if isinstance(v, tuple) else v

        bm = bmesh.new()
        F, B = [], []
        for i in range(ny + 1):
            rf, rb = [], []
            for j in range(ns + 1):
                u = j / ns
                s = sr[0] + (sr[1] - sr[0]) * u
                y = val(yr[0], u) + (val(yr[1], u) - val(yr[0], u)) * i / ny
                p = self.pt(y, s)
                n = self.nrm(y, s)
                rf.append(bm.verts.new(p + n * proud))
                rb.append(bm.verts.new(p + n * (proud - thick)))
            F.append(rf)
            B.append(rb)
        for i in range(ny):
            for j in range(ns):
                bm.faces.new((F[i][j], F[i + 1][j], F[i + 1][j + 1], F[i][j + 1]))
                bm.faces.new((B[i][j], B[i][j + 1], B[i + 1][j + 1], B[i + 1][j]))
        for i in range(ny):
            bm.faces.new((F[i][0], B[i][0], B[i + 1][0], F[i + 1][0]))
            bm.faces.new((F[i][ns], F[i + 1][ns], B[i + 1][ns], B[i][ns]))
        for j in range(ns):
            bm.faces.new((F[0][j], F[0][j + 1], B[0][j + 1], B[0][j]))
            bm.faces.new((F[ny][j], B[ny][j], B[ny][j + 1], F[ny][j + 1]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        obj = kv._finish(name, bm, mat, color, recalc=False)
        if finalize:
            mesh.finalize(obj, bevel=bevel, sharp_deg=sharp_deg)
        return obj

    def seam(self, name, y, s0=1.4, s1=4.6, side=1, color='ink', w=0.012):
        sr = (s0, s1) if side > 0 else (S(s1), S(s0))
        return self.patch(name, (y - w / 2, y + w / 2), sr, mat='M_Base', color=color, ny=1, ns=2,
                          proud=0.003, thick=0.02)


def arch_lip(name, yc, R, A, x, angles=(0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180), mat='M_Base', color='rubber',
             r=0.035, r2=0.05, sill=None, segs=4):
    """Moulding that follows a wheel arch on the side at |x| (side by sign of x)."""
    pts = []
    for a in angles:
        t = math.radians(a)
        pts.append((x, yc + A * math.cos(t), R + A * math.sin(t)))
    if sill is not None:
        pts = [(x, pts[0][1], sill)] + pts + [(x, pts[-1][1], sill)]
    return kv.tube(name, pts, r, mat=mat, color=color, segs=segs, radius2=r2, side=(1, 0, 0), bevel=0.0)


def well(name, yc, R, A, hw):
    """Dark wheel-well drum filling an arch tunnel."""
    w = mesh.cyl(name, A - 0.015, 2 * hw, (0, yc, R), mat='M_Base', color='ink', segs=12, rot=(0, 90, 0))
    return mesh.finalize(w, bevel=0)


def box(name, size, loc, mat='M_Base', color='ink', bevel=0.0, rot=(0, 0, 0)):
    return mesh.finalize(mesh.box(name, size, loc, mat=mat, color=color, rot=rot), bevel=bevel)


def wheel(name, R, W, loc, outer, segs=14, rim_ratio=0.64, rim_mat='M_Metal', rim_color='metal.aluminium',
          slot_color='metal.steel', slots=3, tyre_color='rubber', dish=0.55):
    """Cheaper car wheel than kv.wheel (same look): chunky tyre + a dished
    hubcap with `slots` dark slots so the spin reads. Pivot at the axle,
    spins about local X; `outer` = +1 when the cap faces +X."""
    w = W / 2.0
    Rb = R * rim_ratio
    h = R - Rb
    o = 1 if outer >= 0 else -1
    prof = [(-0.86 * w, Rb), (-1.0 * w, Rb + 0.5 * h), (-0.62 * w, R),
            (0.62 * w, R), (1.0 * w, Rb + 0.5 * h), (0.86 * w, Rb)]
    tyre = kv.lathe(f'{name}_tyre', prof, segs=segs, closed=True, mat='M_Base', color=tyre_color,
                    part_mats={5: (rim_mat, rim_color)})
    mesh.finalize(tyre, bevel=0, sharp_deg=75)
    cap = [(o * 0.78 * w, Rb * 1.02), (o * 0.95 * w, Rb * dish), (o * 1.0 * w, 0.004)]
    hub = kv.lathe(f'{name}_hub', cap, segs=10, mat=rim_mat, color=rim_color, closed=True)
    mesh.finalize(hub, bevel=0, sharp_deg=50)
    parts = [tyre, hub]
    for k in range(slots):
        a = 2 * math.pi * (k + 0.25) / slots
        r = Rb * 0.62
        sl = mesh.box(f'{name}_slot{k}', (0.03, Rb * 0.42, Rb * 0.13), (o * 0.93 * w, r * math.cos(a), r * math.sin(a)),
                      mat='M_Base', color=slot_color, rot=(math.degrees(a) + 90, 0, 0))
        parts.append(mesh.finalize(sl, bevel=0))
    gb.ao.bake(parts, ground=False, dist=max(0.2, R * 0.8), strength=0.5)
    obj = kv.join(parts, name)
    obj.location = loc
    return obj


def stickers(name, rects, y, facing=1, color='ink', mat='M_Base'):
    """Flat sticker quads on a vertical +-Y facing surface at `y`: rects =
    [(w, h, x, z, rot_deg)], each rotated about the surface normal. One
    object, 2 tris per sticker (they lie on a panel, so no thickness needed)."""
    bm = bmesh.new()
    for w, h, x, z, rot in rects:
        a = math.radians(rot)
        c, s_ = math.cos(a), math.sin(a)
        corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        vs = [bm.verts.new((x + u * c - v * s_, y, z + u * s_ + v * c)) for u, v in corners]
        if facing < 0:
            vs = vs[::-1]
        f = bm.faces.new(vs if facing > 0 else vs)
    bm.normal_update()
    for f in bm.faces:
        if f.normal.y * facing < 0:
            f.normal_flip()
    obj = kv._finish(name, bm, mat, color, recalc=False)
    return mesh.finalize(obj, bevel=0)


def decal(name, polys, axis, offset, facing=1, color='ink', mat='M_Base'):
    """Flat convex polygon decals on a plane: axis 'x' (plane x = offset,
    polygon coords (y, z)) or 'y' (plane y = offset, coords (x, z)); facing
    = sign of the plane normal along that axis. Livery stripes, stickers."""
    bm = bmesh.new()
    for poly in polys:
        if axis == 'x':
            vs = [bm.verts.new((offset, u, v)) for u, v in poly]
        else:
            vs = [bm.verts.new((u, offset, v)) for u, v in poly]
        f = bm.faces.new(vs)
        f.normal_update()
        n = f.normal.x if axis == 'x' else f.normal.y
        if n * facing < 0:
            f.normal_flip()
    bm.normal_update()
    obj = kv._finish(name, bm, mat, color, recalc=False)
    return mesh.finalize(obj, bevel=0)

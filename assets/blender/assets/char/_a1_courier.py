"""A1 courier builder: the shared action-figure body of char_rider, made
parametric so each courier can have its own build, clothes and headwear.

Same construction rules as char_rider: every part is 100% weighted to ONE
bone, and every joint is closed by a rounded cap that belongs to the parent
bone (shoulder ball, elbow end of the upper sleeve, knee end of the thigh), so
nothing opens a gap when the clips bend the limbs.

    from _a1_courier import Courier
    c = Courier(arm, skin=('M_Skin', 'skin.e'), build=SLIM)
    c.head(...); c.arms(...); c.legs(...); ...; c.add('chest', obj)
    body = c.finish()
"""
import math
import os
import bmesh
from mathutils import Vector, Euler
import gb
from gb import rig, mesh
from gb import kit_vehicle as kv
import _toy as T

V = Vector
INK = ('M_Base', 'ink')
WHITE = ('M_Base', 'cloth.white')
SOLE = ('M_Base', 'rubber')

# body builds: radii / half-widths in metres (char_rider ~ 'regular')
SLIM = dict(arm_r=(0.058, 0.05, 0.047, 0.043), leg_r=(0.088, 0.074, 0.064, 0.052), shoulder=(0.07, 0.075, 0.07),
            hand=(0.046, 0.084, 0.10), head=(0.104, 0.11, 0.122), neck=0.044)
STOCKY = dict(arm_r=(0.072, 0.062, 0.058, 0.052), leg_r=(0.105, 0.09, 0.074, 0.058), shoulder=(0.09, 0.095, 0.085),
              hand=(0.054, 0.092, 0.105), head=(0.11, 0.116, 0.124), neck=0.05)


def patch(name, radii, centre, az, el, thick, mat, color, segs=(12, 6), rot=(0, 0, 0), bevel=0.0, inner=True):
    """Solid curved slab on an ellipsoid: azimuth range `az` (deg, 0 = front
    -Y, +90 = model's left +X) x elevation range `el` (deg), `thick` metres
    deep (inward). Visors, helmet shells, goggle bands. inner=False drops the
    inner surface (for strips that sit on a shell and never show it)."""
    rx, ry, rz = radii
    na, ne = segs
    bm = bmesh.new()
    rm = Euler([math.radians(a) for a in rot], 'XYZ').to_matrix()

    def pt(a, e, k):
        a, e = math.radians(a), math.radians(e)
        return rm @ V((k * rx * math.cos(e) * math.sin(a), -k * ry * math.cos(e) * math.cos(a), k * rz * math.sin(e)))

    kin = 1.0 - thick / min(radii)
    outer, inner = [], []
    for i in range(na + 1):
        a = az[0] + (az[1] - az[0]) * i / na
        outer.append([bm.verts.new(pt(a, el[0] + (el[1] - el[0]) * j / ne, 1.0)) for j in range(ne + 1)])
        inner.append([bm.verts.new(pt(a, el[0] + (el[1] - el[0]) * j / ne, kin)) for j in range(ne + 1)])
    for i in range(na):
        for j in range(ne):
            bm.faces.new((outer[i][j], outer[i + 1][j], outer[i + 1][j + 1], outer[i][j + 1]))
            if inner:
                bm.faces.new((inner[i][j + 1], inner[i + 1][j + 1], inner[i + 1][j], inner[i][j]))
    for i in range(na):     # bottom / top walls
        bm.faces.new((outer[i + 1][0], outer[i][0], inner[i][0], inner[i + 1][0]))
        bm.faces.new((outer[i][ne], outer[i + 1][ne], inner[i + 1][ne], inner[i][ne]))
    for j in range(ne):     # side walls
        bm.faces.new((outer[0][j], outer[0][j + 1], inner[0][j + 1], inner[0][j]))
        bm.faces.new((outer[na][j + 1], outer[na][j], inner[na][j], inner[na][j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh._new_object(name, bm, mat, color, centre)
    return mesh.finalize(o, bevel=bevel, sharp_deg=50)


class Courier:
    def __init__(self, arm, skin, build):
        self.arm = arm
        self.skin = skin
        self.b = build
        self.parts = {}

    def P(self, bone, t=0.5):
        return tuple(rig.bone_pos(self.arm, bone, t))

    def add(self, bone, *objs):
        self.parts.setdefault(bone, []).extend(objs)
        return objs[0] if objs else None

    # ---------------------------------------------------------------- head
    def head(self, hair=None, brows='hair.black', cheeks='skin.d', smile=True, earbuds=False, ears=True):
        """Toy head: skin ellipsoid, ears, eyes with glints, brows, nose,
        cheeks, smile. Returns the head centre."""
        S = self.skin
        rx, ry, rz = self.b['head']
        hc = (0, -0.008, 1.645)
        add = lambda *o: self.add('head', *o)
        add(T.ellipsoid('head', (rx, ry, rz), hc, *S, segs=12, rings=9))
        fy = hc[1] - ry          # face front
        for sx in (1, -1):
            if ears:
                add(T.ellipsoid(f'ear_{sx}', (0.022, 0.032, 0.04), (sx * (rx - 0.004), 0.004, 1.632), *S, segs=6, rings=4))
            add(T.ellipsoid(f'eye_{sx}', (0.017, 0.012, 0.024), (sx * 0.042, fy + 0.014, 1.648), *INK, segs=6, rings=4))
            add(T.ellipsoid(f'glint_{sx}', (0.006, 0.006, 0.007), (sx * 0.046, fy + 0.005, 1.657), *WHITE, segs=4, rings=3))
            if brows:
                add(kv.tube(f'brow_{sx}', [(sx * 0.024, fy + 0.014, 1.688), (sx * 0.064, fy + 0.022, 1.694)], 0.0075,
                            'M_Base', brows, segs=4, bevel=0))
            if cheeks:
                add(T.ellipsoid(f'cheek_{sx}', (0.022, 0.01, 0.016), (sx * 0.068, fy + 0.028, 1.605), 'M_Base', cheeks,
                                segs=6, rings=4))
        add(T.ellipsoid('nose', (0.02, 0.022, 0.024), (0, fy + 0.004, 1.622), *S, segs=6, rings=4))
        if smile:
            add(kv.tube('smile', [(-0.03, fy + 0.015, 1.592), (-0.012, fy + 0.009, 1.582), (0.012, fy + 0.009, 1.582),
                                  (0.03, fy + 0.015, 1.592)], 0.0055, *INK, segs=4, bevel=0))
        if hair:
            add(T.ellipsoid('hair', (rx + 0.004, ry - 0.002, 0.10), (0, 0.016, 1.665), 'M_Base', hair, segs=8, rings=6))
        return hc

    def neck(self, mat):
        self.add('neck', T.capsule('neck', (0, 0.005, 1.45), (0, 0.0, 1.56), self.b['neck'], self.b['neck'] - 0.002, *mat,
                                   segs=8, cap_rings=1))

    # ---------------------------------------------------------------- arms
    def arms(self, upper, lower, cuff=None, shoulder=None, glove=None):
        """Sleeves (mat tuples) + skin wrist + mitten hand (thumb forward).
        glove=(mat, color) replaces the skin hand."""
        r0, r1, r2, r3 = self.b['arm_r']
        hx, hy, hz = self.b['hand']
        hand = glove or self.skin
        for sd, sx in (('L', 1), ('R', -1)):
            sh = self.P(f'upper_arm_{sd}', 0.0)
            el = self.P(f'forearm_{sd}', 0.0)
            wr = self.P(f'hand_{sd}', 0.0)
            self.add(f'shoulder_{sd}', T.ellipsoid(f'shoulder_cap_{sd}', self.b['shoulder'], (sh[0] - sx * 0.01, 0.0, sh[2] - 0.01),
                                                   *(shoulder or upper), segs=8, rings=5))
            self.add(f'upper_arm_{sd}', T.capsule(f'sleeve_up_{sd}', (sh[0], 0, sh[2] - 0.04), el, r0, r1, *upper, segs=8))
            self.add(f'forearm_{sd}', T.capsule(f'sleeve_lo_{sd}', el, (wr[0], 0, wr[2] + 0.05), r2, r3, *lower, segs=8))
            self.add(f'forearm_{sd}', mesh.finalize(mesh.cyl(f'cuff_{sd}', r3 + 0.002, 0.04, (wr[0], 0, wr[2] + 0.035),
                                                            *(cuff or lower), segs=8), bevel=0))
            self.add(f'forearm_{sd}', T.capsule(f'wrist_{sd}', (wr[0], 0, wr[2] + 0.03), (wr[0], 0, wr[2] - 0.01), 0.033, 0.033,
                                                *hand, segs=6, cap_rings=1))
            self.add(f'hand_{sd}', T.rbox(f'hand_{sd}', (hx, hy, hz), (wr[0], 0.0, wr[2] - 0.055), 0.022, *hand))
            self.add(f'hand_{sd}', T.capsule(f'thumb_{sd}', (wr[0] - sx * 0.005, -0.035, wr[2] - 0.02),
                                             (wr[0] - sx * 0.012, -0.055, wr[2] - 0.07), 0.016, 0.014, *hand, segs=6, cap_rings=1))

    # ---------------------------------------------------------------- legs
    def legs(self, pants, cuff=None, stripe=None, knee_pad=None, pockets=None):
        """Long trousers to the ankle (thigh capsule closes the knee, shin
        capsule to a cuff). stripe=(mat, color) runs down the outer seam;
        pockets=(mat, color) adds cargo pockets on the thighs."""
        r0, r1, r2, r3 = self.b['leg_r']
        for sd, sx in (('L', 1), ('R', -1)):
            hp = self.P(f'thigh_{sd}', 0.0)
            kn = self.P(f'shin_{sd}', 0.0)
            x = hp[0]
            self.add(f'thigh_{sd}', T.capsule(f'thigh_{sd}', (x, 0.0, hp[2] - 0.02), kn, r0, r1, *pants, segs=8))
            self.add(f'shin_{sd}', T.capsule(f'shin_{sd}', kn, (x, 0, 0.19), r2, r3, *pants, segs=8))
            self.add(f'shin_{sd}', mesh.finalize(mesh.cyl(f'ankle_cuff_{sd}', r3 + 0.006, 0.05, (x, 0, 0.19), *(cuff or pants),
                                                          segs=8), bevel=0))
            if stripe:
                ox = x + sx * (r0 - 0.012)
                self.add(f'thigh_{sd}', mesh.finalize(mesh.box(f'stripe_up_{sd}', (0.02, 0.022, 0.36), (ox + sx * 0.006, 0, 0.73),
                                                               *stripe, rot=(0, -sx * 1.5, 0)), bevel=0))
                ox = x + sx * (r2 - 0.008)
                self.add(f'shin_{sd}', mesh.finalize(mesh.box(f'stripe_lo_{sd}', (0.02, 0.022, 0.30), (ox + sx * 0.004, 0, 0.36),
                                                              *stripe, rot=(0, -sx * 1.0, 0)), bevel=0))
            if pockets:
                self.add(f'thigh_{sd}', mesh.finalize(mesh.box(f'pocket_{sd}', (0.04, 0.12, 0.13), (x + sx * (r0 - 0.002), 0.0, 0.70),
                                                               *pockets), bevel=0))
                self.add(f'thigh_{sd}', mesh.finalize(mesh.box(f'pocket_flap_{sd}', (0.046, 0.125, 0.03),
                                                               (x + sx * (r0 + 0.001), 0.0, 0.76), *pockets), bevel=0))
            if knee_pad:
                self.add(f'thigh_{sd}', T.ellipsoid(f'knee_{sd}', (0.07, 0.04, 0.07), (x, -0.06, kn[2] + 0.01), *knee_pad,
                                                    segs=8, rings=5))

    def shoes(self, upper=WHITE, sole=SOLE, accent=None, high=False, toe=None):
        """Chunky sneakers on the foot bones (high=True: high-tops)."""
        for sd, sx in (('L', 1), ('R', -1)):
            x = self.P(f'thigh_{sd}', 0.0)[0]
            self.add(f'foot_{sd}', T.rbox(f'shoe_{sd}', (0.122, 0.275, 0.11), (x, -0.062, 0.075), 0.05, *upper))
            self.add(f'foot_{sd}', T.rbox(f'sole_{sd}', (0.128, 0.29, 0.04), (x, -0.062, 0.02), 0.016, *sole, segs=1))
            if high:
                self.add(f'foot_{sd}', T.capsule(f'hightop_{sd}', (x, 0.03, 0.08), (x, 0.015, 0.17), 0.06, 0.06, *upper,
                                                 segs=8, cap_rings=1))
            if accent:
                self.add(f'foot_{sd}', T.rbox(f'swoosh_{sd}', (0.116, 0.12, 0.022), (x, -0.035, 0.07), 0.01, *accent, segs=1,
                                              rot=(12, 0, 0)))
            if toe:
                self.add(f'foot_{sd}', T.rbox(f'toe_{sd}', (0.118, 0.07, 0.05), (x, -0.17, 0.06), 0.02, *toe, segs=1))

    # ---------------------------------------------------------------- finish
    def finish(self):
        for bone, objs in self.parts.items():
            gb.ao.bake(objs, ground=False, rays=32, dist=0.12, strength=0.45)
        if os.environ.get('GB_TRIS'):
            tot = 0
            for bone, objs in sorted(self.parts.items()):
                for o in objs:
                    tot += mesh.tri_count(o)
                    print(f'GB_TRIS {bone:14s} {o.name:22s} {mesh.tri_count(o)}')
            print('GB_TRIS total', tot)
        return rig.skin_rigid(self.arm, self.parts)

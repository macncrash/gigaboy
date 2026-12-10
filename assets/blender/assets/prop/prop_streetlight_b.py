"""prop_streetlight_b — utilitarian cobra-head light on a wooden pole, 8 m.

The plain municipal light most suburbs actually have: a creosoted pole, a
long galvanised mast arm with a tie rod reaching 2.0 m over the road (-Y),
and a flat aluminium cobra head with a glowing refractor under it. A photo
cell on top, a small fuse box low on the pole. Taller and leaner than the
cast-iron `prop_streetlight`.

Like `prop_streetlight` the arm points along three.js +Z: on a kerb at
x = side * 4.6 use rotation.y = -side * PI / 2.
"""
import os
import sys
import math
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
import _b6d_kit as b  # noqa: E402

POLE = ('M_Wood', 'foliage.bark')
GALV = ('M_Base', 'metal.aluminium')
DARK = ('M_Base', 'metal.steel')
LENS = ('M_Emit', 'emit.lamp')
TOP = 8.0
ARM_Z = 7.35
HEAD_Y = -2.05


def head_ring(y, w, ht, hb, zc):
    pts = []
    for i in range(5):
        a = math.pi * i / 4
        pts.append(Vector((math.cos(a) * w, y, zc + math.sin(a) * ht)))
    pts.append(Vector((-w, y, zc - hb)))
    pts.append(Vector((w, y, zc - hb)))
    return pts


def build(ctx):
    P = []
    P.append(b.lathe('pole', [(0.15, 0.0), (0.142, 1.0), (0.11, TOP - 0.04), (0.08, TOP)], 8, POLE, sharp=50,
                     paints=[('foliage.mulch', lambda c, n: c.z < 0.9)]))
    # mast arm: a clamp, the rising arm and the tie rod
    P.append(b.lathe('clamp', [(0.125, ARM_Z - 0.12), (0.125, ARM_Z + 0.12)], 8, GALV, cap_top=False, sharp=60))
    arm = [(0, -0.1, ARM_Z), (0, -0.8, ARM_Z + 0.16), (0, -1.6, ARM_Z + 0.24), (0, -1.86, ARM_Z + 0.25)]
    P.append(b.tube('arm', arm, 0.04, GALV, n=6, r_end=0.034))
    P.append(b.tube('tie', [(0, -0.1, ARM_Z - 0.55), (0, -1.05, ARM_Z + 0.18)], 0.016, GALV, n=4))
    P.append(b.lathe('clamp2', [(0.122, ARM_Z - 0.62), (0.122, ARM_Z - 0.5)], 8, GALV, cap_top=False, sharp=60))
    # cobra head (lofted along -Y), refractor underneath
    zc = ARM_Z + 0.22
    secs = [(-1.80, 0.07, 0.05, 0.03), (-1.92, 0.16, 0.09, 0.04), (-2.15, 0.21, 0.10, 0.05),
            (-2.42, 0.17, 0.07, 0.04), (-2.52, 0.08, 0.035, 0.03)]
    rings = [head_ring(y, w, ht, hb, zc) for y, w, ht, hb in secs]
    P.append(b.loft('head', rings, GALV, cap_start=True, cap_end=True, sharp=50))
    zb = zc - 0.05
    P.append(b.lathe('lens', [(0.0, zb - 0.06), (0.12, zb - 0.04), (0.15, zb + 0.01)], 8, LENS,
                     at=(0, HEAD_Y - 0.08, 0), sy=1.45, cap_top=False, sharp=80))
    P.append(b.cy('photocell', 0.035, 0.06, (0, -2.02, zc + 0.12), DARK, segs=6))
    # pole hardware
    P.append(b.bx('fusebox', (0.16, 0.1, 0.26), (0, -0.19, 2.9), DARK, bevel=0.015))
    P.append(b.tube('conduit', [(0, -0.16, 2.75), (0, -0.16, 0.6)], 0.018, DARK, n=4))
    P.append(b.bx('tag', (0.1, 0.02, 0.14), (0, -0.15, 1.75), ('M_Base', 'trim.white'), bevel=0))
    b.finish(P, rays=32, dist=0.5)
    glow = (0, HEAD_Y - 0.08, zb - 0.06)
    gb.anchor('glow_lamp', glow)
    gb.anchor('lamp', glow)

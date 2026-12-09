"""prop_streetlight — small-town cast-iron streetlight, 5.0 m, arm 1.2 m.

Stepped octagonal plinth, fluted tapering shaft with brass collars and a ball
finial, a swan-neck arm with a scroll brace reaching over the road toward -Y
(three.js +Z, the model's front), and a cobra-head lamp housing whose
refractor bowl (M_Emit) hangs under it so it reads from the side and from
above at night. `anchor_glow_lamp` sits at the bottom of the bowl
(`anchor_lamp` duplicates it for the old placeholder contract).

In three.js the arm points along +Z; to reach over the road from a kerb at
x = side * 4.6 use rotation.y = -side * PI / 2 (the +X kerb gets -PI/2).
"""
import os
import sys
import math
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

IRON = ('M_Base', 'trim.forest')
BRASS = ('M_Base', 'door.yellow')
LENS = ('M_Emit', 'emit.lamp')

HEAD_Y = -1.27          # lamp centre along the arm (from the pole axis)
HEAD_Z = 4.70


def head_ring(y, w, ht, hb, zc):
    """Cobra-head cross-section in XZ at y: domed top, flat chamfered belly."""
    pts = []
    for i in range(5):                       # dome, +X to -X
        a = math.pi * i / 4
        pts.append(Vector((math.cos(a) * w, y, zc + math.sin(a) * ht)))
    pts.append(Vector((-w * 0.92, y, zc - hb * 0.6)))
    pts.append(Vector((-w * 0.7, y, zc - hb)))
    pts.append(Vector((w * 0.7, y, zc - hb)))
    pts.append(Vector((w * 0.92, y, zc - hb * 0.6)))
    return pts


def build(ctx):
    P = []
    # plinth: footing, stepped octagonal base with a chamfered shoulder
    P.append(k.lathe('plinth', [(0.22, 0.0), (0.22, 0.07), (0.16, 0.12), (0.16, 0.38), (0.105, 0.50)],
                     8, IRON, cap_top=False, sharp=30))
    P.append(k.lathe('collar0', [(0.118, 0.49), (0.118, 0.57)], 8, BRASS, cap_top=False, sharp=30))
    # fluted shaft (8 flutes), tapering
    P.append(k.lathe('shaft', [(0.10, 0.56), (0.074, 4.40)], 16, IRON, star=0.13, cap_top=False, sharp=25))
    # mid band, top collar with cap, finial
    P.append(k.lathe('collar1', [(0.094, 2.45), (0.094, 2.54)], 8, BRASS, cap_top=False, sharp=30))
    P.append(k.lathe('cap', [(0.104, 4.36), (0.104, 4.50), (0.125, 4.55), (0.065, 4.65), (0.0, 4.68)], 8, IRON, sharp=30))
    P.append(k.lathe('finial', [(0.05, 4.66), (0.05, 4.71), (0.0, 4.82)], 6, BRASS, sharp=60))
    # swan-neck arm from the top collar out over the road (-Y)
    arm = [Vector((0, -0.06, 4.44)), Vector((0, -0.30, 4.57)), Vector((0, -0.62, 4.68)),
           Vector((0, -0.90, 4.72)), Vector((0, -1.06, 4.72))]
    P.append(k.tube('arm', arm, 0.042, IRON, n=6, r_end=0.036, caps=(False, False)))
    # brace under the arm with a brass ring where it meets
    brace = [Vector((0, -0.07, 3.96)), Vector((0, -0.22, 4.22)), Vector((0, -0.38, 4.45)), Vector((0, -0.50, 4.64))]
    P.append(k.tube('brace', brace, 0.022, IRON, n=4, caps=(False, False)))
    P.append(k.tube('knot', [Vector((0, -0.38, 4.38)), Vector((0, -0.42, 4.47))], 0.034, BRASS, n=6, caps=(True, True)))
    # cobra-head housing, lofted along -Y; brass band where it meets the arm
    secs = [(-1.02, 0.05, 0.045, 0.035), (-1.10, 0.13, 0.085, 0.05), (-1.28, 0.18, 0.11, 0.055),
            (-1.48, 0.15, 0.08, 0.05), (-1.58, 0.075, 0.045, 0.035)]
    rings = [head_ring(y, w, ht, hb, HEAD_Z) for y, w, ht, hb in secs]
    P.append(k.loft('head', rings, IRON, cap_start=True, cap_end=True, sharp=50))
    P.append(k.tube('neck', [Vector((0, -1.0, HEAD_Z)), Vector((0, -1.08, HEAD_Z))], 0.056, BRASS, n=6,
                    caps=(False, False)))
    # refractor bowl: a shallow glowing dome under the belly
    zb = HEAD_Z - 0.05
    P.append(k.lathe('lens', [(0.0, zb - 0.075), (0.095, zb - 0.055), (0.12, zb + 0.01)],
                     8, LENS, at=(0, HEAD_Y - 0.02, 0), sy=1.5, cap_top=False, sharp=80))
    k.stable_normals(P)
    gb.ao.bake(P, rays=48, dist=0.4, strength=0.5)
    lod0 = mesh.join(P, 'lod0')
    glow = (0, HEAD_Y - 0.02, zb - 0.075)
    gb.anchor('glow_lamp', glow)
    gb.anchor('lamp', glow)
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

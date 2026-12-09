"""pickup_cash — Double Tips: a loose stack of three banded bundles of bills,
the top band printed with a big "$" (on the lid and on both long faces).

Origin at the centre of the object (it floats and spins above the road).
"""
import math
import os
import sys

from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh  # noqa: E402
from gb import kit_house as K  # noqa: E402
import _a7_kit as A  # noqa: E402

BILL = ('M_Base', 'grass.lawn')
EDGE = 'siding.mint'          # the stacked paper edges
BAND = ('M_Base', 'trim.white')
INK = ('M_Base', 'foliage.pine')
L, W, H = 0.58, 0.3, 0.125    # one bundle


def dollar(name, M, s=1.0):
    """'$' printed on a face (decal frame, centred, s = height / 0.2)."""
    up = A.arc(0, 0.05 * s, 0.048 * s, 15, 270, 5)
    lo = A.arc(0, -0.05 * s, 0.048 * s, 90, -165, 5)[1:]
    return [A.ribbon(name, up + lo, 0.026 * s, 0.003, INK, M=M, walls=False),
            A.ribbon(name + '_bar', [(0, -0.125 * s), (0, 0.125 * s)], 0.018 * s, 0.002, INK, M=M, walls=False)]


def bundle(i, at, rz, band_w, marks=False):
    M = A.rot(rz=rz, at=at)
    o = mesh.box(f'bundle{i}', (L, W, H), (0, 0, 0), mat=BILL[0], color=BILL[1])
    mesh.paint(o, EDGE, faces=[p.index for p in o.data.polygons if abs(p.normal.x) > 0.5])
    P = [A._finish(o, M, 0.012, 35.0)]
    P.append(A.box(f'band{i}', (band_w, W + 0.008, H + 0.008), (0, 0, 0), BAND, M=M, open=('+x', '-x')))
    if marks:
        P += dollar(f'usd_top{i}', M @ A.on_face('top', H / 2 + 0.004), 0.95)
        for f in ('front', 'back'):
            P += dollar(f'usd_{f}{i}', M @ A.on_face(f, W / 2 + 0.004), 0.46)
    return P


def build(ctx):
    P = bundle(0, (0.0, 0.0, 0.0), 0.0, 0.1)
    P += bundle(1, (0.02, 0.025, H), 10.0, 0.1)
    P += bundle(2, (-0.01, -0.01, 2 * H), -7.0, 0.16, marks=True)
    A.report('cash', P)
    A.ao(P, dist=0.12, strength=0.45)
    o = mesh.join(P, 'lod0')
    A.recentre(o)

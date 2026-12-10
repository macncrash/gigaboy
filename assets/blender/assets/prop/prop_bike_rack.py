"""prop_bike_rack — two inverted-U staples on a base rail, one bike locked.

Galvanised staples 0.85 m tall bolted to a flat rail along X; a teal
commuter bike stands against the first staple with a yellow U-lock through
its frame. Sidewalk outside the corner shop or the bus stop. Bikes run
along Y (front toward -Y), staples face the same way.
"""
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402
import _b6d_bike as bk  # noqa: E402

GALV = ('M_Base', 'metal.aluminium')
FRAME = ('M_Base', 'door.teal')
LOCK = ('M_Base', 'hazard.yellow')
XS = (-0.45, 0.45)


def build(ctx):
    P = []
    for sy in (-1, 1):
        P.append(b.bx(f'rail{sy}', (1.3, 0.08, 0.02), (0, sy * 0.3, 0.01), GALV, bevel=0))
    for i, x in enumerate(XS):
        pts = [Vector((x, -0.3, 0.0)), Vector((x, -0.3, 0.72)), Vector((x, -0.2, 0.84)), Vector((x, 0.2, 0.84)),
               Vector((x, 0.3, 0.72)), Vector((x, 0.3, 0.0))]
        P.append(b.tube(f'staple{i}', pts, 0.024, GALV, n=4, sharp=60))
    bx0 = XS[0] - 0.09
    F, W = bk.bike('bike', FRAME, x=bx0, y=0.0, stand=False, fenders=False, segs=10)
    P += F + W['front'] + W['rear']
    # U-lock from the down tube round the staple
    P.append(b.tube('ulock', [Vector((bx0, -0.12, 0.62)), Vector((XS[0] + 0.03, -0.12, 0.62)),
                              Vector((XS[0] + 0.03, -0.12, 0.42)), Vector((bx0, -0.12, 0.42))], 0.012, LOCK, n=4))
    P.append(b.bx('lockbar', (0.05, 0.04, 0.26), (bx0 - 0.02, -0.12, 0.52), ('M_Base', 'ink'), bevel=0))
    b.finish(P, rays=24, dist=0.25)

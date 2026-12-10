"""prop_cone — traffic cone, 0.7 m, orange with two white bands.

A 12-sided cone on a square black rubber base with chamfered corners, a
rolled lip at the top. Scatter around the roadworks barrier and the
pothole.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

ORANGE = ('M_Base', 'hazard.orange')
BLACK = ('M_Base', 'rubber')


def build(ctx):
    P = []
    P.append(b.lathe('base', [(0.25, 0.0), (0.25, 0.035), (0.2, 0.05)], 4, BLACK, phase=0.785, cap_top=True,
                     sharp=30))
    P.append(b.lathe('cone', [(0.16, 0.04), (0.13, 0.2), (0.075, 0.5), (0.04, 0.68), (0.035, 0.7), (0.0, 0.7)],
                     12, ORANGE, sharp=50,
                     paints=[('trim.white', lambda c, n: 0.36 < c.z < 0.46 or 0.53 < c.z < 0.6)]))
    P.append(b.lathe('band0', [(0.112, 0.33), (0.088, 0.44)], 12, ('M_Base', 'trim.white'), cap_top=False, sharp=50))
    P.append(b.lathe('band1', [(0.08, 0.52), (0.065, 0.6)], 12, ('M_Base', 'trim.white'), cap_top=False, sharp=50))
    b.finish(P, rays=24, dist=0.2)

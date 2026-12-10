"""prop_bollard — steel safety bollard, 1.0 m, yellow with reflective bands.

Pipe bollard on a square base plate with four bolts, a rounded dome cap,
two white reflective bands. Line them in front of the corner shop or
across a path end.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

YEL = ('M_Base', 'hazard.yellow')
WHITE = ('M_Base', 'trim.white')
STEEL = ('M_Base', 'metal.steel')


def build(ctx):
    P = []
    P.append(b.bx('plate', (0.3, 0.3, 0.02), (0, 0, 0.01), STEEL, bevel=0.005))
    for i, (x, y) in enumerate(((0.11, 0.11), (-0.11, 0.11), (0.11, -0.11), (-0.11, -0.11))):
        P.append(b.cy(f'bolt{i}', 0.014, 0.03, (x, y, 0.025), STEEL, segs=6))
    P.append(b.lathe('pipe', [(0.105, 0.0), (0.1, 0.93), (0.085, 0.98), (0.045, 1.01), (0.0, 1.02)], 10, YEL,
                     sharp=40, paints=[('trim.white', lambda c, n: 0.74 < c.z < 0.8 or 0.84 < c.z < 0.9)]))
    for i, z in enumerate((0.77, 0.87)):
        P.append(b.lathe(f'band{i}', [(0.104, z - 0.03), (0.104, z + 0.03)], 10, WHITE, cap_top=False, sharp=40))
    b.finish(P, rays=24, dist=0.2)

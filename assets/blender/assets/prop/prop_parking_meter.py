"""prop_parking_meter — single-head coin parking meter, 1.4 m.

Steel post on a round foot, a chrome head with a domed top, a grey
display window showing the red EXPIRED flag, a coin slot and a twist
knob. Kerbside on the park strip, display facing the sidewalk (+Y).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

STEEL = ('M_Base', 'metal.steel')
CHROME = ('M_Metal', 'metal.chrome')
DARK = ('M_Base', 'glass.dark')
RED = ('M_Base', 'hazard.red')


def build(ctx):
    P = []
    P.append(b.lathe('foot', [(0.09, 0.0), (0.09, 0.03), (0.05, 0.06)], 8, STEEL, cap_top=False, sharp=40))
    P.append(b.lathe('post', [(0.035, 0.05), (0.035, 1.02)], 8, STEEL, cap_top=False, sharp=60))
    P.append(b.lathe('collar', [(0.05, 1.0), (0.07, 1.04)], 8, CHROME, cap_top=False, sharp=40))
    P.append(b.bx('head', (0.2, 0.16, 0.26), (0, 0, 1.17), CHROME, bevel=0.03))
    P.append(b.k.loft('dome', [[b.Vector((x, y, z)) for y, z in
                                [(-0.08, 1.30), (0.08, 1.30), (0.08, 1.33), (0.04, 1.39), (-0.04, 1.39), (-0.08, 1.33)]]
                               for x in (-0.1, 0.1)], CHROME, cap_start=True, cap_end=True, sharp=30))
    for sy in (1, -1):
        P.append(b.bx(f'window{sy}', (0.15, 0.02, 0.11), (0, sy * 0.08, 1.24), DARK, bevel=0.008))
        P.append(b.bx(f'flag{sy}', (0.07, 0.022, 0.04), (0.025, sy * 0.081, 1.22), RED, bevel=0))
    P.append(b.bx('slot', (0.012, 0.02, 0.05), (0, 0.085, 1.12), ('M_Base', 'ink'), bevel=0))
    P.append(b.cy('knob', 0.03, 0.04, (0.11, 0, 1.12), STEEL, segs=6, rot=(0, 90, 0)))
    b.finish(P, rays=24, dist=0.2)

"""prop_manhole — cast-iron manhole cover in a worn asphalt-patch ring.

Ø 0.7 cover 1.5 cm proud of the road, raised rim, a waffle of two ring
ridges and a cross, two pick holes. Sits in a darker patched asphalt
collar so it reads on the road from the chase camera. Lie flat.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

IRON = ('M_Base', 'metal.steel')
PATCH = ('M_Base', 'asphalt.patch')
DARK = ('M_Base', 'ink')


def build(ctx):
    P = []
    P.append(b.lathe('patch', [(0.0, 0.0), (0.58, 0.0), (0.56, 0.008), (0.0, 0.008)], 12, PATCH, cap_top=False,
                     sharp=30, sy=0.92))
    P.append(b.lathe('cover', [(0.37, 0.0), (0.37, 0.016), (0.35, 0.022), (0.0, 0.022)], 14, IRON, sharp=30))
    for i, r in enumerate((0.29, 0.17)):
        P.append(b.lathe(f'ridge{i}', [(r + 0.02, 0.02), (r + 0.015, 0.03), (r - 0.015, 0.03), (r - 0.02, 0.02)],
                         12, IRON, cap_top=False, sharp=40))
    P.append(b.bx('bar_x', (0.56, 0.035, 0.012), (0, 0, 0.026), IRON, bevel=0))
    P.append(b.bx('bar_y', (0.035, 0.56, 0.012), (0, 0, 0.026), IRON, bevel=0))
    P.append(b.cy('boss', 0.06, 0.016, (0, 0, 0.028), IRON, segs=8))
    for sx in (1, -1):
        P.append(b.cy(f'pick{sx}', 0.022, 0.006, (sx * 0.23, 0.12, 0.021), DARK, segs=6))
    b.finish(P, rays=24, dist=0.12, strength=0.4)

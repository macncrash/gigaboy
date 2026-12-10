"""prop_trash_can_public — city litter bin, 1.0 m: slatted steel drum.

A round drum of vertical steel slats in dark green on a ring base, a
domed lid with a side opening (dark throat) and a little rain hood, a
white "LITTER" band. Park strip by the bus stop or the corner shop.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

GREEN = ('M_Base', 'trim.forest')
STEEL = ('M_Base', 'metal.steel')
DARK = ('M_Base', 'ink')
WHITE = ('M_Base', 'trim.white')


def build(ctx):
    P = []
    P.append(b.lathe('base', [(0.27, 0.0), (0.27, 0.06), (0.25, 0.08)], 12, STEEL, cap_top=False, sharp=40))
    P.append(b.lathe('drum', [(0.28, 0.07), (0.3, 0.78)], 20, GREEN, star=0.05, cap_top=False, sharp=20))
    for i, z in enumerate((0.2, 0.7)):
        P.append(b.lathe(f'hoop{i}', [(0.305, z - 0.025), (0.305, z + 0.025)], 12, STEEL, cap_top=False, sharp=40))
    P.append(b.lathe('lid', [(0.32, 0.77), (0.32, 0.81), (0.28, 0.9), (0.15, 0.98), (0.0, 1.0)], 12, GREEN, sharp=35))
    # opening facing -Y: dark throat + hood
    P.append(b.bx('throat', (0.26, 0.1, 0.1), (0, -0.25, 0.86), DARK, bevel=0.01, rot=(-30, 0, 0)))
    P.append(b.bx('hood', (0.32, 0.14, 0.03), (0, -0.27, 0.93), GREEN, bevel=0.01, rot=(-20, 0, 0)))
    P.append(b.bx('label', (0.24, 0.02, 0.07), (0, -0.305, 0.48), WHITE, bevel=0))
    P.append(b.glyphs('txt', 'LITTER', 0, 0.465, 0.03, -0.316, GREEN, stroke=0.007))
    b.finish(P, rays=32, dist=0.25)

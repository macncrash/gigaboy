"""prop_skateboard — skateboard dropped on the drive, 0.8 m long.

Deck with kicktails (paint A on the underside/edges via M_CarPaint, black
grip on top), trucks and white wheels. Origin = centre on the ground; long
axis along Y.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    z0 = 0.085
    # side profile (Y, Z) of the deck, extruded across X
    prof = [(-0.4, z0 + 0.07), (-0.3, z0), (0.3, z0), (0.4, z0 + 0.07), (0.395, z0 + 0.085), (0.29, z0 + 0.016),
            (-0.29, z0 + 0.016), (-0.395, z0 + 0.085)]
    k.prism('deck', prof, 0.2, (0, 0, 0), PLASTIC, axis='X', bevel=0.004)
    k.prism('grip', [(-0.29, z0 + 0.016), (0.29, z0 + 0.016), (0.29, z0 + 0.02), (-0.29, z0 + 0.02)], 0.19,
            (0, 0, 0), B('ink'), axis='X')
    for y in (-0.22, 0.22):
        k.box(f'base{y}', (0.07, 0.08, 0.02), (0, y, z0 - 0.01), B('metal.aluminium'))
        k.box(f'hang{y}', (0.16, 0.035, 0.03), (0, y, z0 - 0.035), B('metal.aluminium'))
        k.rod(f'axle{y}', (-0.11, y, 0.03), (0.11, y, 0.03), 0.006, B('metal.steel'))
        for s in (-1, 1):
            k.cyl(f'wh{y}{s}', 0.03, 0.035, (s * 0.085, y, 0.03), B('trim.white'), segs=8, rot=(0, 90, 0))
    k.finish(dist=0.15, strength=0.45)

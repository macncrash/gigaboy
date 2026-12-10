"""prop_birdbath — cast-stone bird bath on a fluted pedestal, 0.8 m tall,
with water and a visiting bird. M_Base + M_Glass. Origin = centre.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WATER, B  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    stone = B('concrete.sidewalk')
    k.lathe('ped', [(0.2, 0.0), (0.2, 0.06), (0.12, 0.1), (0.075, 0.18), (0.065, 0.5), (0.1, 0.62), (0.14, 0.66)], 8,
            stone, cap_top=False)
    k.lathe('basin', [(0.1, 0.64), (0.3, 0.7), (0.34, 0.77), (0.31, 0.79), (0.27, 0.74), (0.0, 0.72)], 12, stone,
            cap_top=False)
    k.cyl('water', 0.285, 0.01, (0, 0, 0.75), WATER, segs=12, open=('-z',))
    # little bird on the rim
    bx, by, bz = 0.26, -0.1, 0.81
    k.ball('body', 0.045, (bx, by, bz + 0.02), B('hair.brown'), segs=6, rings=4, scale=(1, 1.4, 0.9))
    k.ball('head', 0.03, (bx, by - 0.05, bz + 0.065), B('hair.brown'), segs=6, rings=4)
    k.box('breast', (0.04, 0.03, 0.035), (bx, by - 0.045, bz + 0.025), B('hazard.orange'))
    k.box('beak', (0.012, 0.025, 0.012), (bx, by - 0.085, bz + 0.065), B('hazard.yellow'))
    k.beam('tail', (bx, by + 0.05, bz + 0.03), (bx, by + 0.1, bz + 0.06), 0.03, 0.008, B('hair.brown'))
    k.finish(dist=0.25, strength=0.5)

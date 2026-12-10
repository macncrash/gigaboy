"""prop_lawn_chair — Adirondack chair, the porch/lawn classic.

0.75 wide, 0.95 deep, 0.98 high. Painted slats in M_CarPaint (paint A: white,
red, teal, yellow... poly-lumber look). Faces -Y (sit facing the street or
the fire pit). Origin = footprint centre on the ground.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    P = PLASTIC
    # side stringers (seat rails running down to the back feet) + front legs
    for s in (-1, 1):
        x = s * 0.27
        k.beam(f'str{s}', (x, -0.42, 0.4), (x, 0.42, 0.0), 0.035, 0.1, P)
        k.box(f'leg{s}', (0.035, 0.08, 0.6), (s * 0.31, -0.34, 0.3), P, open=('-z',))
        # wide flat arm with a front brace
        k.box(f'arm{s}', (0.15, 0.68, 0.025), (s * 0.34, -0.12, 0.62), P, bevel=0.008)
        k.beam(f'brace{s}', (s * 0.31, -0.3, 0.48), (s * 0.31, -0.34, 0.6), 0.03, 0.05, P)
    k.box('apron', (0.58, 0.03, 0.08), (0, -0.4, 0.36), P)
    # seat slats following the stringer slope
    for i in range(6):
        t = i / 5
        y = -0.36 + t * 0.5
        z = 0.4 - (y + 0.42) * 0.4 / 0.84 + 0.035
        k.box(f'seat{i}', (0.58, 0.065, 0.02), (0, y, z), P)
    # fan of back slats
    for i in range(5):
        x = (i - 2) * 0.1
        top = 0.98 - abs(i - 2) * 0.05
        k.beam(f'back{i}', (x * 0.75, 0.16, 0.3), (x, 0.42, top), 0.085, 0.02, P)
    k.beam('backrail', (-0.26, 0.29, 0.62), (0.26, 0.29, 0.62), 0.03, 0.06, P)
    k.beam('backrail2', (-0.18, 0.21, 0.42), (0.18, 0.21, 0.42), 0.03, 0.05, P)
    k.finish(dist=0.3, strength=0.55)

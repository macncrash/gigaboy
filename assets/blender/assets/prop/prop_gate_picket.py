"""prop_gate_picket — white picket garden gate for the gap in a picket fence
at the front walk. Matches prop_fence_picket_2m (0.9 m pickets, M_Wood
wood.fence): two square gate posts with caps, 1.0 m clear opening, the
gate's pickets rise in an arch to 1.05 m, Z-brace behind, black hinges and
latch. The gate leaf is node `door_gate`: pivot on the hinge axis at the -X
post, rotate about the local vertical to swing it open (into the yard, +Y).
Origin = centre of the opening on the ground; the posts stand at x = +-0.56.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, FENCE, B  # noqa: E402

OPEN = 1.0
PX = OPEN / 2 + 0.06


def build(ctx):
    k = Kit(ctx)
    for s in (-1, 1):
        k.box(f'post{s}', (0.11, 0.11, 1.15), (s * PX, 0.01, 0.575), FENCE, bevel=0.01, open=('-z',))
        k.box(f'cap{s}', (0.15, 0.15, 0.04), (s * PX, 0.01, 1.17), FENCE, bevel=0.008)
        k.ball(f'ball{s}', 0.05, (s * PX, 0.01, 1.23), FENCE, segs=6, rings=4)
    hx = -OPEN / 2 + 0.01
    k.node('door_gate', pivot=(hx, 0.0, 0.0))
    w, t = 0.075, 0.022
    n = 8
    xa, xb = -OPEN / 2 + 0.06, OPEN / 2 - 0.06
    for i in range(n):
        x = xa + (xb - xa) * i / (n - 1)
        u = (x - xa) / (xb - xa)
        h = 0.92 + 0.13 * math.sin(math.pi * u)
        prof = [(x - w / 2, 0.08), (x + w / 2, 0.08), (x + w / 2, h - 0.075), (x, h), (x - w / 2, h - 0.075)]
        k.prism(f'pk{i}', prof, t, (0, -0.012, 0), FENCE, axis='Y', node='door_gate')
    for z in (0.24, 0.72):
        k.box(f'rail{z}', (OPEN - 0.04, 0.035, 0.075), (0, 0.0175, z), FENCE, node='door_gate')
    k.beam('brace', (xa, 0.0175, 0.28), (xb, 0.0175, 0.68), 0.075, 0.035, FENCE, node='door_gate')
    for z in (0.24, 0.72):
        k.box(f'hinge{z}', (0.16, 0.012, 0.035), (-OPEN / 2 + 0.06, -0.03, z), B('ink'), node='door_gate')
    k.box('latch', (0.08, 0.03, 0.04), (OPEN / 2 - 0.04, -0.03, 0.8), B('ink'), node='door_gate')
    k.box('keeper', (0.04, 0.04, 0.06), (PX - 0.06, -0.03, 0.8), B('ink'))
    k.finish(dist=0.35, strength=0.45)

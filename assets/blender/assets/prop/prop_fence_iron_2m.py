"""prop_fence_iron_2m — one 2.0 m run of black wrought-iron railing, 1.2 m,
between brick piers with concrete caps (pier at the run's -X end; the next
run's pier closes this one, like prop_fence_picket_2m). Spear finials,
two rails, a band of rings. Runs along X; origin = centre of the run.
M_Metal + M_Brick + M_Base.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, BRICK, B  # noqa: E402

H = 1.15
IRON = ('M_Metal', 'ink')


def build(ctx):
    k = Kit(ctx)
    pw = 0.38
    k.box('pier', (pw, pw, 1.35), (-1.0, 0, 0.675), BRICK, bevel=0.01, open=('-z',))
    for z in (0.3, 0.75, 1.15):
        k.box(f'band{z}', (pw + 0.02, pw + 0.02, 0.025), (-1.0, 0, z), B('masonry.chimney'), open=('-z', '+z'))
    k.box('pcap', (pw + 0.08, pw + 0.08, 0.07), (-1.0, 0, 1.385), B('concrete.sidewalk'), bevel=0.012)
    k.cyl('pyr', (pw + 0.02) * 0.7, 0.1, (-1.0, 0, 1.47), B('concrete.sidewalk'), segs=4, r_top=0.03, rot=(0, 0, 45),
          open=('-z',))
    xa, xb = -1.0 + pw / 2, 1.0 - pw / 2
    k.box('curb', (xb - xa, 0.16, 0.1), ((xa + xb) / 2, 0, 0.05), B('concrete.sidewalk'), open=('-z', '-x', '+x'))
    for z in (0.18, H - 0.13):
        k.box(f'rail{z}', (xb - xa, 0.03, 0.03), ((xa + xb) / 2, 0, z), IRON, open=('-x', '+x'))
    n = 14
    for i in range(n):
        x = xa + 0.06 + (xb - xa - 0.12) * i / (n - 1)
        k.box(f'bar{i}', (0.018, 0.018, H - 0.1), (x, 0, 0.1 + (H - 0.1) / 2), IRON, open=('-z', '+z'))
        k.cyl(f'spear{i}', 0.03, 0.09, (x, 0, H + 0.045), IRON, segs=4, r_top=0.0, rot=(0, 0, 45))
        if i < n - 1:
            k.cyl(f'ring{i}', 0.035, 0.012, (x + (xb - xa - 0.12) / (n - 1) / 2, 0, H - 0.25), IRON, segs=6,
                  rot=(90, 0, 0), open=('-z', '+z'))
    k.finish(dist=0.35, strength=0.45)

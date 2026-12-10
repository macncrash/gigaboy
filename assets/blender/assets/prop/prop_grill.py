"""prop_grill — kettle charcoal barbecue on three legs, 1.0 m tall.

Bowl and lid M_CarPaint (paint A: black, red, green), aluminium legs and
ash pan (M_Metal), black handles. Wheels on the back legs. Origin = centre
on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, B  # noqa: E402

R, ZB = 0.29, 0.66


def build(ctx):
    k = Kit(ctx)
    alu = ('M_Metal', 'metal.aluminium')
    ink = B('ink')
    n = 12
    bowl = [(0.0, ZB - R * 0.95), (R * 0.55, ZB - R * 0.8), (R * 0.9, ZB - R * 0.4), (R, ZB)]
    k.lathe('bowl', bowl, n, PLASTIC, cap_top=False)
    k.lathe('lid', [(R + 0.008, ZB + 0.005), (R * 0.95, ZB + R * 0.35), (R * 0.75, ZB + R * 0.7),
                    (R * 0.35, ZB + R * 0.92), (0.0, ZB + R * 0.95)], n, PLASTIC, cap_top=False)
    k.cyl('band', R + 0.018, 0.03, (0, 0, ZB), ink, segs=n, open=('-z', '+z'))
    k.cyl('vent', 0.06, 0.02, (0, 0, ZB + R * 0.95), alu, segs=8)
    # lid handle (front, -Y) + bowl side handles
    k.tube('lh', [(-0.1, -0.02, ZB + R * 0.85), (-0.1, -0.06, ZB + R * 0.97), (0.1, -0.06, ZB + R * 0.97),
                  (0.1, -0.02, ZB + R * 0.85)], 0.014, ink, n=5)
    for s in (-1, 1):
        k.box(f'bh{s}', (0.04, 0.16, 0.03), (s * (R + 0.04), 0, ZB - 0.03), ink)
    # legs: one front, two back with wheels
    pts, mids = [], []
    for i, a in enumerate((270, 30, 150)):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        top = (c * R * 0.7, s * R * 0.7, ZB - R * 0.6)
        bot = (c * 0.36, s * 0.36, 0.09 if i else 0.0)
        k.rod(f'leg{i}', top, bot, 0.016, alu, segs=6)
        pts.append(bot)
        t = (top[2] - 0.3) / (top[2] - bot[2])
        mids.append(tuple(top[j] + (bot[j] - top[j]) * t for j in range(3)))
    k.rod('axle', pts[1], pts[2], 0.01, alu)
    for i in (1, 2):
        k.wheel(f'w{i}', 0.09, 0.04, pts[i], segs=8, hub=B('metal.steel'))
    k.lathe('ashpan', [(0.0, 0.3), (0.14, 0.3), (0.16, 0.34)], 8, alu, cap_top=False)
    for i in range(3):
        k.rod(f'tri{i}', mids[i], mids[(i + 1) % 3], 0.008, alu, segs=4)
    k.finish(dist=0.3, strength=0.5)

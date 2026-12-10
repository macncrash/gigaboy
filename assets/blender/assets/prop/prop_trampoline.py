"""prop_trampoline — round back-yard trampoline, 3 m across, mat at 0.8 m.

Black mat, padded rim cover M_CarPaint (paint A: blue, green, red), four
galvanised W-legs (M_Metal), a forgotten ball. Origin = centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, PLASTIC, B  # noqa: E402

R, Z = 1.5, 0.8


def build(ctx):
    k = Kit(ctx)
    galv = ('M_Metal', 'metal.aluminium')
    n = 18
    k.lathe('pad', [(R - 0.3, Z - 0.005), (R + 0.02, Z - 0.02), (R + 0.06, Z + 0.03), (R + 0.02, Z + 0.07),
                    (R - 0.3, Z + 0.055)], n, PLASTIC, cap_top=False)
    k.cyl('mat', R - 0.28, 0.02, (0, 0, Z + 0.035), B('rubber'), segs=n)
    k.lathe('frame', [(R + 0.01, Z - 0.07), (R + 0.05, Z - 0.05), (R + 0.05, Z - 0.02), (R, Z - 0.02)], n, galv,
            cap_top=False)
    for i in range(4):
        a = math.tau * (i + 0.125) / 4
        c, s = math.cos(a), math.sin(a)
        t = (-s, c)
        pts = []
        for d in (-0.35, 0.35):
            top = (c * (R + 0.02) + t[0] * d, s * (R + 0.02) + t[1] * d, Z - 0.05)
            bot = (c * (R + 0.02) + t[0] * d * 1.15, s * (R + 0.02) + t[1] * d * 1.15, 0.02)
            k.rod(f'leg{i}{d}', top, bot, 0.024, galv, segs=6)
            pts.append(bot)
        k.rod(f'foot{i}', pts[0], pts[1], 0.024, galv, segs=6)
        k.rod(f'mid{i}', (c * (R + 0.02), s * (R + 0.02), Z - 0.05), (c * (R + 0.02), s * (R + 0.02), 0.02), 0.022,
              galv, segs=6)
    k.ball('ball', 0.11, (0.4, -0.3, Z + 0.155), B('hazard.orange'), segs=8, rings=5)
    k.finish(dist=0.5, strength=0.5)

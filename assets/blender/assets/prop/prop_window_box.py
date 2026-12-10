"""prop_window_box — flower box under a window: planter in M_Trim (paint B,
so it matches the house trim) on two brackets, packed with flowers and
trailing ivy. 1.0 m wide (fits a 0.9 m window).

Origin = the bottom of the brackets at the WALL FACE (y = 0), centred in X;
the box top is 0.3 above the origin. Place the origin 0.32 below the
window sill (STYLE sill height 0.8 -> origin z = 0.48).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, TRIM, B, flowers  # noqa: E402


def build(ctx):
    k = Kit(ctx)
    W, D = 1.0, 0.22
    z0 = 0.1
    k.box('box', (W, D, 0.19), (0, -D / 2 - 0.01, z0 + 0.095), TRIM, bevel=0.012, open=('+y',))
    k.box('lip', (W + 0.04, D + 0.03, 0.03), (0, -D / 2 - 0.02, z0 + 0.19), TRIM, bevel=0.008)
    k.box('band', (W + 0.01, 0.015, 0.04), (0, -D - 0.015, z0 + 0.05), TRIM)
    k.box('soil', (W - 0.04, D - 0.04, 0.01), (0, -D / 2 - 0.01, z0 + 0.2), B('foliage.mulch'))
    for s in (-1, 1):
        x = s * (W / 2 - 0.15)
        k.poly(f'brk{s}', [(x - 0.02, 0, 0), (x + 0.02, 0, 0), (x + 0.02, 0, z0), (x - 0.02, 0, z0),
                           (x - 0.02, -0.18, z0), (x + 0.02, -0.18, z0)],
               [(0, 1, 2, 3), (3, 2, 5, 4), (1, 5, 2), (0, 3, 4), (0, 4, 5, 1)], TRIM)
    for i, x in enumerate((-0.33, 0.0, 0.33)):
        flowers(k, f'fl{i}', (x, -D / 2 - 0.01, z0 + 0.2), 0.17, 6,
                (('flower.red', 'flower.white'), ('flower.pink', 'flower.purple'), ('flower.yellow', 'flower.red'))[i],
                h=0.2, size=0.045)
    # trailing ivy over the front edge
    for i, x in enumerate((-0.4, -0.12, 0.2, 0.42)):
        k.lump(f'ivy{i}', (x, -D - 0.03, z0 + 0.12 - 0.04 * (i % 2)), 0.07, 'foliage.oak', scale=(0.9, 0.6, 1.6),
               segs=5, rings=3, jitter=0.2, sag=0.0)
    k.finish(dist=0.2, strength=0.5)

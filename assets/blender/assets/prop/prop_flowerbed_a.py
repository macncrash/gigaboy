"""prop_flowerbed_a — kidney-shaped front-yard bed: mulch, a scalloped brick
edging, two round shrubs and drifts of flowers. 2.3 x 1.0 m, 0.5 high.
M_Base + M_Brick. Origin = bed centre on the ground; long axis along X.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, BRICK, B, flowers  # noqa: E402


def outline(n, grow=0.0):
    pts = []
    for i in range(n):
        a = math.tau * i / n
        r = 1.0 - 0.22 * math.cos(2 * a) ** 2 * (1 if math.sin(a) > 0 else 0)   # pinched on the back side
        pts.append((math.cos(a) * (1.15 + grow) * r, math.sin(a) * (0.5 + grow) * r))
    return pts


def build(ctx):
    k = Kit(ctx)
    n = 18
    k.prism('mulch', outline(n), 0.05, (0, 0, 0.025), B('foliage.mulch'), axis='Z')
    pts = outline(n, 0.06)
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
        k.beam(f'edge{i}', (x0, y0, 0.045), (x1, y1, 0.045), 0.07, 0.09, BRICK)
    k.lump('shrub0', (-0.6, 0.12, 0.0), 0.36, 'foliage.hedge', scale=(1, 1, 1.0), segs=8, rings=5, top='foliage.oak',
           floor=0.03)
    k.lump('shrub1', (0.55, 0.15, 0.0), 0.26, 'foliage.maple', scale=(1, 1, 1.1), segs=8, rings=5, top='foliage.lime',
           floor=0.03)
    flowers(k, 'fa', (-0.05, -0.05, 0.04), 0.32, 10, ('flower.pink', 'flower.white'), h=0.24, size=0.07)
    flowers(k, 'fb', (0.8, -0.15, 0.04), 0.24, 7, ('flower.yellow',), h=0.22, size=0.07)
    flowers(k, 'fc', (-0.85, -0.2, 0.04), 0.22, 7, ('flower.purple', 'flower.red'), h=0.2, size=0.07)
    k.finish(dist=0.35, strength=0.5)

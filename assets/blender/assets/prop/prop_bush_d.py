"""prop_bush_d — wild, leggy, unpruned shrub, ~1.7 m.

Bare woody stems fan out of the ground and carry loose, uneven tufts of
leaves at different heights — lime new growth, mid greens and a couple of
dry yellowed clumps — with daylight between them. The neglected-yard /
vacant-lot / back-fence shrub. lod1: 3 tufts and 3 stems.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

BARK = ('M_Wood', 'foliage.bark')
STEMS = [((0.05, 0.0), (0.55, -0.2, 1.25)), ((0.0, 0.05), (-0.45, 0.3, 1.55)), ((-0.05, -0.04), (-0.2, -0.5, 1.05)),
         ((0.03, 0.04), (0.25, 0.45, 1.7)), ((0.0, 0.0), (0.75, 0.25, 0.8))]
TUFTS = [(0.55, -0.2, 1.3, 0.38, (1.15, 1.0, 0.95), 'foliage.lime'), (-0.45, 0.3, 1.55, 0.42, (1.0, 1.1, 1.0), 'foliage.oak'),
         (-0.2, -0.5, 1.05, 0.34, (1.1, 1.0, 1.0), 'foliage.maple'), (0.25, 0.45, 1.72, 0.32, (1.0, 1.0, 0.9), 'grass.dry'),
         (0.75, 0.25, 0.82, 0.3, (1.1, 1.0, 0.95), 'foliage.oak'), (-0.05, 0.05, 1.2, 0.3, (1.0, 1.0, 1.0), 'foliage.lime'),
         (-0.6, -0.15, 0.95, 0.26, (1.0, 1.0, 1.0), 'grass.dry'), (0.1, -0.15, 0.55, 0.32, (1.2, 1.1, 0.85), 'foliage.maple')]


def build(ctx):
    P0 = []
    for i, ((bx0, by0), (x, y, z)) in enumerate(STEMS):
        mid = (bx0 + x * 0.35, by0 + y * 0.35, z * 0.5)
        P0.append(b.tube(f'stem{i}', [(bx0, by0, 0.0), mid, (x * 0.95, y * 0.95, z - 0.1)], 0.035, BARK, n=4,
                         r_end=0.012))
    for i, (x, y, z, r, s, col) in enumerate(TUFTS):
        P0.append(b.lump(ctx, f'tuft{i}', (x, y, z), r, scale=s, color=col, segs=7, rings=4, jitter=0.25, floor=0.05))
    b.finish(P0, rays=32, dist=0.5)
    P1 = []
    for i, ((bx0, by0), (x, y, z)) in enumerate(STEMS[:3]):
        P1.append(b.tube(f'stem1{i}', [(bx0, by0, 0.0), (x * 0.95, y * 0.95, z - 0.1)], 0.035, BARK, n=3))
    for i in (0, 1, 2):
        x, y, z, r, s, col = TUFTS[i]
        P1.append(b.blob(ctx, f'tuft1{i}', (x, y, z), r * 1.25, scale=s, color=col, subdiv=0, jitter=0.15))
    b.finish(P1, name='lod1', rays=16, dist=0.5).hide_render = True

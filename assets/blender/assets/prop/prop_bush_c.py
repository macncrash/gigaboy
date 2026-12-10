"""prop_bush_c — clipped boxwood: a rounded ball with a smaller one beside it.

Two dense superellipsoid domes (0.95 m and 0.6 m) in dark box green with
sunlit tops and a few stray shoots breaking the clipped line, on a mulch
patch. Formal front-yard planting, either side of a walk. lod1: 2 domes.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

MULCH = ('M_Base', 'foliage.mulch')


def build(ctx):
    P0 = [b.lathe('mulch', [(0.0, 0.0), (0.85, 0.0), (0.8, 0.025), (0.0, 0.03)], 9, MULCH, cap_top=False, sharp=30,
                  sy=0.8)]
    P0.append(b.puff(ctx, 'ball', (0.12, 0.05, 0.5), (0.55, 0.52, 0.5), color='foliage.hedge', e=2.3, segs=12,
                     rings=8, jitter=0.05, top='foliage.oak', floor=0.02))
    P0.append(b.puff(ctx, 'small', (-0.5, -0.2, 0.3), (0.34, 0.32, 0.31), color='foliage.hedge', e=2.3, segs=9,
                     rings=6, jitter=0.06, top='foliage.oak', floor=0.02))
    for i, (x, y, z) in enumerate(((0.35, -0.3, 0.95), (-0.15, 0.3, 0.98), (-0.62, -0.3, 0.6))):
        P0.append(b.lump(ctx, f'shoot{i}', (x, y, z), 0.09, scale=(1, 1, 1.5), color='foliage.lime', segs=5, rings=3))
    b.finish(P0, rays=32, dist=0.4)
    P1 = [b.puff(ctx, 'ball1', (0.12, 0.05, 0.5), (0.55, 0.52, 0.5), color='foliage.hedge', e=2.3, segs=7, rings=5,
                 jitter=0.04, top='foliage.oak', floor=0.02),
          b.puff(ctx, 'small1', (-0.5, -0.2, 0.3), (0.34, 0.32, 0.31), color='foliage.hedge', e=2.3, segs=6, rings=4,
                 jitter=0.04, top='foliage.oak', floor=0.02)]
    b.finish(P1, name='lod1', rays=16, dist=0.4).hide_render = True

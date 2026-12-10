"""prop_hedge_tall_2m — tall privet screen hedge, 2.0 long x 0.85 deep x 2.0 m.

Twice the height of `prop_hedge_2m`: a dense clipped block with an
uneven, slightly overgrown top (three soft humps and a stray shoot),
bulging sides, sunlit top faces and a dark AO foot. Ends are kept flat
at x = +-1.0 so segments butt into a continuous privacy screen along a
lot line or back fence. lod1: one block.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

L, D, H = 2.0, 0.85, 1.72


def build(ctx):
    P0 = [b.puff(ctx, 'body', (0, 0, H / 2), (L / 2, D / 2, H / 2), color='foliage.hedge', e=4.5, segs=12, rings=9,
                 jitter=0.04, top='foliage.maple', floor=0.0)]
    for i, (x, y, r) in enumerate(((-0.55, 0.05, 0.42), (0.15, -0.08, 0.46), (0.7, 0.1, 0.36))):
        P0.append(b.lump(ctx, f'hump{i}', (x, y, H - 0.08), r, scale=(1.2, 0.95, 0.55), color='foliage.hedge',
                         segs=8, rings=5, jitter=0.12, top='foliage.oak'))
    P0.append(b.lump(ctx, 'shoot', (0.35, -0.3, H + 0.22), 0.12, scale=(1, 1, 1.6), color='foliage.lime', segs=5,
                     rings=3))
    b.finish(P0, rays=32, dist=0.6)
    P1 = [b.puff(ctx, 'body1', (0, 0, H / 2 + 0.05), (L / 2, D / 2, H / 2 + 0.05), color='foliage.hedge', e=4.5,
                 segs=8, rings=5, jitter=0.03, top='foliage.maple', floor=0.0)]
    b.finish(P1, name='lod1', rays=16, dist=0.6).hide_render = True

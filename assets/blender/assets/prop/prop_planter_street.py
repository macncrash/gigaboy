"""prop_planter_street — square concrete street planter, 1.1 m, planted.

A chamfered precast concrete box on a recessed plinth with a darker cap
band, filled with mulch, a clipped shrub in the middle, red and yellow
flowers round it and ivy spilling over two corners. In front of the
corner shop, at the bus stop, beside bollards.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_kit as b  # noqa: E402

CONC = ('M_Base', 'concrete.curb')
CAP = ('M_Base', 'concrete.foundation')
S = 1.1


def build(ctx):
    P = []
    P.append(b.bx('plinth', (S - 0.12, S - 0.12, 0.08), (0, 0, 0.04), CAP, bevel=0.01))
    P.append(b.lathe('box', [(S / 2 * 1.41, 0.07), (S / 2 * 1.41 + 0.03, 0.5)], 4, CONC, phase=0.785,
                     cap_top=False, sharp=30))
    P.append(b.lathe('cap', [(S / 2 * 1.41 + 0.05, 0.49), (S / 2 * 1.41 + 0.05, 0.56), (S / 2 * 1.41 - 0.1, 0.56),
                             (S / 2 * 1.41 - 0.1, 0.5)], 4, CAP, phase=0.785, cap_top=False, sharp=30))
    P.append(b.bx('soil', (S - 0.12, S - 0.12, 0.04), (0, 0, 0.53), ('M_Base', 'foliage.mulch'), bevel=0))
    P.append(b.k.puff(ctx, 'shrub', (0, 0.05, 0.86), (0.3, 0.3, 0.32), color='foliage.hedge', e=2.6, segs=8, rings=6,
                      jitter=0.08, top='foliage.oak', floor=0.54))
    flowers = [(0.32, -0.3, 'flower.red'), (-0.3, -0.32, 'flower.yellow'), (0.05, -0.36, 'flower.red'),
               (-0.36, 0.28, 'flower.red'), (0.36, 0.3, 'flower.yellow')]
    for i, (x, y, col) in enumerate(flowers):
        P.append(b.k.lump(ctx, f'fl{i}', (x, y, 0.62), 0.1, scale=(1, 1, 0.7), color=col, segs=6, rings=3,
                          jitter=0.2, floor=0.54))
        P.append(b.k.lump(ctx, f'lf{i}', (x * 0.92, y * 0.92, 0.58), 0.13, scale=(1, 1, 0.5), color='foliage.lime',
                          segs=6, rings=3, jitter=0.15, floor=0.54))
    for i, (x, y) in enumerate(((-0.45, -0.45), (0.45, 0.45))):
        P.append(b.k.lump(ctx, f'ivy{i}', (x, y, 0.45), 0.16, scale=(1, 1, 1.4), color='foliage.maple', segs=6,
                          rings=4, jitter=0.2))
    b.finish(P, rays=32, dist=0.3)

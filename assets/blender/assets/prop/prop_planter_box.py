"""prop_planter_box — raised vegetable bed of a keen gardener.

2.0 x 0.9 m timber bed, 0.42 high: a row of lettuces, two tomato cages
heavy with fruit, a stake with a seed-packet label, a trowel on the rim.
M_Wood + M_Base. Long axis along X. Origin = centre on the ground.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, WOOD, DECK, B  # noqa: E402

L, D, H = 2.0, 0.9, 0.42


def build(ctx):
    k = Kit(ctx)
    for j in range(3):
        z = 0.07 + j * 0.14
        mc = WOOD if j % 2 else DECK
        for s in (-1, 1):
            k.box(f'lb{j}{s}', (L, 0.05, 0.13), (0, s * (D / 2 - 0.025), z), mc, open=('-x', '+x'))
            k.box(f'sb{j}{s}', (0.05, D, 0.13), (s * (L / 2 - 0.025), 0, z), mc)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f'post{sx}{sy}', (0.07, 0.07, H + 0.04), (sx * (L / 2 - 0.06), sy * (D / 2 - 0.06), (H + 0.04) / 2),
                  DECK, open=('-z',))
    k.box('cap', (L + 0.04, 0.06, 0.025), (0, -D / 2 + 0.03, H + 0.012), WOOD, bevel=0.006)
    k.box('soil', (L - 0.1, D - 0.1, 0.02), (0, 0, H - 0.05), B('foliage.mulch'), open=('-z',))
    # lettuces (front row)
    for i in range(5):
        x = -0.75 + i * 0.26
        k.lump(f'let{i}', (x, -0.2, H - 0.05), 0.11, 'foliage.lime', scale=(1, 1, 0.7), segs=6, rings=3, jitter=0.2,
               sag=0.0, floor=H - 0.05)
    # tomato cages (back row)
    for i, x in enumerate((-0.45, 0.45)):
        y, z0 = 0.15, H - 0.05
        for j in range(3):
            a = math.tau * j / 3
            k.rod(f'cw{i}{j}', (x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, z0), (x + math.cos(a) * 0.17, y + math.sin(a) * 0.17,
                  z0 + 0.75), 0.007, B('metal.aluminium'), segs=4, caps=False)
        for zz, rr in ((0.35, 0.13), (0.7, 0.17)):
            k.cyl(f'ring{i}{zz}', rr, 0.012, (x, y, z0 + zz), B('metal.aluminium'), segs=8, open=('-z', '+z'))
        k.lump(f'tom{i}', (x, y, z0 + 0.42), 0.2, 'foliage.oak', scale=(1, 1, 1.5), segs=7, rings=4, jitter=0.18,
               sag=0.1)
        for f in range(4):
            a = math.tau * f / 4 + i
            k.ball(f'fr{i}{f}', 0.04, (x + math.cos(a) * 0.17, y + math.sin(a) * 0.17, z0 + 0.3 + 0.1 * (f % 3)),
                   B('hazard.red'), segs=5, rings=3)
    k.rod('stake', (0.85, -0.25, H - 0.05), (0.85, -0.25, H + 0.18), 0.008, B('wood.natural'), segs=4)
    k.box('label', (0.07, 0.01, 0.1), (0.85, -0.26, H + 0.17), B('hazard.yellow'), open=('+y',))
    k.beam('trowel', (-0.9, -D / 2 + 0.03, H + 0.03), (-0.75, -D / 2 + 0.03, H + 0.035), 0.03, 0.02, B('hazard.red'))
    k.beam('trowelb', (-0.75, -D / 2 + 0.03, H + 0.035), (-0.6, -D / 2 + 0.06, H + 0.03), 0.06, 0.008, B('metal.aluminium'))
    k.finish(dist=0.35, strength=0.5)

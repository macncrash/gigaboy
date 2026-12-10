"""prop_fence_board_2m — one 2.0 m run of 1.8 m dog-ear privacy fence.

Weathered cedar boards of slightly different shades face -Y (the good side
to the street), three rails and a kick board behind (+Y), a 4x4 post with
a cap at the run's -X end so runs tile end to end like prop_fence_picket_2m.
Runs along X; origin = centre of the run on the ground. M_Wood.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit  # noqa: E402

H = 1.8
SHADES = ('wood.natural', 'wood.deck', 'wood.natural', 'foliage.bark', 'wood.deck', 'wood.natural', 'wood.deck')


def build(ctx):
    k = Kit(ctx)
    n = 13
    w = 0.142
    x0, x1 = -0.93, 0.93
    for i in range(n):
        x = x0 + (x1 - x0) * i / (n - 1)
        h = H - 0.04 + (((i * 5) % 3) - 1) * 0.012
        prof = [(x - w / 2, 0.04), (x + w / 2, 0.04), (x + w / 2, h - 0.04), (x + w / 2 - 0.035, h), (x - w / 2 + 0.035, h),
                (x - w / 2, h - 0.04)]
        shade = SHADES[(i * 3) % len(SHADES)]
        k.prism(f'board{i}', prof, 0.02, (0, -0.01, 0), ('M_Wood', shade if shade != 'foliage.bark' else 'wood.deck'),
                axis='Y')
    for i, z in enumerate((0.3, 0.95, 1.6)):
        k.box(f'rail{i}', (2.0, 0.04, 0.09), (0.0, 0.02, z), ('M_Wood', 'wood.deck'), open=('-x', '+x', '-y'))
    k.box('kick', (2.0, 0.03, 0.16), (0.0, 0.015, 0.09), ('M_Wood', 'wood.deck'), open=('-x', '+x', '-y', '-z'))
    k.box('post', (0.1, 0.1, H + 0.06), (-1.0, 0.02, (H + 0.06) / 2), ('M_Wood', 'wood.natural'), bevel=0.01,
          open=('-z',))
    k.box('cap', (0.14, 0.14, 0.04), (-1.0, 0.02, H + 0.08), ('M_Wood', 'wood.deck'), bevel=0.01)
    k.finish(dist=0.35, strength=0.45)

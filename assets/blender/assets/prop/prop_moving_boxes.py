"""prop_moving_boxes — somebody is moving in (or out): a stack of taped
cardboard boxes, one open with its flaps up, a rolled rug (M_Cloth, paint A)
and a potted plant waiting by the door. 1.3 x 0.9 m footprint, 1.05 high.
Put it on a porch, a drive or next to the van. Origin = centre on the ground.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, CLOTH, B  # noqa: E402

CARD = ('cloth.khaki', 'wood.natural', 'cloth.khaki')


def carton(k, name, size, loc, tone, rot=0.0, open_top=False):
    sx, sy, sz = size
    x, y, z = loc
    k.box(name, size, (x, y, z + sz / 2), B(tone), bevel=0.01, rot=(0, 0, rot), open=('-z',))
    if not open_top:
        k.box(f'{name}_tape', (0.06, sy + 0.006, 0.006), (x, y, z + sz + 0.001), B('trim.cream'), rot=(0, 0, rot),
              open=('-z',))
    k.box(f'{name}_mark', (sx * 0.45, 0.004, 0.03), (x, y - sy / 2 - 0.003, z + sz * 0.6), B('ink'), rot=(0, 0, rot),
          open=('+y',))


def build(ctx):
    k = Kit(ctx)
    carton(k, 'b0', (0.6, 0.45, 0.45), (-0.25, 0.1, 0.0), CARD[0])
    carton(k, 'b1', (0.5, 0.4, 0.4), (0.33, 0.12, 0.0), CARD[1], rot=6)
    carton(k, 'b2', (0.45, 0.38, 0.32), (-0.2, 0.08, 0.45), CARD[1], rot=-8)
    carton(k, 'b3', (0.36, 0.3, 0.26), (0.3, 0.14, 0.4), CARD[2], rot=12)
    carton(k, 'b4', (0.3, 0.26, 0.24), (-0.22, 0.06, 0.77), CARD[0], rot=4, open_top=True)
    # open flaps on b4
    z = 1.01
    for s in (-1, 1):
        k.box(f'flap{s}', (0.3, 0.012, 0.13), (-0.22, 0.06 + s * 0.14, z + 0.05), B('cloth.khaki'), rot=(s * 25, 0, 4))
    k.box('stuff', (0.24, 0.2, 0.02), (-0.22, 0.06, z - 0.03), B('cloth.purple'), open=('-z',))
    # rolled rug leaning on the stack + plant pot
    k.cyl('rug', 0.11, 1.0, (0.62, -0.28, 0.5), CLOTH, segs=8, rot=(-12, 8, 0))
    k.cyl('rugend', 0.07, 0.01, (0.62 + 0.07, -0.28 + 0.1, 1.0), B('cloth.white'), segs=8, rot=(-12, 8, 0))
    k.cyl('pot', 0.13, 0.26, (-0.52, -0.38, 0.13), ('M_Base', 'flower.pot'), segs=8, r_top=0.15, open=('-z',))
    k.lump('plant', (-0.52, -0.38, 0.26), 0.22, 'foliage.oak', scale=(1, 1, 1.3), segs=7, rings=4, jitter=0.2, sag=0.0,
           floor=0.25)
    k.finish(dist=0.35, strength=0.5)

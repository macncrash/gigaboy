"""prop_woodpile — split firewood stacked in a steel rack against a fence or
garage wall, with a chopping block and axe in front. Rack 1.6 x 0.45 m,
1.15 high. Bark M_Wood, pale log ends M_Wood, rack M_Metal. Optional
`var_tarp` (a tarp over the top, M_Base blue). Back at +Y. Origin = centre.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, BARK, WOOD, B  # noqa: E402
import _a6_kit as A  # noqa: E402

L, D = 1.6, 0.45


def build(ctx):
    k = Kit(ctx)
    steel = ('M_Metal', 'metal.steel')
    for s in (-1, 1):
        x = s * (L / 2)
        k.box(f'up{s}', (0.04, 0.04, 1.15), (x, -D / 2 + 0.03, 0.575), steel, open=('-z',))
        k.box(f'upb{s}', (0.04, 0.04, 1.15), (x, D / 2 - 0.03, 0.575), steel, open=('-z',))
        k.box(f'base{s}', (0.04, D, 0.04), (x, 0, 0.08), steel)
    for y in (-D / 2 + 0.03, D / 2 - 0.03):
        k.box(f'rail{y}', (L + 0.04, 0.04, 0.04), (0, y, 0.08), steel)
    # logs: 4 rows, staggered, mix of round and split (4/5-gon) sections
    rows, per = 4, 6
    r = 0.105
    idx = 0
    for j in range(rows):
        off = (j % 2) * r
        for i in range(per if j % 2 == 0 else per - 1):
            x = -L / 2 + r + 0.03 + off + i * (L - 0.06 - 2 * r) / (per - 1)
            z = 0.1 + r + j * r * 1.75
            segs = (5, 4, 6, 5)[idx % 4]
            rr = r * (0.9 + 0.15 * ((idx * 7) % 3) / 2)
            o = k.cyl(f'log{idx}', rr, D - 0.04 + ((idx * 3) % 4) * 0.02, (x, 0, z), BARK, segs=segs,
                      rot=(90, idx * 23, 0))
            A.paint_where(o, 'wood.natural', lambda c, n: abs(n.y) > 0.9)
            idx += 1
    # chopping block + axe
    k.cyl('block', 0.22, 0.42, (0.3, -0.75, 0.21), BARK, segs=8, open=('-z',))
    k.cyl('blocktop', 0.2, 0.02, (0.3, -0.75, 0.43), WOOD, segs=8, open=('-z',))
    k.box('axehead', (0.03, 0.16, 0.1), (0.3, -0.78, 0.47), B('metal.steel'))
    k.beam('axehandle', (0.3, -0.72, 0.5), (0.3, -0.4, 0.86), 0.03, 0.04, B('wood.natural'))
    for i in range(3):
        a = 0.6 + i * 1.7
        k.cyl(f'split{i}', 0.06, 0.38, (-0.3 + i * 0.22, -0.7 - 0.08 * i, 0.05), BARK, segs=4,
              rot=(90, 0, math.degrees(a)))
    k.variant('var_tarp')
    top = 0.1 + r + 3 * r * 1.75 + r
    k.box('tarp', (L + 0.12, D + 0.14, 0.03), (0, 0, top + 0.02), B('door.navy'), bevel=0.01, node='var_tarp')
    for s in (-1, 1):
        k.box(f'drape{s}', (0.03, D + 0.14, 0.35), (s * (L / 2 + 0.06), 0, top - 0.15), B('door.navy'), node='var_tarp')
    for i in range(2):
        k.box(f'brick{i}', (0.2, 0.09, 0.06), (-0.4 + i * 0.8, 0, top + 0.07), B('masonry.brick'), node='var_tarp')
    k.finish(dist=0.3, strength=0.55)

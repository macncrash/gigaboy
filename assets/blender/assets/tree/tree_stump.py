"""tree_stump — sawn-off tree stump, 0.55 m, Ø ~1.1 m with roots.

A wide bark-clad stump with a slanted saw cut showing pale heartwood and
a darker ring, five root buttresses diving into the lawn, a little
sucker sprout and a cluster of cream mushrooms. Where a street tree was
taken down: park strips and yards. lod1: stump + cut.
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_tree as t  # noqa: E402
from _b6d_tree import k, Vector  # noqa: E402

PALE = ('M_Wood', 'wood.natural')


def stump(name, n):
    """Slanted-top stump: rings from the ground to the cut (top tilts toward +X)."""
    rings = [None, None, None]
    top = [Vector((math.cos(math.tau * i / n) * 0.37, math.sin(math.tau * i / n) * 0.37,
                   0.5 - 0.1 * math.cos(math.tau * i / n))) for i in range(n)]
    rings[0] = [Vector((math.cos(math.tau * i / n) * 0.5, math.sin(math.tau * i / n) * 0.5, 0.0)) for i in range(n)]
    rings[1] = [Vector((math.cos(math.tau * i / n) * 0.42, math.sin(math.tau * i / n) * 0.42, 0.18)) for i in range(n)]
    rings[2] = [Vector((math.cos(math.tau * i / n) * 0.385, math.sin(math.tau * i / n) * 0.385,
                        0.42 - 0.08 * math.cos(math.tau * i / n))) for i in range(n)]
    rings.append(top)
    return k.loft(name, rings, t.BARK, cap_start=False, cap_end=True, sharp=60,
                  paints=[('wood.natural', lambda c, nn: nn.z > 0.8)])


def build(ctx):
    P0 = [stump('stump', 12)]
    # heartwood ring on the cut (a thin lens on the slanted face)
    tilt = math.degrees(math.atan2(0.2, 0.74))
    o = k.lathe('heart', [(0.0, 0.0), (0.2, 0.0), (0.16, 0.012), (0.0, 0.014)], 10, ('M_Wood', 'wood.deck'),
                cap_top=False, sharp=30)
    o.data.transform(t.Matrix.Translation((0, 0, 0.503)) @ t.Matrix.Rotation(math.radians(tilt), 4, 'Y'))
    P0.append(o)
    for i, az in enumerate((10, 85, 160, 230, 300)):
        a = t.polar(az, 0.32, 0.2)
        b = t.polar(az + 8, 0.7 + 0.1 * (i % 2), 0.03)
        P0.append(t.limb(f'root{i}', a, b, 0.17, 0.08, 5))
    P0.append(t.limb('sprout', (-0.3, -0.25, 0.3), (-0.45, -0.38, 0.85), 0.018, 0.008, 4))
    P0 += t.canopy(ctx, 'leaf', [(-0.47, -0.4, 0.82, 0.13, (1, 1, 0.8), 'foliage.lime', 'i0'),
                                 (-0.4, -0.33, 0.65, 0.1, (1, 1, 0.8), 'foliage.lime', 'i0')])
    for i, (x, y, z, r) in enumerate(((0.35, -0.3, 0.15, 0.07), (0.42, -0.2, 0.1, 0.05), (0.3, -0.4, 0.08, 0.045))):
        P0.append(k.lathe(f'cap{i}', [(0.01, -0.06), (r, 0.0), (r * 0.6, r * 0.5), (0.0, r * 0.6)], 6,
                          ('M_Base', 'trim.cream'), at=(x, y, z), sharp=60))
    P1 = [stump('stump1', 7)]
    t.finish_lods(P0, P1, dist=0.5)

"""tree_sapling_a — newly planted street tree, ~3.8 m, staked, in a tree grate.

A thin young trunk with a nursery-straight leader and four short
branches, a small sparse lime canopy, two pale timber stakes with black
rubber ties, a mulch circle and a square steel tree grate flush with the
sidewalk. The "council just planted this" tree — mix one or two into a
row of mature trees. Bare below 2.1 m. lod1: trunk, stakes, 2 lumps.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_tree as t  # noqa: E402
from _b6d_tree import k  # noqa: E402
from gb import mesh  # noqa: E402

STAKE = ('M_Wood', 'wood.natural')
TIE = ('M_Base', 'rubber')
GRATE = ('M_Base', 'metal.steel')
MULCH = ('M_Base', 'foliage.mulch')

BLOBS = [
    (0.0, 0.0, 3.25, 0.62, (1.0, 1.0, 1.15), 'foliage.lime', 'i1'),
    (0.42, -0.2, 2.75, 0.45, (1.0, 1.0, 0.9), 'foliage.oak', 'i1'),
    (-0.38, 0.25, 2.85, 0.45, (1.0, 1.0, 0.9), 'foliage.lime', 'i1'),
    (0.1, 0.45, 2.55, 0.38, (1.0, 1.0, 0.9), 'foliage.oak', 'i1'),
    (-0.2, -0.4, 3.6, 0.36, (1.0, 1.0, 1.0), 'foliage.lime', 'i1'),
]
LOD1 = [(0.0, 0.0, 3.1, 0.8, (1.0, 1.0, 1.2), 'foliage.lime', 'i0'),
        (0.2, -0.1, 2.6, 0.55, (1.0, 1.0, 0.9), 'foliage.oak', 'i0')]


def box(name, size, loc, mc, bevel=0.0):
    return mesh.finalize(mesh.box(name, size, loc, mc[0], mc[1]), bevel=bevel)


def ground(lod):
    P = []
    P.append(k.lathe('mulch' + lod, [(0.0, 0.0), (0.5, 0.0), (0.45, 0.03), (0.0, 0.035)], 8, MULCH, cap_top=False,
                     sharp=30))
    if not lod:
        for i, (sx, sy, x, y) in enumerate(((1.2, 0.08, 0, 0.56), (1.2, 0.08, 0, -0.56), (0.08, 1.2, 0.56, 0),
                                            (0.08, 1.2, -0.56, 0))):
            P.append(box(f'grate{i}', (sx, sy, 0.025), (x, y, 0.012), GRATE))
        for i, x in enumerate((-0.3, -0.15, 0.15, 0.3)):
            P.append(box(f'bar{i}', (0.03, 1.04, 0.02), (x, 0, 0.01), GRATE))
    for i, x in enumerate((-0.4, 0.4)):
        P.append(box(f'stake{i}{lod}', (0.06, 0.06, 1.75), (x, 0, 0.87), STAKE, 0.008 if not lod else 0))
        if not lod:
            P.append(box(f'tie{i}', (0.42, 0.04, 0.035), (x * 0.5, 0, 1.45), TIE))
    return P


def build(ctx):
    P0 = ground('') + [t.limb('trunk', (0, 0, 0), (0.0, 0.0, 3.4), 0.055, 0.025, 6)]
    for i, (az, z) in enumerate(((20, 2.3), (140, 2.5), (250, 2.4), (320, 2.75))):
        e = t.polar(az, 0.5, z + 0.45)
        P0.append(t.limb(f'br{i}', (0, 0, z), e, 0.022, 0.01, 4))
    P0 += t.canopy(ctx, 'b', BLOBS)
    P1 = ground('1') + [t.limb('trunk1', (0, 0, 0), (0, 0, 3.2), 0.055, 0.03, 4)] + t.canopy(ctx, 'l', LOD1)
    t.finish_lods(P0, P1, dist=0.8)

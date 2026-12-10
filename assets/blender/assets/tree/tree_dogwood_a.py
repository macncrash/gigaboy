"""tree_dogwood_a — small flowering dogwood, ~5 m, wide layered crown Ø ~5 m.

A short crooked trunk splitting low into four spreading limbs carrying
flat, tiered sprays of leaves, each topped with a sprinkle of blossom
clusters. Blossoms are in paint slot A (M_Siding): pink by default,
white or red per lot. Front-yard ornamental; bare below 2.2 m.
lod1: trunk + 3 leaf tiers + 3 blossom lumps.
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_tree as t  # noqa: E402

LIMBS = [(15, 1.9, 3.0), (110, 1.7, 3.3), (200, 2.0, 2.9), (290, 1.6, 3.4)]


def tiers():
    leaves, blossoms = [], []
    for i, (az, rr, z) in enumerate(LIMBS):
        x, y, _ = t.polar(az, rr, 0)
        leaves.append((x, y, z + 0.15, 1.05, (1.25, 1.15, 0.45), 'foliage.oak' if i % 2 else 'foliage.maple', 'i1'))
        xi, yi, _ = t.polar(az + 35, rr * 0.55, 0)
        leaves.append((xi, yi, z + 0.95, 0.9, (1.2, 1.1, 0.5), 'foliage.lime' if i % 2 else 'foliage.oak', 'i1'))
        for j in range(3):
            bx, by, _ = t.polar(az + j * 40 - 40, rr * (0.75 + 0.25 * (j % 2)), 0)
            blossoms.append((bx, by, z + 0.42 + 0.05 * j, 0.34, (1.2, 1.2, 0.45), 'flower.pink', ('u', 6, 3)))
    leaves.append((0.0, 0.0, 4.35, 0.95, (1.1, 1.1, 0.55), 'foliage.oak', 'i1'))
    blossoms.append((0.1, 0.0, 4.7, 0.4, (1.2, 1.2, 0.5), 'flower.pink', ('u', 6, 3)))
    blossoms.append((-0.4, 0.3, 4.55, 0.32, (1.2, 1.2, 0.5), 'flower.pink', ('u', 6, 3)))
    for i, (az, rr, z) in enumerate(LIMBS):
        x, y, _ = t.polar(az + 35, rr * 0.55, 0)
        blossoms.append((x, y, z + 1.3, 0.3, (1.2, 1.2, 0.45), 'flower.pink', ('u', 6, 3)))
    return leaves, blossoms


def build(ctx):
    P0 = [t.flare('flare', 0.3, 0.17, 0.35, 7),
          t.branch('trunk', [(0, 0, 0.3), (0.08, 0.05, 0.8), (0.0, 0.1, 1.25)], 0.17, 0.13, 7)]
    for i, (az, rr, z) in enumerate(LIMBS):
        mid = t.polar(az, rr * 0.45, z - 0.9)
        end = t.polar(az, rr, z)
        P0.append(t.branch(f'limb{i}', [(0, 0.1, 1.15), mid, end], 0.1, 0.04, 5))
    leaves, blossoms = tiers()
    P0 += t.canopy(ctx, 'lf', leaves)
    P0 += t.canopy(ctx, 'bl', blossoms, mat='M_Siding')
    P1 = [t.limb('trunk1', (0, 0, 0), (0, 0.1, 1.3), 0.18, 0.12, 5)]
    for i, (az, rr, z) in enumerate(LIMBS[:3]):
        P1.append(t.limb(f'l1_{i}', (0, 0.1, 1.2), t.polar(az, rr * 0.8, z), 0.09, 0.05, 4))
    P1 += t.canopy(ctx, 'l', [(1.0, 0.3, 3.2, 1.6, (1.2, 1.2, 0.45), 'foliage.oak', 'i0'),
                              (-1.1, -0.4, 3.2, 1.6, (1.2, 1.2, 0.45), 'foliage.maple', 'i0'),
                              (0.0, 0.1, 4.2, 1.3, (1.1, 1.1, 0.5), 'foliage.oak', 'i0')])
    P1 += t.canopy(ctx, 'lb', [(1.0, 0.3, 3.6, 0.8, (1.3, 1.3, 0.4), 'flower.pink', 'i0'),
                               (-1.0, -0.4, 3.6, 0.8, (1.3, 1.3, 0.4), 'flower.pink', 'i0'),
                               (0.0, 0.1, 4.6, 0.7, (1.2, 1.2, 0.45), 'flower.pink', 'i0')], mat='M_Siding')
    t.finish_lods(P0, P1, dist=1.0)

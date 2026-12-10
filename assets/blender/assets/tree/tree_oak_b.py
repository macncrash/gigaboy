"""tree_oak_b — big old asymmetric street oak, ~12 m, canopy ~9.5 x 8 m.

A heavy leaning trunk with a wide root flare forks at 3.4 m into a long
low leader reaching out over +X/-Y and an upright leader to -X; a dead
stub limb on the bare side. The canopy is a lopsided cloud of dark and
mid greens heavier on the +X side, with gaps and a high crown, so a row
of these never reads as a colonnade. Bare below ~4 m (never hides the
road). lod1: trunk + leaders + 4 lumps.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_tree as t  # noqa: E402

FORK = (0.35, -0.1, 3.4)
LEAD_A = [(0.35, -0.1, 3.3), (1.4, -0.6, 4.6), (2.6, -1.1, 5.6), (3.4, -1.3, 6.3)]   # long low leader
LEAD_B = [(0.3, -0.1, 3.3), (-0.2, 0.3, 5.4), (-0.7, 0.6, 7.4), (-0.6, 0.5, 8.8)]    # upright leader
LEAD_C = [(0.35, 0.0, 3.6), (0.8, 1.2, 5.2), (1.2, 2.0, 6.4)]                        # back limb

BLOBS = [
    # crown core and top
    (0.4, 0.2, 7.6, 1.9, (1.3, 1.2, 0.9), 'foliage.maple', 'i2'),
    (-0.6, 0.5, 9.6, 1.4, (1.0, 1.0, 0.85), 'foliage.oak', 'i1'),
    (0.7, -0.3, 10.4, 1.0, (1.0, 1.0, 0.8), 'foliage.lime', 'i1'),
    # heavy +X side over the low leader
    (2.9, -1.0, 6.7, 1.6, (1.2, 1.1, 0.75), 'foliage.hedge', 'i1'),
    (4.0, -1.5, 6.1, 1.1, (1.1, 1.0, 0.7), 'foliage.maple', 'i1'),
    (2.2, -2.2, 7.4, 1.2, (1.0, 1.0, 0.8), 'foliage.oak', 'i1'),
    (3.3, 0.2, 7.6, 1.2, (1.0, 1.0, 0.8), 'foliage.hedge', 'i1'),
    # back and -X sides, thinner
    (1.3, 2.2, 7.0, 1.3, (1.0, 1.0, 0.8), 'foliage.maple', 'i1'),
    (-1.6, 1.2, 7.9, 1.2, (1.0, 1.0, 0.85), 'foliage.hedge', 'i1'),
    (-1.9, -0.6, 7.2, 1.0, (1.0, 1.0, 0.8), 'foliage.oak', 'i1'),
    (-0.4, -1.8, 8.4, 1.1, (1.0, 1.0, 0.8), 'foliage.maple', 'i1'),
    # a low hanging lobe on the long side
    (3.6, -2.0, 5.2, 0.8, (1.1, 1.0, 0.7), 'foliage.maple', 'i1'),
]
LOD1 = [
    (0.4, 0.0, 7.6, 2.6, (1.25, 1.15, 0.9), 'foliage.maple', 'i1'),
    (3.1, -1.0, 6.5, 1.8, (1.2, 1.1, 0.75), 'foliage.hedge', 'i1'),
    (-0.5, 0.4, 9.7, 1.6, (1.0, 1.0, 0.85), 'foliage.oak', 'i0'),
    (1.2, 2.0, 6.9, 1.3, (1.0, 1.0, 0.8), 'foliage.maple', 'i0'),
]


def wood(lod):
    segs = 6 if lod else 8
    P = [t.flare('flare', 0.75, 0.46, 0.7, segs)]
    P.append(t.branch('trunk', [(0, 0, 0.6), (0.15, -0.05, 2.0), (0.35, -0.1, 3.5)], 0.46, 0.36, segs))
    P.append(t.branch('leadA', LEAD_A, 0.3, 0.1, 6 if not lod else 5))
    P.append(t.branch('leadB', LEAD_B, 0.3, 0.09, 6 if not lod else 5))
    if not lod:
        P.append(t.branch('leadC', LEAD_C, 0.2, 0.07, 5))
        P.append(t.branch('stub', [(0.1, 0.0, 3.1), (-0.8, -0.3, 3.9), (-1.5, -0.4, 4.2)], 0.12, 0.04, 5))
        P.append(t.branch('twig', [(-1.0, -0.33, 4.0), (-1.2, -0.7, 4.6)], 0.045, 0.02, 4))
        for i, az in enumerate((30, 150, 250, 330)):
            a = t.polar(az, 0.35, 0.25)
            b = t.polar(az, 1.0, 0.0)
            P.append(t.limb(f'root{i}', a, (b[0], b[1], 0.04), 0.2, 0.07, 5))
    return P


def build(ctx):
    P0 = wood(0) + t.canopy(ctx, 'b', BLOBS)
    P1 = wood(1) + t.canopy(ctx, 'l', LOD1)
    t.finish_lods(P0, P1, dist=2.0)

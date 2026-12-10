"""tree_birch_a — slender three-stemmed birch clump, ~9 m, canopy Ø ~3.6 m.

Three thin white stems with dark lenticel marks rise from one root crown,
leaning gently apart; a light, broken, see-through canopy of small lime
and mid-green tufts climbs the top half of the stems. Bare below 3 m.
The palest, airiest tree on the street — mixes well with the dark oaks.
lod1: three stems + 3 tufts.
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_tree as t  # noqa: E402

WHITE = ('M_Wood', 'trim.white')
STEMS = [  # base offset, top point
    ((0.06, 0.0), (0.55, -0.25, 8.9)),
    ((-0.05, 0.05), (-0.6, 0.15, 8.3)),
    ((0.0, -0.06), (0.05, 0.6, 7.6)),
]


def marks(c, n):
    """Dark bark marks: a deterministic scatter of faces."""
    h = math.sin(c.z * 12.9898 + math.atan2(c.y, c.x) * 78.233) * 43758.5453
    return (h - math.floor(h)) < 0.3 and c.z > 0.3


def stem_pts(base, top, k=6):
    bx, by = base
    tx, ty, tz = top
    pts = []
    for i in range(k + 1):
        f = i / k
        bow = math.sin(f * math.pi) * 0.25
        pts.append((bx + (tx - bx) * f ** 1.6 + bow * 0.3, by + (ty - by) * f ** 1.6 - bow * 0.2, tz * f))
    return pts


def tufts():
    """Loose overlapping tufts up the top 55 % of each stem, leaning out
    alternately, so the three stems share one airy oval crown."""
    B = []
    cols = ['foliage.lime', 'foliage.oak', 'grass.strip', 'foliage.lime', 'foliage.maple']
    j = 0
    for si, (base, top) in enumerate(STEMS):
        pts = stem_pts(base, top, 10)
        for f, r in ((0.42, 0.55), (0.55, 0.7), (0.68, 0.78), (0.8, 0.72), (0.92, 0.6)):
            x, y, z = pts[int(round(f * 10))]
            a = j * 2.4 + si
            off = 0.4 + 0.3 * (j % 2)
            B.append((x + off * math.cos(a), y + off * math.sin(a), z, r, (1.0, 1.0, 1.3), cols[j % 5], ('u', 7, 5)))
            j += 1
    B.append((0.0, 0.1, 9.2, 0.55, (1.0, 1.0, 1.2), 'foliage.lime', ('u', 7, 5)))
    return B


LOD1 = [(0.0, 0.1, 6.0, 1.3, (1.1, 1.0, 1.4), 'foliage.lime', 'i0'),
        (0.5, -0.2, 7.8, 1.0, (1.0, 1.0, 1.2), 'foliage.oak', 'i0'),
        (-0.6, 0.3, 7.3, 0.9, (1.0, 1.0, 1.2), 'foliage.lime', 'i0')]


def build(ctx):
    P0 = [t.flare('crown', 0.28, 0.16, 0.35, 8, mc=WHITE)]
    P1 = [t.flare('crown1', 0.28, 0.16, 0.35, 5, mc=WHITE)]
    for i, (base, top) in enumerate(STEMS):
        pts = stem_pts(base, top)
        P0.append(t.branch(f'stem{i}', pts, 0.1, 0.03, 6, mc=WHITE, paints=[('ink', marks)]))
        P1.append(t.branch(f'stem1{i}', pts[::2], 0.1, 0.03, 4, mc=WHITE))
        if i < 2:   # a side twig each
            a = pts[3]
            P0.append(t.limb(f'twig{i}', a, (a[0] + (0.7 if i else -0.7), a[1] - 0.3, a[2] + 0.9), 0.035, 0.015, 4,
                             mc=WHITE))
    P0 += t.canopy(ctx, 'tf', tufts())
    P1 += t.canopy(ctx, 'l', LOD1)
    t.finish_lods(P0, P1, dist=1.2)

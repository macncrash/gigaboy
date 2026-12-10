"""tree_cypress_a — tall narrow columnar cypress, ~11 m, Ø ~2 m.

A dark green flame-shaped column on a short bare foot: a lofted body
whose rings are jittered and twisted so it is lumpy rather than turned,
with a few vertical lobes standing proud and lighter sunlit faces on top.
The tall vertical accent of the street — yards and corner lots, never the
park strip (it hides the road). lod1: an 8-sided column.
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _b6d_tree as t  # noqa: E402
from _b6d_tree import k, Vector  # noqa: E402

DARK = ('M_Base', 'foliage.pine')
PROF = [(0.2, 0.35), (0.72, 0.8), (0.92, 2.0), (0.98, 3.8), (0.9, 5.8), (0.72, 7.6), (0.48, 9.2), (0.22, 10.5),
        (0.0, 11.1)]


def column(ctx, name, prof, n, jit, twist):
    rings = []
    for j, (r, z) in enumerate(prof):
        if r <= 0:
            rings.append([Vector((0.05, 0.0, z))] * n)
            continue
        ring = []
        for i in range(n):
            a = math.tau * i / n + twist * z
            rr = r * (1.0 + (ctx.rng.random() * 2 - 1) * jit) * (1.08 if i % 3 == 0 else 1.0)
            ring.append(Vector((math.cos(a) * rr, math.sin(a) * rr * 0.92, z)))
        rings.append(ring)
    return k.loft(name, rings, DARK, cap_start=True, cap_end=True, sharp=70,
                  paints=[('foliage.hedge', lambda c, nn: nn.z > 0.35), ('foliage.maple', lambda c, nn: nn.z < -0.3)])


def build(ctx):
    P0 = [t.limb('foot', (0, 0, 0), (0, 0, 0.6), 0.16, 0.12, 6), column(ctx, 'body', PROF, 12, 0.1, 0.35)]
    for i, (az, z, r, h) in enumerate(((20, 3.0, 0.45, 1.6), (140, 4.6, 0.42, 1.5), (260, 2.4, 0.45, 1.3),
                                       (80, 6.6, 0.36, 1.3), (200, 7.8, 0.3, 1.1), (320, 5.4, 0.4, 1.4))):
        rr = [p for p in PROF if p[1] >= z][0][0] * 0.62
        x, y, _ = t.polar(az, rr, 0)
        P0.append(k.lump(ctx, f'lobe{i}', (x, y, z), r * 1.1, scale=(1.0, 1.0, h / r * 0.7), color='foliage.pine',
                         segs=6, rings=4, jitter=0.12, top='foliage.hedge'))
    P1 = [t.limb('foot1', (0, 0, 0), (0, 0, 0.6), 0.16, 0.12, 4),
          column(ctx, 'body1', PROF[::2], 8, 0.06, 0.2)]
    t.finish_lods(P0, P1, dist=1.2)

"""far_tree_clump — horizon filler: a clump of five canopies and a conifer, ~9 x 7 x 5 m, <= 300 tris.

Six cheap foliage lumps (two tall at the back, three lower at the front, a
pointed conifer at one end) over three trunk stubs, merged into one node and
one material (M_Base: the trunks carry the bark colour). Seen only from
40 m+ through fog, so the silhouette and a lit-top / dark-base gradient are
all that matter.
"""
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'prop'))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

BARK = ('M_Base', 'foliage.bark')
LUMPS = [  # (x, y, z, r, (sx, sy, sz), colour)
    (-1.6, 0.8, 4.6, 2.0, (1.0, 0.95, 1.05), 'foliage.maple'),
    (1.4, 1.0, 5.0, 2.1, (1.0, 0.9, 1.0), 'foliage.oak'),
    (-3.2, -0.6, 3.2, 1.45, (1.0, 1.0, 0.95), 'foliage.oak'),
    (0.0, -1.2, 3.0, 1.6, (1.1, 0.9, 0.9), 'foliage.lime'),
    (2.9, -0.9, 3.4, 1.4, (1.0, 1.0, 1.0), 'foliage.maple'),
]


def build(ctx):
    P = []
    for i, (x, y, z, r, s, col) in enumerate(LUMPS):
        P.append(k.lump(ctx, f'lump{i}', (x, y, z), r, scale=s, color=col, segs=7, rings=4, jitter=0.1, sag=0.45,
                        top='foliage.lime' if col != 'foliage.lime' else 'foliage.oak'))
    cone = k.lathe('pine', [(1.1, 1.6), (0.55, 4.2), (0.0, 6.9)], 7, ('M_Base', 'foliage.pine'), at=(-4.0, 0.6, 0),
                   cap_top=False, cap_bottom=True, sharp=50)
    P.append(cone)
    for i, (x, y, h) in enumerate(((-1.5, 0.6, 3.0), (1.3, 0.8, 3.2), (0.1, -1.0, 2.0), (-4.0, 0.6, 1.7))):
        P.append(k.tube(f'stub{i}', [Vector((x, y, 0)), Vector((x, y, h))], 0.22, BARK, n=4, r_end=0.15,
                        caps=(False, False)))
    k.stable_normals(P)
    gb.ao.bake(P, rays=32, dist=1.8, strength=0.6)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

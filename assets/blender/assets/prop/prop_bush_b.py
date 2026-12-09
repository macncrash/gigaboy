"""prop_bush_b — flowering shrub (hydrangea-like), ~1.4 m across, 1.0 m tall.

A broad mound of overlapping foliage blobs dotted with chunky bloom clusters
in flower.pink and flower.white, mostly on the top and the street side (-Y)
where the chase camera sees them. Origin at the centre on the ground.
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

BLOOMS = [  # (azimuth deg, elevation deg, colour)
    (-95, 30, 'flower.pink'), (-35, 45, 'flower.white'), (-150, 42, 'flower.pink'), (20, 64, 'flower.pink'),
    (150, 40, 'flower.white'), (75, 38, 'flower.pink'), (-70, 72, 'flower.white'), (-5, 28, 'flower.pink')]


def build(ctx):
    P = [k.blob(ctx, 'core', (0.0, 0.05, 0.50), 0.52, scale=(1.12, 1.0, 0.95), color='foliage.maple', subdiv=1,
                jitter=0.1, sag=0.8, floor=0.0, top='foliage.oak'),
         k.blob(ctx, 'lobeL', (-0.42, -0.12, 0.33), 0.33, scale=(1.0, 1.0, 0.95), color='foliage.oak', subdiv=1,
                jitter=0.12, sag=0.8, floor=0.0, top='foliage.lime'),
         k.blob(ctx, 'lobeR', (0.42, -0.06, 0.36), 0.34, scale=(1.0, 1.0, 0.95), color='foliage.maple', subdiv=1,
                jitter=0.12, sag=0.8, floor=0.0, top='foliage.oak'),
         k.lump(ctx, 'lobeB', (0.1, 0.36, 0.32), 0.3, color='foliage.oak', segs=5, rings=4, sag=0.8, floor=0.0),
         k.lump(ctx, 'lobeF', (0.05, -0.36, 0.22), 0.24, color='foliage.oak', segs=5, rings=4, sag=0.8, floor=0.0,
                top='foliage.lime')]
    cx, cy, cz, rx, ry, rz = 0.0, 0.0, 0.36, 0.66, 0.5, 0.58
    for i, (az, el, col) in enumerate(BLOOMS):
        a, e = math.radians(az), math.radians(el)
        at = (cx + math.cos(a) * math.cos(e) * rx, cy + math.sin(a) * math.cos(e) * ry, cz + math.sin(e) * rz)
        P.append(k.lump(ctx, f'bloom{i}', at, 0.16, scale=(1, 1, 0.78), color=col, segs=4, rings=3, jitter=0.1, sag=1.0))
    k.stable_normals(P)
    gb.ao.bake(P, rays=48, dist=0.5, strength=0.5)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

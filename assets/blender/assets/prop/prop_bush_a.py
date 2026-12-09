"""prop_bush_a — round leafy shrub, ~1.0 m across, 0.7 m tall.

Three overlapping jittered foliage blobs (the tree_oak_a recipe) settled on
the ground: a big dome and two smaller lobes, in three leaf greens with
sun-bleached tops. AO darkens the creases and the foot. Origin at the
centre on the ground; reads the same from every side.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402


def build(ctx):
    P = [k.blob(ctx, 'core', (0.04, 0.03, 0.33), 0.40, scale=(1.08, 1.04, 0.92), color='foliage.oak', subdiv=1,
                jitter=0.12, sag=0.75, floor=0.0, top='foliage.lime'),
         k.blob(ctx, 'lobeL', (-0.27, -0.12, 0.24), 0.27, scale=(1.0, 1.0, 0.9), color='foliage.maple', subdiv=1,
                jitter=0.12, sag=0.8, floor=0.0, top='foliage.oak'),
         k.blob(ctx, 'lobeR', (0.24, -0.2, 0.2), 0.24, scale=(1.0, 1.0, 0.9), color='foliage.oak', subdiv=1,
                jitter=0.12, sag=0.8, floor=0.0, top='foliage.lime')]
    k.stable_normals(P)
    gb.ao.bake(P, rays=48, dist=0.5, strength=0.55)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

"""prop_fence_post — square white fence/gate post, 1.0 m, matching the picket fence.

A 0.12 m post (a touch heavier than the picket-run posts, so it reads as a
gate or end post) with a collar plate and a pyramid cap. Closes a picket or
hedge run at a front-walk or driveway gap.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a6_kit as k  # noqa: E402

WHITE = ('M_Wood', 'wood.fence')


def build(ctx):
    P = [K.box('post', (0.12, 0.12, 0.90), (0, 0, 0.45), mc=WHITE, bevel=0.012, open=('-z',)),
         K.box('collar', (0.145, 0.145, 0.035), (0, 0, 0.9 + 0.0175), mc=WHITE, open=('-z',)),
         K.cyl('cap', 0.098, 0.075, (0, 0, 0.935 + 0.0375), mc=WHITE, segs=4, r_top=0.0, rot=(0, 0, 45), open=('-z',))]
    k.stable_normals(P)
    gb.ao.bake(P, rays=48, dist=0.35, strength=0.45)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

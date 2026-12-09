"""prop_pothole — a broken-asphalt pothole, ~1.3 m across, no transparency.

A ragged ring of heaved, broken asphalt (light broken edges catch the sun)
stands a few cm proud of the road and drops steeply into a near-black
centre, so from the chase camera the far inner wall is lit and the middle
reads as a hole. Two loose chunks sit on the rim. Outer edge feathers to
the road at z = 0. One material, ~110 tris.

Origin: centre ON THE ROAD SURFACE (place it at y = 0; the old placeholder
sat at y = 0.03).
"""
import os
import sys
import math
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

N = 12
# (radius, z, jitter) from the outside in
RINGS = [(0.64, 0.0, 0.08), (0.55, 0.045, 0.09), (0.46, 0.03, 0.08), (0.37, 0.006, 0.06)]


def build(ctx):
    rng = ctx.rng
    wob = [1.0 + (rng.random() * 2 - 1) * 0.14 for _ in range(N)]     # overall ragged outline
    rings = []
    for r, z, j in RINGS:
        ring = []
        for i in range(N):
            a = math.tau * i / N + (rng.random() * 2 - 1) * 0.08
            rr = r * wob[i] * (1.0 + (rng.random() * 2 - 1) * j)
            zz = z + ((rng.random() * 2 - 1) * 0.008 if z > 0.01 else 0.0)
            ring.append(Vector((math.cos(a) * rr, math.sin(a) * rr * 0.92, zz)))
        rings.append(ring)
    rings.append([Vector((0.02, -0.01, 0.004))] * N)

    def band(c):
        return c.xy.length / 0.92

    broken = {i for i in range(N) if rng.random() < 0.55}

    def seg(c):
        return int((math.atan2(c.y, c.x) % math.tau) / math.tau * N) % N

    P = [k.loft('pothole', rings, ('M_Base', 'asphalt.base'), cap_end=False, sharp=40,
                paints=[('concrete.foundation', lambda c, n: 0.47 < band(c) < 0.62 and n.z > 0.3 and seg(c) in broken),
                        ('asphalt.patch', lambda c, n: band(c) <= 0.5),
                        ('ink', lambda c, n: band(c) < 0.4)])]
    for i, (x, y, r) in enumerate(((0.42, -0.36, 0.09), (-0.5, 0.2, 0.07))):
        P.append(k.lump(ctx, f'chunk{i}', (x, y, 0.035), r, scale=(1.3, 1.0, 0.55), color='asphalt.patch', segs=4,
                        rings=3, jitter=0.25, sag=1.0, top='concrete.foundation', floor=0.0))
    k.stable_normals(P)
    gb.ao.bake(P, rays=32, dist=0.25, strength=0.5)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

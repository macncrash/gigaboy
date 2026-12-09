"""prop_hedge_2m — one 2.0 m run of clipped privet hedge, 0.9 m tall, 0.6 deep.

Runs along X, origin at the centre of the run on the ground (like
prop_fence_picket_2m), so runs tile end to end. One clipped body with
rounded shoulders, lofted in 10 slices along the run; a periodic
displacement (sin(pi f x), zero at x = +-1) makes the sides gently lumpy and
the crown properly bumpy while both cut ends keep the exact same profile, so
neighbouring runs butt without a seam. Sun-bleached crown, AO pooling at
the foot.
"""
import os
import sys
import math
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

# (y, z, crown weight)
PROFILE = [(-0.27, 0.0, 0.0), (-0.30, 0.20, 0.5), (-0.305, 0.55, 0.8), (-0.285, 0.74, 0.9), (-0.20, 0.85, 1.2),
           (-0.07, 0.895, 1.3), (0.07, 0.895, 1.3), (0.20, 0.85, 1.2), (0.285, 0.74, 0.9), (0.305, 0.55, 0.8),
           (0.30, 0.20, 0.5), (0.27, 0.0, 0.0)]
NX = 10


def build(ctx):
    rng = ctx.rng
    waves = [(f, rng.random() * math.tau, a) for f, a in ((3, 0.016), (5, 0.012), (7, 0.008), (11, 0.006))]
    rings = []
    for i in range(NX + 1):
        x = -1.0 + 2.0 * i / NX
        ring = []
        for j, (y, z, w) in enumerate(PROFILE):
            n = Vector((0, y, (z - 0.5) * 0.9)).normalized()
            # sin(pi*f*x) vanishes at x = +-1: both ends keep the exact profile
            d = w * sum(a * math.sin(math.pi * f * x) * math.cos(1.9 * j + p) for f, p, a in waves)
            d += w * 0.03 * abs(math.sin(math.pi * 2 * x)) if 3 < j < 8 else 0.0
            ring.append(Vector((x, y, z)) + n * d)
        rings.append(ring)
    body = k.loft('hedge', rings, ('M_Base', 'foliage.hedge'), cap_start=True, cap_end=True, sharp=180,
                  paints=[('foliage.oak', lambda c, nn: c.z > 0.72 and nn.z > 0.2)])
    P = [body]
    k.stable_normals(P)
    gb.ao.bake(P, rays=48, dist=0.5, strength=0.55)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

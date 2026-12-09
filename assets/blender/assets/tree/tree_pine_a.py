"""tree_pine_a — tall layered conifer, ~8 m, Ø ≈ 3.2 m.

A straight trunk, bare up to 2.1 m (it never hides the road from the chase
camera), carrying seven drooping star-edged needle skirts that shrink toward a
spire top. Each skirt is a lathe with eight ragged tips, turned and jittered
so no two tiers line up; tips and upper faces are a lighter green, the
undersides fall dark through AO. lod1: trunk + three plain skirts.
"""
import os
import sys
import math
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'prop'))
import gb  # noqa: E402
from gb import mesh, kit_house as K  # noqa: E402
import _a6_kit as k  # noqa: E402

BARK = ('M_Wood', 'foliage.bark')
NEEDLE = ('M_Base', 'foliage.pine')
# (rim z, rim radius, height to the next collar)
TIERS = [(2.15, 1.62, 1.45), (2.9, 1.5, 1.4), (3.62, 1.33, 1.3), (4.32, 1.15, 1.2), (5.0, 0.96, 1.15),
         (5.65, 0.76, 1.05), (6.3, 0.56, 1.69)]
TIERS1 = [(2.15, 1.6, 2.3), (3.6, 1.2, 2.2), (5.0, 0.8, 2.9)]


def skirt(ctx, name, zr, r, h, n, lod):
    """One drooping needle tier: underside collar -> ragged rim -> shoulder -> top."""
    phase = ctx.rng.random() * math.tau
    rings = []
    prof = [(0.3 * r, zr + 0.32), (r, zr), (0.62 * r, zr + 0.42 * h), (0.16 * r, zr + h)]
    if lod:
        prof = [(0.3 * r, zr + 0.3), (r, zr), (0.08 * r, zr + h)]
    for j, (rr, z) in enumerate(prof):
        star = 0.28 if j == 1 else (0.12 if j == 2 else 0.0)
        ring = []
        for i in range(n):
            a = phase + math.tau * i / n + (math.pi / n if j == 2 else 0.0)
            tip = i % 2 == 0
            q = rr * (1.0 if tip or not star else 1.0 - star)
            q *= 1.0 + (ctx.rng.random() * 2 - 1) * (0.06 if j == 1 else 0.03)
            dz = (-0.1 if (tip and j == 1) else 0.0) + (ctx.rng.random() * 2 - 1) * 0.04
            ring.append(Vector((math.cos(a) * q, math.sin(a) * q, z + dz)))
        rings.append(ring)
    rings.append([Vector((0, 0, zr + h + 0.02))] * n)
    return k.loft(name, rings, NEEDLE, cap_start=True, cap_end=False, sharp=55,
                  paints=[('foliage.hedge', lambda c, nn: nn.z > 0.25 and (c.xy.length > 0.55 * r)),
                          ('foliage.maple', lambda c, nn: nn.z > 0.25 and c.z > zr + 0.75 * h)])


def build(ctx):
    out = {}
    for lod, tiers, n in ((0, TIERS, 16), (1, TIERS1, 8)):
        segs = 7 if not lod else 5
        P = [k.lathe(f'flare{lod}', [(0.3, 0.0), (0.2, 0.15), (0.16, 0.35)], segs, BARK, cap_top=False, sharp=60),
             k.tube(f'trunk{lod}', [Vector((0, 0, 0.3)), Vector((0, 0, 3.0))], 0.16, BARK, n=segs, r_end=0.12,
                    caps=(False, True), sharp=60)]
        for i, (zr, r, h) in enumerate(tiers):
            P.append(skirt(ctx, f'tier{lod}_{i}', zr, r, h, n if i < 5 or lod else 12, lod))
        k.stable_normals(P)
        gb.ao.bake(P, rays=48 if not lod else 32, dist=1.4, strength=0.6)
        out[lod] = mesh.join(P, f'lod{lod}')
    out[1].hide_render = True
    K.tag_materials()
    print(f'GB_TRIS lod0={mesh.tri_count(out[0])} lod1={mesh.tri_count(out[1])}')

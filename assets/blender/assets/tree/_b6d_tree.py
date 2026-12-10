"""_b6d_tree — private helpers for package B6d trees, bushes and hedges.

    limb(name, a, b, r0, r1, segs, mc)   tapered cylinder between two points (bark)
    branch(name, pts, r0, r1, mc)        tapered tube along a polyline (crooked limbs)
    flare(name, r0, r1, h, segs, mc)     root flare at the base
    canopy(ctx, tag, blobs)              list of jittered icosphere / UV lumps
    finish_lods(P0, P1, ...)             AO + join lod0 / lod1 (lod1 hidden), prints tris

Blob spec: (x, y, z, r, (sx, sy, sz), colour, kind) with kind 'i0'/'i1'/'i2'
(icosphere subdiv 0/1/2 -> 20/80/320 tris) or ('u', segs, rings) for a UV lump.
"""
import os
import sys
import math
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'prop'))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

BARK = ('M_Wood', 'foliage.bark')


def limb(name, a, b, r0, r1, segs=6, mc=BARK, paints=()):
    a, b = Vector(a), Vector(b)
    return k.tube(name, [a, b], r0, mc, n=segs, r_end=r1, caps=(False, True), sharp=70, paints=paints)


def branch(name, pts, r0, r1, segs=6, mc=BARK, paints=()):
    return k.tube(name, [Vector(p) for p in pts], r0, mc, n=segs, r_end=r1, caps=(False, True), sharp=70,
                  paints=paints)


def flare(name, r0, r1, h, segs=8, mc=BARK, at=(0, 0, 0)):
    return k.lathe(name, [(r0, 0.0), (r0 * 0.8 + r1 * 0.2, h * 0.35), (r1, h)], segs, mc, at=at, cap_top=False,
                   sharp=70)


def canopy(ctx, tag, blobs, mat='M_Base', top=None):
    P = []
    for i, bl in enumerate(blobs):
        x, y, z, r, s, col, kind = bl
        if isinstance(kind, tuple):
            P.append(k.lump(ctx, f'{tag}{i}', (x, y, z), r, scale=s, color=col, segs=kind[1], rings=kind[2],
                            jitter=kind[3] if len(kind) > 3 else 0.14, mat=mat, top=top))
        else:
            P.append(k.blob(ctx, f'{tag}{i}', (x, y, z), r, scale=s, color=col, subdiv=int(kind[1]), jitter=0.14,
                            mat=mat, top=top))
    return P


def finish_lods(P0, P1, dist=1.4, strength=0.6, rays=40):
    if os.environ.get('B6D_DEBUG'):
        print('GB_PARTS lod0', sorted(((mesh.tri_count(o), o.name) for o in P0), reverse=True)[:14])
    k.stable_normals(P0)
    gb.ao.bake(P0, rays=rays, dist=dist, strength=strength)
    lod0 = mesh.join(P0, 'lod0')
    k.stable_normals(P1)
    gb.ao.bake(P1, rays=max(16, rays // 2), dist=dist, strength=strength)
    lod1 = mesh.join(P1, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} lod1={mesh.tri_count(lod1)}')
    return lod0, lod1


def polar(az_deg, rr, z):
    a = math.radians(az_deg)
    return (math.cos(a) * rr, math.sin(a) * rr, z)


__all__ = ['limb', 'branch', 'flare', 'canopy', 'finish_lods', 'polar', 'k', 'Vector', 'Matrix', 'BARK']

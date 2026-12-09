"""tree_maple_a — street maple, ~5.6 m, round dense crown Ø ≈ 4 m.

Clean straight trunk with a root flare (nothing below 2.5 m but bark, so it
never hides the road from the chase camera), forking at 2.4 m into four
limbs that disappear into an upright, egg-round crown: a big core, a lower
ring of six lobes, an upper ring of four and a cap. Rounder, taller and
denser than tree_oak_a's broad dome.

Autumn: the canopy is the only M_Base geometry and uses only the
foliage.maple / foliage.oak / foliage.lime vertex colours; the trunk is
M_Wood in foliage.bark. A runtime tint can recolour the M_Base material (or
remap those three greens) without touching the trunk.

lod1: trunk + three blobs, same silhouette.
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
FORK = Vector((0.0, 0.0, 2.4))
DZ = -0.2   # crown drop


def canopy(ctx, lod):
    P = []
    if lod:
        P.append(k.blob(ctx, 'c1_core', (0, 0, 4.05 + DZ), 1.75, (1.06, 1.06, 1.02), 'foliage.maple', 1, sag=0.5,
                        top='foliage.oak'))
        P.append(k.blob(ctx, 'c1_a', (0.55, -0.6, 3.5 + DZ), 1.05, (1, 1, 0.9), 'foliage.oak', 1, sag=0.5))
        P.append(k.blob(ctx, 'c1_b', (-0.5, 0.45, 4.95 + DZ), 0.9, (1, 1, 0.9), 'foliage.maple', 1, top='foliage.lime'))
        return P
    P.append(k.blob(ctx, 'core', (0.0, 0.0, 4.0 + DZ), 1.55, (1.05, 1.05, 1.0), 'foliage.maple', 2, jitter=0.1, sag=0.5,
                    top='foliage.oak'))
    low = ('foliage.maple', 'foliage.oak', 'foliage.maple', 'foliage.maple', 'foliage.oak', 'foliage.maple')
    for i, col in enumerate(low):
        a = math.radians(i * 60 + 15)
        rr = 1.18 + 0.1 * (i % 2)
        P.append(k.blob(ctx, f'low{i}', (math.cos(a) * rr, math.sin(a) * rr, 3.42 + DZ + 0.12 * ((i * 2) % 3)),
                        0.86 + 0.06 * (i % 2), (1, 1, 0.92), col, 1, sag=0.45, top='foliage.oak'))
    for i, col in enumerate(('foliage.oak', 'foliage.maple', 'foliage.oak', 'foliage.maple')):
        a = math.radians(i * 90 + 50)
        P.append(k.blob(ctx, f'up{i}', (math.cos(a) * 0.9, math.sin(a) * 0.9, 4.72 + DZ + 0.08 * (i % 2)), 0.82,
                        (1, 1, 0.95), col, 1, top='foliage.lime'))
    P.append(k.blob(ctx, 'cap', (0.1, -0.08, 5.25 + DZ), 0.72, (1, 1, 0.9), 'foliage.oak', 1, top='foliage.lime'))
    return P


def limb(name, a, b, r0, r1, segs=6):
    a, b = Vector(a), Vector(b)
    return k.tube(name, [a, b], r0, BARK, n=segs, r_end=r1, caps=(False, True), sharp=60)


def trunk(lod):
    segs = 8 if not lod else 6
    P = [k.lathe('flare', [(0.42, 0.0), (0.31, 0.15), (0.24, 0.36)], segs, BARK, cap_top=False, sharp=60)]
    P.append(limb('trunk', (0, 0, 0.3), FORK, 0.24, 0.18, segs))
    if lod:
        P.append(limb('top', FORK, (0.0, 0.0, 3.4), 0.18, 0.08, segs))
        return P
    for i, (az, rr, z) in enumerate(((30, 0.75, 3.5), (140, 0.7, 3.6), (250, 0.8, 3.45), (330, 0.35, 3.9))):
        a = math.radians(az)
        end = Vector((math.cos(a) * rr, math.sin(a) * rr, z))
        P.append(limb(f'limb{i}', FORK - Vector((0, 0, 0.15)), end, 0.12, 0.06))
    return P


def build(ctx):
    P0 = trunk(0) + canopy(ctx, 0)
    k.stable_normals(P0)
    gb.ao.bake(P0, rays=48, dist=1.6, strength=0.6)
    lod0 = mesh.join(P0, 'lod0')
    P1 = trunk(1) + canopy(ctx, 1)
    k.stable_normals(P1)
    gb.ao.bake(P1, rays=32, dist=1.6, strength=0.6)
    lod1 = mesh.join(P1, 'lod1')
    lod1.hide_render = True
    K.tag_materials()
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} lod1={mesh.tri_count(lod1)}')

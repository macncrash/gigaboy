"""tree_oak_a — big leafy street oak (≈6.4 m, canopy Ø ≈ 5 m).

Tapered trunk with a root flare that forks into three limbs, under a lumpy
canopy (core, ring of 7 lobes, cap of 3) of overlapping jittered blobs in foliage.oak / lime / maple. AO darkens
the creases between blobs and the canopy underside. lod1: trunk + 3 blobs.
"""
import math
import bmesh
from mathutils import Vector, Matrix
import gb
from gb import mesh, kit_house as K

BARK = ('M_Wood', 'foliage.bark')

# canopy blobs: (x, y, z, radius, (sx, sy, sz), colour, subdiv)
def _layout():
    """Broad oak dome: core, a ring of 7 lobes, a cap of 3, two low lobes."""
    b = [(0.0, 0.0, 4.45, 1.6, (1.25, 1.22, 0.85), 'foliage.oak', 2)]
    ring = ['foliage.maple', 'foliage.oak', 'foliage.oak', 'foliage.maple', 'foliage.oak', 'foliage.maple', 'foliage.oak']
    for i, col in enumerate(ring):
        a = math.radians(i * 360 / 7 + 10)
        rr = 1.35 + 0.12 * ((i * 3) % 2)
        z = 3.95 + 0.22 * ((i * 5) % 3) / 2
        b.append((math.cos(a) * rr, math.sin(a) * rr, z, 1.0 + 0.08 * (i % 2), (1.0, 1.0, 0.82), col, 1))
    for i, col in enumerate(('foliage.lime', 'foliage.oak', 'foliage.lime')):
        a = math.radians(i * 120 + 70)
        b.append((math.cos(a) * 0.75, math.sin(a) * 0.75, 5.35 + 0.1 * i, 0.95, (1.0, 1.0, 0.85), col, 1))
    for az, col in ((-60, 'foliage.oak'), (150, 'foliage.maple')):   # two low lobes break the flat underside
        a = math.radians(az)
        b.append((math.cos(a) * 1.55, math.sin(a) * 1.55, 3.45, 0.72, (1.0, 1.0, 0.9), col, 1))
    return b


BLOBS = _layout()
LOD1_BLOBS = [
    (0.0, 0.0, 4.35, 2.1, (1.18, 1.15, 0.85), 'foliage.oak', 1),
    (0.45, -0.4, 5.25, 1.2, (1.0, 1.0, 0.88), 'foliage.lime', 1),
    (-0.9, 0.7, 3.9, 1.2, (1.0, 1.0, 0.82), 'foliage.maple', 1),
]
LIMBS = [  # (azimuth deg, end radius, end z)
    (20, 1.2, 3.6), (115, 1.1, 3.5), (210, 1.25, 3.55), (300, 1.05, 3.75),
]


def blob(ctx, name, x, y, z, r, s, color, subdiv, jitter=0.13):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv + 1, radius=r)
    for v in bm.verts:
        k = 1.0 + (ctx.rng.random() * 2 - 1) * jitter
        v.co = Vector((v.co.x * s[0] * k, v.co.y * s[1] * k, v.co.z * s[2] * k))
    # flatten the underside a little: canopies sag into a soft dome
    for v in bm.verts:
        if v.co.z < -0.45 * r:
            v.co.z = -0.45 * r + (v.co.z + 0.45 * r) * 0.5
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ctx.rng.random() * math.tau, 3, 'Z'))
    o = mesh._new_object(name, bm, 'M_Base', color, loc=(x, y, z))
    o.data.transform(o.matrix_basis)
    o.matrix_basis = K.I4.copy()
    return mesh.finalize(o, bevel=0, sharp_deg=180)


def limb(name, a, b, r0, r1, segs=6):
    """Tapered cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    o = mesh.cyl(name, r0, d.length, (0, 0, 0), mat=BARK[0], color=BARK[1], segs=segs, radius_top=r1)
    K._drop(o, ('-z', '+z'))
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    o.data.transform(Matrix.Translation((a + b) / 2) @ rot)
    return mesh.finalize(o, bevel=0, sharp_deg=60)


def trunk(lod):
    P = []
    segs = 8 if not lod else 6
    fl = mesh.cyl('flare', 0.42, 0.35, (0, 0, 0.175), mat=BARK[0], color=BARK[1], segs=segs, radius_top=0.27)
    K._drop(fl, ('-z', '+z'))
    P.append(mesh.finalize(fl, bevel=0, sharp_deg=60))
    fork = Vector((0.06, 0.0, 2.0))
    P.append(limb('trunk', (0, 0, 0.34), fork, 0.27, 0.21, segs))
    if lod:
        P.append(limb('top', fork, (0.06, 0, 3.4), 0.21, 0.1, segs))
        return P
    for i, (az, rr, z) in enumerate(LIMBS):
        a = math.radians(az)
        end = Vector((math.cos(a) * rr, math.sin(a) * rr, z))
        mid = fork + (end - fork) * 0.5 + Vector((0, 0, 0.12))
        P.append(limb(f'limb{i}a', fork - Vector((0, 0, 0.2)), mid, 0.16, 0.12))
        P.append(limb(f'limb{i}b', mid, end, 0.12, 0.07))
    return P


def build(ctx):
    P0 = trunk(0) + [blob(ctx, f'blob{i}', *b) for i, b in enumerate(BLOBS)]
    gb.ao.bake(P0, rays=48, dist=1.6, strength=0.6)
    lod0 = mesh.join(P0, 'lod0')
    P1 = trunk(1) + [blob(ctx, f'b1_{i}', *b) for i, b in enumerate(LOD1_BLOBS)]
    gb.ao.bake(P1, rays=32, dist=1.6, strength=0.6)
    lod1 = mesh.join(P1, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} lod1={mesh.tri_count(lod1)}')

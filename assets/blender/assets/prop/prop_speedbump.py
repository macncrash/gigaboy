"""prop_speedbump — kerb-to-kerb rubber speed bump, 8.0 m along X, 0.6 deep, 0.12 tall.

A rounded hump (profile across Y) in black rubber with bright yellow
chevrons: the stripe borders are V-shaped in plan (x = b + 0.5|y|), so the
yellow bands read as arrows on the crown from the chase camera. The last
25 cm at each end ramps down to the road. One material, ~140 tris.

Origin: centre of the bump ON THE ROAD SURFACE (place it at y = 0).
"""
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

PROFILE = [(-0.3, 0.0), (-0.2, 0.08), (0.0, 0.12), (0.2, 0.08), (0.3, 0.0)]
HALF = 4.0
STRIPE = 0.5
SHEAR = 0.5


def build(ctx):
    bounds = [-HALF + 0.25 + STRIPE * i for i in range(int((2 * HALF - 0.5) / STRIPE) + 1)]
    rings = [[Vector((-HALF, y * 0.8, z * 0.3)) for y, z in PROFILE]]
    for b in bounds:
        rings.append([Vector((b + SHEAR * abs(y), y, z)) for y, z in PROFILE])
    rings.append([Vector((HALF, y * 0.8, z * 0.3)) for y, z in PROFILE])

    def yellow(c, n):
        if abs(c.x) > HALF - 0.25:
            return False
        i = int((c.x - SHEAR * abs(c.y) + HALF - 0.25) // STRIPE)
        return i % 2 == 0

    P = [k.loft('bump', rings, ('M_Base', 'rubber'), cap_start=True, cap_end=True, sharp=50,
                paints=[('hazard.yellow', yellow)])]
    k.stable_normals(P)
    gb.ao.bake(P, rays=32, dist=0.3, strength=0.4)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

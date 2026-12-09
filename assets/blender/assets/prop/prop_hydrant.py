"""prop_hydrant — classic red US fire hydrant, 0.75 m.

Octagonal ground flange, a slightly waisted barrel, a second flange under a
white bonnet dome topped by a pentagon operating nut. A big pumper nozzle
faces the street (-Y) and two hose nozzles stick out left and right, each
with a white cap and a little nut. One material (M_Base, baked colour).
"""
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gb  # noqa: E402
from gb import mesh  # noqa: E402
import _a6_kit as k  # noqa: E402

RED = ('M_Base', 'hazard.red')
WHITE = ('M_Base', 'trim.white')
CHROME = ('M_Base', 'metal.chrome')


def nozzle(name, d, z, r, length, cap_r, P):
    """Nozzle out of the barrel along the horizontal direction d: red stub,
    white hex cap, chrome pentagon nut."""
    d = Vector(d).normalized()
    o = Vector((0, 0, z))
    P.append(k.tube(f'{name}_n', [o + d * 0.07, o + d * (0.07 + length)], r, RED, n=6, caps=(False, False)))
    P.append(k.tube(f'{name}_c', [o + d * (0.06 + length), o + d * (0.06 + length + 0.04)], cap_r, WHITE, n=6,
                    r_end=cap_r * 0.85, caps=(False, True)))
    P.append(k.tube(f'{name}_k', [o + d * (0.09 + length), o + d * (0.12 + length)], cap_r * 0.42, CHROME, n=5,
                    caps=(False, True)))


def build(ctx):
    P = []
    n = 8
    P.append(k.lathe('foot', [(0.18, 0.0), (0.18, 0.05), (0.122, 0.08)], n, RED, cap_top=False, sharp=30))
    P.append(k.lathe('barrel', [(0.124, 0.07), (0.112, 0.28), (0.124, 0.50)], n, RED, cap_top=False, sharp=40))
    P.append(k.lathe('flange', [(0.155, 0.495), (0.155, 0.55), (0.13, 0.565)], n, RED, cap_top=False, sharp=30))
    P.append(k.lathe('bonnet', [(0.135, 0.55), (0.118, 0.62), (0.07, 0.668), (0.04, 0.675)], n, WHITE,
                     cap_top=True, sharp=40))
    P.append(k.lathe('nut', [(0.042, 0.67), (0.042, 0.735), (0.026, 0.75)], 5, CHROME, cap_top=True, sharp=30))
    nozzle('pump', (0, -1, 0), 0.38, 0.064, 0.05, 0.08, P)
    nozzle('hoseL', (1, 0, 0), 0.40, 0.042, 0.04, 0.052, P)
    nozzle('hoseR', (-1, 0, 0), 0.40, 0.042, 0.04, 0.052, P)
    k.stable_normals(P)
    gb.ao.bake(P, rays=48, dist=0.2, strength=0.5)
    lod0 = mesh.join(P, 'lod0')
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)}')

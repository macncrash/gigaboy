"""pickup_shield — Shield: a chunky heater shield with a chrome rim, a raised
sky-blue face and a white cross on both sides (it spins).

Origin at the centre of the object (it floats and spins above the road).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

RIM = ('M_Metal', 'metal.chrome')
FACE = ('M_Base', 'emit.led_blue')
WHITE = ('M_Base', 'trim.white')


def outline(s=1.0, dz=0.0):
    half = [(0.13, 0.33), (0.29, 0.35), (0.29, 0.12), (0.265, -0.06), (0.2, -0.2), (0.11, -0.3)]
    pts = [(0.0, 0.305)] + half + [(0.0, -0.355)] + [(-x, z) for x, z in reversed(half)]
    return [(x * s, z * s + dz) for x, z in reversed(pts)]


def build(ctx):
    P = [A.slab('rim', outline(), 0.13, RIM, bevel=0.022),
         A.slab('face', outline(0.8, -0.01), 0.19, FACE)]
    for side in (0, 1):
        # a fat white chevron (heraldic "defence" mark), on both faces
        M = A.rot(rz=180 * side) @ A.rot(at=(0, -0.095, 0))
        P.append(A.ribbon(f'chevron{side}', [(-0.15, -0.13), (0.0, 0.05), (0.15, -0.13)], 0.085, 0.018, WHITE, M=M))
        P.append(A.ribbon(f'chevron_s{side}', [(-0.13, 0.04), (0.0, 0.2), (0.13, 0.04)], 0.06, 0.014, WHITE, M=M))
    A.report('shield', P)
    A.ao(P, dist=0.12, strength=0.4)
    mesh.join(P, 'lod0')

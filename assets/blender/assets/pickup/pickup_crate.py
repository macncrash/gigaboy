"""pickup_crate — resupply crate (refills the food you throw): a GIG-orange
crate with a teal lid and skirt, and a white badge with a teal delivery-bag
icon on all four sides.

Origin at the centre of the object (it floats and spins above the road).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

BODY = ('M_Base', 'paint.gig_orange')
TEAL = ('M_Base', 'cloth.teal')
WHITE = ('M_Base', 'trim.white')
B = 0.26     # half body width


def icon(face):
    M = A.on_face(face, B, (0, 0, -0.02))
    P = [A.slab(f'badge_{face}', A.circle(8, 0.135, a0=22.5), 0.024, WHITE, y=-0.002, M=M, back=False)]
    body = [(-0.07, -0.075), (0.07, -0.075), (0.082, 0.035), (-0.082, 0.035)]
    P.append(A.slab(f'bag_{face}', body, 0.03, TEAL, y=-0.009, M=M, back=False))
    handle = A.arc(0, 0.035, 0.042, 180, 0, 4)
    P.append(A.ribbon(f'handle_{face}', handle, 0.02, 0.022, TEAL, M=M, walls=False))
    return P


def build(ctx):
    P = [A.box('body', (2 * B, 2 * B, 0.5), (0, 0, -0.02), BODY, bevel=0.03, open=('+z', '-z')),
         A.box('lid', (0.6, 0.6, 0.1), (0, 0, 0.25), TEAL, bevel=0.03),
         A.box('skirt', (0.58, 0.58, 0.07), (0, 0, -0.265), TEAL, bevel=0.025)]
    for f in ('front', 'back', 'left', 'right'):
        P += icon(f)
    A.report('crate', P)
    A.ao(P, dist=0.15, strength=0.45)
    mesh.join(P, 'lod0')

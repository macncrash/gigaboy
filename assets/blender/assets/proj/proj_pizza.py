"""proj_pizza — thrown pizza: a closed cream pizza box with a lid seam and a
pepperoni-slice icon printed on the lid.

Origin at the centre of the object (it is thrown and tumbles).
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pickup'))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

BOX = ('M_Base', 'trim.cream')
CHEESE = ('M_Base', 'hazard.yellow')
CRUST = ('M_Base', 'foliage.autumn_a')
PEP = ('M_Base', 'hazard.red')
S, H = 0.42, 0.065


def build(ctx):
    P = [A.box('box', (S, S, H), (0, 0, 0), BOX, bevel=0.012),
         # the lid closes over the tray: a slim seam band round the sides
         A.box('seam', (S + 0.006, S + 0.006, 0.008), (0, 0, -H * 0.12), ('M_Base', 'wood.natural'),
               open=('+z', '-z'))]
    top = A.on_face('top', H / 2)
    # slice: tip toward the street (-Y), crust at the back. Decal up = +Y.
    tip, back, half = -0.11, 0.09, 0.1
    P.append(A.slab('cheese', [(0, tip), (half, back), (-half, back)], 0.008, CHEESE, y=-0.002, M=top, back=False))
    crust = A.arc(0, tip - 0.01, back - tip + 0.01, 62, 118, 3)
    P.append(A.ribbon('crust', crust, 0.035, 0.012, CRUST, M=top))
    for i, (x, z) in enumerate(((0.0, -0.035), (-0.035, 0.04), (0.04, 0.045))):
        P.append(A.decal(f'pep{i}', A.circle(6, 0.022, x, z), PEP, M=top, proud=0.0085))
    A.report('pizza', P)
    A.ao(P, dist=0.06, strength=0.4)
    o = mesh.join(P, 'lod0')
    A.recentre(o)

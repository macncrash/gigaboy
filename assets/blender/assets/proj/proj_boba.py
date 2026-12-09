"""proj_boba — thrown bubble tea: a glossy pink cup with dark tapioca pearls
at the bottom, a white dome lid and a fat black straw.

Origin at the centre of the object (it is thrown and tumbles).
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pickup'))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

CUP = ('M_Glass', 'cloth.pink')
LID = ('M_Glass', 'trim.white')
INK = ('M_Base', 'ink')
PEARL = 'ink'
Z0, ZR = -0.17, 0.068          # cup bottom, rim height


def build(ctx):
    cup = A.lathe('cup', [(0.05, Z0), (0.056, Z0 + 0.012), (0.061, -0.085), (0.072, ZR)], 8, CUP,
                  sharp=40.0, bands={0: PEARL, 1: PEARL, 'cap0': PEARL})
    lid = A.lathe('lid', [(0.079, ZR - 0.004), (0.079, ZR + 0.012), (0.058, 0.108), (0.0, 0.122)], 8, LID,
                  sharp=40.0)
    straw = A.lathe('straw', [(0.0155, 0.06), (0.0155, 0.17)], 6, INK, cap0=False,
                    M=A.rot(ry=10, at=(0.012, 0.0, 0.0)))
    P = [cup, lid, straw]
    # tapioca pearls showing through the wall just above the dark layer:
    # one round dot on each flat of the 8-sided cup
    for k in range(8):
        th = 45.0 * k
        z = -0.074 if k % 2 else -0.083
        r = (0.061 + 0.011 * (z + 0.085) / 0.153) * math.cos(math.radians(22.5))
        M = A.rot(rz=th + 90, at=(r * math.cos(math.radians(th)), r * math.sin(math.radians(th)), z))
        P.append(A.decal(f'pearl{k}', A.circle(6, 0.0125), INK, M=M, proud=0.0015))
    A.report('boba', P)
    A.ao(P, dist=0.06, strength=0.4)
    o = mesh.join(P, 'lod0')
    A.recentre(o)

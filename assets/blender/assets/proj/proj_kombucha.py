"""proj_kombucha — thrown kombucha: a squat amber glass bottle with a black
cap and a cream label with a pink stripe.

Origin at the centre of the object (it is thrown and tumbles).
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pickup'))
from gb import mesh  # noqa: E402
import _a7_kit as A  # noqa: E402

GLASS = ('M_Glass', 'masonry.brick')
CAP = ('M_Base', 'ink')


def build(ctx):
    prof = [(0.05, -0.17), (0.066, -0.152), (0.067, -0.105), (0.067, -0.01), (0.067, 0.025),
            (0.054, 0.078), (0.027, 0.108)]
    bottle = A.lathe('bottle', prof, 8, GLASS, sharp=40.0, cap1=False,
                     mats={2: ('M_Base', 'trim.cream'), 3: ('M_Base', 'flower.pink')})
    cap = A.lathe('cap', [(0.028, 0.104), (0.028, 0.162), (0.022, 0.17)], 8, CAP, sharp=40.0, cap0=False)
    P = [bottle, cap]
    A.report('kombucha', P)
    A.ao(P, dist=0.06, strength=0.4)
    o = mesh.join(P, 'lod0')
    A.recentre(o)
